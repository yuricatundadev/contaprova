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

export async function openRepository(local: Local, vault: Vault) {
  const { db } = local
  const records = new Map<string, AppRecord>()
  const listeners = new Set<() => void>()
  let pendingCount = 0
  let version = 0

  for (const row of await db.getAll('records')) records.set(row.id, decode(await vault.decrypt(row.data, `record:${row.id}`)))

  async function changed() {
    const [r, f] = await Promise.all([db.getAll('records'), db.getAll('files')])
    pendingCount = [...r, ...f].filter((x) => !x.synced).length + ((await local.meta<string[]>('trash')) ?? []).length
    version++
    listeners.forEach((l) => l())
  }
  async function write(record: AppRecord, synced: boolean) {
    const before = records.get(record.id)
    const data = await vault.encrypt(encode(record), `record:${record.id}`)
    await db.put('records', { id: record.id, updatedAt: record.updatedAt, data, synced })
    records.set(record.id, record)
    const kept = new Set(attachmentsOf(record).map((a) => a.id))
    const dropped = attachmentsOf(before).filter((a) => !kept.has(a.id)).map((a) => a.id)
    for (const id of dropped) await db.delete('files', id)
    if (dropped.length && !synced) await local.setMeta('trash', [...((await local.meta<string[]>('trash')) ?? []), ...dropped])
  }
  const all = <T extends AppRecord['type']>(type: T) =>
    [...records.values()].filter((r): r is Extract<AppRecord, { type: T }> => r.type === type && !r.deleted)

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
    entries: (): Entry[] => all('entry'),
    vehicles: (): Vehicle[] => all('vehicle') as Vehicle[],
    goals: () => all('goal'),
    merchants: () => all('merchant'),
    dismissals: () => all('dismissal'),
    profile: () => all('profile')[0],

    async save(...list: AppRecord[]) {
      for (const r of list) await write({ ...r, updatedAt: Math.max(Date.now(), (records.get(r.id)?.updatedAt ?? 0) + 1) }, false)
      await changed()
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
      await db.put('files', { id, data: await vault.encrypt(await bytesOf(data), `file:${id}`), synced: false })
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
        await db.put('files', { id: a.id, data: sealed, synced: true })
      }
      return sealed ? new Blob([await vault.decrypt(sealed, `file:${a.id}`)], { type: a.mime }) : null
    },
    snapshot: () => [...records.values()],
    seal: (list: AppRecord[]) => vault.encrypt(encode(list), 'records'),
    unseal: async (data: Uint8Array): Promise<AppRecord[]> => decode(await vault.decrypt(data, 'records')),
    async merge(list: AppRecord[], synced = true) {
      for (const r of list) {
        const mine = records.get(r.id)
        if (!mine || newer(r, mine)) await write(r, synced)
      }
      await changed()
    },
    async markSynced(sent: AppRecord[]) {
      for (const r of sent) {
        const row = await db.get('records', r.id)
        if (row && !row.synced && row.updatedAt === r.updatedAt) await db.put('records', { ...row, synced: true })
      }
      await changed()
    },
    refresh: changed,
  }
  return repo
}
export type Repository = Awaited<ReturnType<typeof openRepository>>
