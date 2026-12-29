import type { AppDataStore } from '../drive/appDataStore'
import type { AppRecord, Attachment, Entry, Vehicle } from '../domain/model'
import type { Vault } from '../vault/vault'
import type { Local } from './local'

const encode = (v: unknown) => new TextEncoder().encode(JSON.stringify(v))
const decode = (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b))
export const fileName = (id: string) => `file-${id}.enc`
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
export async function hashOf(data: Blob) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await data.arrayBuffer()))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}
/** Critério igual em todos os aparelhos: vale a mais recente; no empate, uma ordem fixa. */
const newer = (a: AppRecord, b: AppRecord) =>
  a.updatedAt !== b.updatedAt ? a.updatedAt > b.updatedAt : JSON.stringify(a) > JSON.stringify(b)
const attachmentsOf = (r?: AppRecord): Attachment[] => (r?.type === 'entry' ? r.attachments : [])
const union = (a: string[] = [], b: string[] = []) => [...new Set([...a, ...b])].sort()

/**
 * Junta duas versões do mesmo registro. Vale a mais recente, mas os comprovantes das duas se somam,
 * menos os retirados de propósito. O resultado é o mesmo em qualquer aparelho e em qualquer ordem.
 */
function reconcile(mine: AppRecord, theirs: AppRecord): AppRecord {
  const [win, lose] = newer(theirs, mine) ? [theirs, mine] : [mine, theirs]
  if (win.type !== 'entry' || lose.type !== 'entry' || lose.deleted) return win
  const removed = union(win.removed, lose.removed)
  const unseen = lose.attachments.filter((a) => !removed.includes(a.id) && !win.attachments.some((b) => b.id === a.id))
  if (win.deleted) return unseen.length ? { ...lose, attachments: unseen, removed, updatedAt: win.updatedAt + 1 } : win
  const attachments = [...win.attachments.filter((a) => !removed.includes(a.id)), ...unseen]
  const same = !unseen.length && attachments.length === win.attachments.length && removed.length === (win.removed ?? []).length
  return same ? win : { ...win, attachments, removed, updatedAt: win.updatedAt + 1 }
}
export type Draft = { id: string; fields: Record<string, unknown>; files: File[] }
type SealedDraft = { fields: Uint8Array; files: Uint8Array[] }

