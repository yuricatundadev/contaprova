import type { AppDataStore, DriveFile } from '../drive/appDataStore'
import type { VaultHeader } from '../vault/vault'
import { fileName, type Repository } from './repository'

export class SyncError extends Error {
  readonly code = 'vault-mismatch'
}
export const HEADER_FILE = 'vault.json'
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer())

export async function readRemoteHeader(store: AppDataStore, files?: DriveFile[]): Promise<VaultHeader | null> {
  const found = (files ?? (await store.list())).find((f) => f.name === HEADER_FILE)
  return found ? JSON.parse(await (await store.get(found.id)).text()) : null
}

const inTurn = <T>(repo: Repository, work: () => Promise<T>): Promise<T> =>
  navigator.locks ? (navigator.locks.request(`${repo.local.db.name}-sync`, work) as Promise<T>) : work()

async function syncHeader(repo: Repository, store: AppDataStore, files: DriveFile[]) {
  const { local } = repo
  let header = (await local.getHeader())!
  const remote = await readRemoteHeader(store, files)
  if (remote && remote.id !== header.id) throw new SyncError('vault-mismatch')
  const clash = remote?.rev === header.rev && JSON.stringify(remote) !== JSON.stringify(header)
  if (remote && (remote.rev > header.rev || (clash && (await local.meta('headerRev')) === header.rev))) await local.setHeader((header = remote))
  else if (!remote || remote.rev < header.rev || clash) {
    // Senha trocada em dois aparelhos ao mesmo tempo: vale a do último que sincronizar.
    if (clash) await local.setHeader((header = { ...header, rev: header.rev + 1 }))
    await store.put(HEADER_FILE, new Blob([JSON.stringify(header)]))
  }
  await local.setMeta('headerRev', header.rev)
}

/**
 * Cada aparelho grava só o próprio arquivo de registros e lê o dos outros,
 * então um nunca sobrescreve o que o outro enviou.
 */
export const syncNow = (repo: Repository, store: AppDataStore): Promise<void> => inTurn(repo, async () => {
  const { local } = repo
  const files = await store.list()
  await syncHeader(repo, store, files)

  let deviceId = await local.meta<string>('deviceId')
  if (!deviceId) await local.setMeta('deviceId', (deviceId = crypto.randomUUID()))
  const mine = `records-${deviceId}.enc`

  const seen = (await local.meta<Record<string, string>>('seen')) ?? {}
  for (const f of files) {
    if (!f.name.startsWith('records-') || f.name === mine || seen[f.name] === f.modifiedTime) continue
    await repo.merge(await repo.unseal(await bytesOf(await store.get(f.id))))
    seen[f.name] = f.modifiedTime
    await local.setMeta('seen', seen)
  }

  // Comprovantes antes dos registros: ninguém recebe um registro que aponta para um arquivo ainda não enviado.
  const stored = new Set(files.map((f) => f.name))
  for (const key of await local.db.getAllKeys('files')) {
    // Reenvia também o que outro aparelho apagou do Drive, mas ainda pertence a um registro.
    if (stored.has(fileName(key)) || !repo.isReferenced(key)) continue
    const row = await local.db.get('files', key)
    if (!row) continue
    await store.put(fileName(row.id), new Blob([new Uint8Array(row.data)]))
    if (await local.db.getKey('files', key)) await local.db.put('files', { ...row, synced: 1 })
  }
  for (const row of await local.db.getAllFromIndex('files', 'synced', 0))
    if (stored.has(fileName(row.id))) await local.db.put('files', { ...row, synced: 1 })

  const rows = await local.db.getAll('records')
  if (rows.some((r) => !r.synced) || (rows.length && !stored.has(mine))) {
    const snapshot = await repo.snapshot()
    await store.put(mine, new Blob([await repo.seal(snapshot)]))
    await repo.markSynced(snapshot)
  }

  const trash = (await local.meta<string[]>('trash')) ?? []
  if (trash.length) {
    const now = await store.list()
    for (const id of trash) {
      const f = now.find((x) => x.name === fileName(id))
      if (f && !repo.isReferenced(id)) await store.remove(f.id)
    }
    const rest = ((await local.meta<string[]>('trash')) ?? []).filter((id) => !trash.includes(id))
    await local.setMeta('trash', rest)
  }
  await repo.refresh()
})

/** Repete até a pasta ficar vazia: algo pode ter chegado durante a limpeza. */
export async function eraseRemote(store: AppDataStore) {
  for (let round = 0; round < 5; round++) {
    const files = await store.list()
    if (!files.length) return
    for (const f of files) await store.remove(f.id)
  }
  if ((await store.list()).length) throw Object.assign(new Error('erase-incomplete'), { code: 'erase-incomplete' })
}
