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

/**
 * Cada aparelho grava só o próprio arquivo de registros e lê o dos outros,
 * então um nunca sobrescreve o que o outro enviou.
 */
export async function syncNow(repo: Repository, store: AppDataStore): Promise<void> {
  const { local } = repo
  const files = await store.list()
  const header = (await local.getHeader())!
  const remote = await readRemoteHeader(store, files)
  if (remote && remote.id !== header.id) throw new SyncError('vault-mismatch')
  if (!remote || remote.rev < header.rev) await store.put(HEADER_FILE, new Blob([JSON.stringify(header)]))
  else if (remote.rev > header.rev) await local.setHeader(remote)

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
  for (const key of await local.db.getAllKeys('files')) {
    const row = await local.db.get('files', key)
    if (!row || row.synced) continue
    await store.put(fileName(row.id), new Blob([new Uint8Array(row.data)]))
    if (await local.db.get('files', key)) await local.db.put('files', { ...row, synced: true })
  }

  const rows = await local.db.getAll('records')
  if (rows.some((r) => !r.synced) || (rows.length && !files.some((f) => f.name === mine))) {
    const snapshot = repo.snapshot()
    await store.put(mine, new Blob([await repo.seal(snapshot)]))
    await repo.markSynced(snapshot)
  }

  const trash = (await local.meta<string[]>('trash')) ?? []
  if (trash.length) {
    const now = await store.list()
    for (const id of trash) {
      const f = now.find((x) => x.name === fileName(id))
      if (f) await store.remove(f.id)
    }
    const rest = ((await local.meta<string[]>('trash')) ?? []).filter((id) => !trash.includes(id))
    await local.setMeta('trash', rest)
  }
  await repo.refresh()
}

export async function eraseRemote(store: AppDataStore) {
  for (const f of await store.list()) await store.remove(f.id)
}