export async function openRepository(local: Local, vault: Vault) {
  const { db } = local
  const records = new Map<string, AppRecord>()
  const stamps = new Map<string, string>()
  const listeners = new Set<() => void>()
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(db.name)
  let closed = false
  let pendingCount = 0
  let missingCount = 0
  let version = 0
  let queue: Promise<unknown> = Promise.resolve()

  /** Uma alteração por vez, também entre abas abertas ao mesmo tempo. */
  function exclusive<T>(work: () => Promise<T>): Promise<T> {
    const guarded = async () => {
      if (closed) throw new Error('closed')
      return work()
    }
    if (navigator.locks) return navigator.locks.request(db.name, guarded) as Promise<T>
    const next = queue.then(guarded)
    queue = next.catch(() => {})
    return next
  }
  /** O banco do aparelho é a referência: outra aba pode ter gravado. */
  async function reload() {
    for (const row of await db.getAll('records')) {
      const stamp = row.data.slice(0, 12).join()
      if (stamps.get(row.id) === stamp) continue
      const record: AppRecord = decode(await vault.decrypt(row.data, `record:${row.id}`))
      records.set(record.id, record)
      stamps.set(row.id, stamp)
    }
  }
  async function changed(announce = false) {
    const [rows, files, unsent, trash, header, sentRev] = await Promise.all([
      db.getAll('records'), db.getAllKeys('files'), db.countFromIndex('files', 'synced', 0),
      local.meta<string[]>('trash'), local.getHeader(), local.meta<number>('headerRev'),
    ])
    const here = new Set(files)
    pendingCount = rows.filter((x) => !x.synced).length + unsent + (trash ?? []).length + (header && header.rev !== sentRev ? 1 : 0)
    missingCount = [...records.values()].flatMap(attachmentsOf).filter((a) => !here.has(a.id)).length
    version++
    listeners.forEach((l) => l())
    if (announce && !closed) channel?.postMessage(0)
  }
  if (channel) channel.onmessage = () => void exclusive(reload).then(() => changed()).catch(() => {})

  async function write(record: AppRecord, synced: boolean) {
    const id = await vault.opaque(record.id)
    const data = await vault.encrypt(encode(record), `record:${id}`)
    const kept = new Set(attachmentsOf(record).map((a) => a.id))
    const dropped = attachmentsOf(records.get(record.id)).filter((a) => !kept.has(a.id)).map((a) => a.id)
    await db.put('records', { id, updatedAt: record.updatedAt, data, synced })
    records.set(record.id, record)
    stamps.set(id, data.slice(0, 12).join())
    for (const x of dropped) await db.delete('files', x)
    if (dropped.length && !synced) await local.setMeta('trash', union(await local.meta<string[]>('trash'), dropped))
  }
  const all = <T extends AppRecord['type']>(type: T) =>
    [...records.values()].filter((r): r is Extract<AppRecord, { type: T }> => r.type === type && !r.deleted)
  const sealFile = async (f: File, id: string) => {
    const info = encode({ name: f.name, type: f.type })
    const body = await bytesOf(f)
    const plain = new Uint8Array(4 + info.length + body.length)
    new DataView(plain.buffer).setUint32(0, info.length)
    plain.set(info, 4)
    plain.set(body, 4 + info.length)
    return vault.encrypt(plain, `draft-file:${id}`)
  }
  const openFile = async (data: Uint8Array, id: string) => {
    const plain = await vault.decrypt(data, `draft-file:${id}`)
    const size = new DataView(plain.buffer).getUint32(0)
    const info = decode(plain.slice(4, 4 + size))
    return new File([plain.slice(4 + size)], info.name, { type: info.type })
  }
  const sealedFiles = new WeakMap<File, Promise<Uint8Array>>()

  await reload()
  // Sobras de um salvamento interrompido: nenhum registro aponta para elas.
  const owned = new Set([...records.values()].flatMap(attachmentsOf).map((a) => a.id))
  for (const id of await db.getAllKeysFromIndex('files', 'synced', 0)) if (!owned.has(id)) await db.delete('files', id)
  await changed()
  const repo = {
    local,
    vault,
    version: () => version,
    subscribe: (l: () => void) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    pending: () => pendingCount,
    /** Comprovantes que existem só no Drive. */
    missingFiles: () => missingCount,
    has: (id: string) => records.has(id) && !records.get(id)!.deleted,
    isReferenced: (fileId: string) => [...records.values()].some((r) => attachmentsOf(r).some((a) => a.id === fileId)),
    entries: (): Entry[] => all('entry'),
    vehicles: (): Vehicle[] => all('vehicle') as Vehicle[],
    goals: () => all('goal'),
    merchants: () => all('merchant'),
    dismissals: () => all('dismissal'),
    fixed: () => all('fixed'),
    plan: () => all('plan')[0],
    profile: () => all('profile')[0],

    /** Fecha o cofre: tira os dados da memória e recusa novas gravações. */
    close() {
      closed = true
      channel?.close()
      records.clear()
      stamps.clear()
      listeners.clear()
    },
    async save(...list: AppRecord[]) {
      await exclusive(async () => {
        await reload()
        for (const r of list) {
          const before = records.get(r.id)
          const next = { ...r, updatedAt: Math.max(Date.now(), (before?.updatedAt ?? 0) + 1) }
          if (next.type === 'entry' && before?.type === 'entry') {
            const gone = before.attachments.filter((a) => !next.attachments.some((b) => b.id === a.id)).map((a) => a.id)
            const removed = union(union(before.removed, next.removed), gone)
            if (removed.length) next.removed = removed
          }
          await write(next, false)
        }
      })
      await changed(true)
    },
    async remove(id: string) {
      const r = records.get(id)
      if (!r) return
      // A marca de exclusão não carrega o conteúdo apagado.
      const blank = r.type === 'entry' ? { party: '', reference: '', note: '', amountCents: 0, attachments: [] } : {}
      await repo.save({ ...r, ...blank, deleted: true } as AppRecord)
    },
    async addFile(data: Blob, name: string): Promise<Attachment> {
      const id = crypto.randomUUID()
      await db.put('files', { id, data: await vault.encrypt(await bytesOf(data), `file:${id}`), synced: 0 })
      return { id, name, mime: data.type, size: data.size, hash: await hashOf(data) }
    },
    /** Devolve o comprovante, buscando no Drive quando ainda não está neste aparelho. */
    async readFile(a: Attachment, remote?: AppDataStore): Promise<Blob | null> {
      let sealed = (await db.get('files', a.id))?.data
      if (!sealed && remote) {
        const found = (await remote.list()).find((f) => f.name === fileName(a.id))
        if (!found) return null
        sealed = await bytesOf(await remote.get(found.id))
        await vault.decrypt(sealed, `file:${a.id}`)
        await db.put('files', { id: a.id, data: sealed, synced: 1 })
      }
      return sealed ? new Blob([await vault.decrypt(sealed, `file:${a.id}`)], { type: a.mime }) : null
    },
    snapshot: () => exclusive(async () => {
      await reload()
      return [...records.values()]
    }),
    seal: (list: AppRecord[]) => vault.encrypt(encode(list), 'records'),
    unseal: async (data: Uint8Array): Promise<AppRecord[]> => decode(await vault.decrypt(data, 'records')),
    async merge(list: AppRecord[], synced = true) {
      await exclusive(async () => {
        await reload()
        for (const r of list) {
          const mine = records.get(r.id)
          const result = mine ? reconcile(mine, r) : r
          if (result === mine) continue
          // Reenvia quando houve junção, ou quando o arquivo deste aparelho no Drive ainda traz o conteúdo excluído.
          await write(result, synced && result === r && !(r.deleted && mine && !mine.deleted))
        }
      })
      await changed(true)
    },
    async markSynced(sent: AppRecord[]) {
      for (const r of sent) {
        const row = await db.get('records', await vault.opaque(r.id))
        if (row && !row.synced && row.updatedAt === r.updatedAt) await db.put('records', { ...row, synced: true })
      }
      await changed()
    },
    refresh: () => changed(),

    /** Registro não terminado: sobrevive ao fechamento do cofre e do app. */
    async saveDraft(id: string, fields: Record<string, unknown>, files: File[]) {
      const sealed = await Promise.all(files.map((f) => {
        if (!sealedFiles.has(f)) sealedFiles.set(f, sealFile(f, id))
        return sealedFiles.get(f)!
      }))
      const value: SealedDraft = { fields: await vault.encrypt(encode(fields), `draft:${id}`), files: sealed }
      await local.setMeta(`draft:${id}`, value)
    },
    async drafts(): Promise<Draft[]> {
      const keys = await db.getAllKeys('meta', IDBKeyRange.bound('draft:', 'draft;'))
      return Promise.all(keys.map(async (key) => {
        const id = key.slice(6)
        const d = (await local.meta<SealedDraft>(key))!
        return { id, fields: decode(await vault.decrypt(d.fields, `draft:${id}`)), files: await Promise.all(d.files.map((f) => openFile(f, id))) }
      }))
    },
    dropDraft: async (id: string) => void (await db.delete('meta', `draft:${id}`)),
  }
  return repo
}
export type Repository = Awaited<ReturnType<typeof openRepository>>
