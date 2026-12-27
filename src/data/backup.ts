import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import type { AppRecord } from '../domain/model'
import { toCsv } from '../domain/csv'
import type { Entry } from '../domain/model'
import { unlock, type VaultHeader } from '../vault/vault'
import type { AppDataStore } from '../drive/appDataStore'
import type { Repository } from './repository'

export class BackupError extends Error {
  readonly code = 'invalid-backup'
}
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
const zip = (files: Record<string, Uint8Array>) => new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'application/zip' })

export async function exportBackup(repo: Repository, store?: AppDataStore): Promise<Blob> {
  const files: Record<string, Uint8Array> = {
    'vault.json': strToU8(JSON.stringify(await repo.local.getHeader())),
    'records.enc': await repo.seal(repo.snapshot()),
  }
  for (const a of repo.entries().flatMap((e) => e.attachments)) {
    if (!(await repo.local.db.get('files', a.id)) && store) await repo.readFile(a, store)
    const row = await repo.local.db.get('files', a.id)
    if (row) files[`files/${a.id}`] = row.data
  }
  return zip(files)
}

export async function importBackup(repo: Repository, file: Blob, password: string): Promise<number> {
  let files: Record<string, Uint8Array>
  let header: VaultHeader
  try {
    files = unzipSync(await bytesOf(file))
    header = JSON.parse(strFromU8(files['vault.json']!))
  } catch {
    throw new BackupError('invalid-backup')
  }
  const vault = await unlock(header, { password })
  const records: AppRecord[] = JSON.parse(strFromU8(await vault.decrypt(files['records.enc']!, 'records')))
  for (const [name, data] of Object.entries(files)) {
    const id = name.match(/^files\/([\w-]+)$/)?.[1]
    if (!id || (await repo.local.db.get('files', id))) continue
    const plain = await vault.decrypt(data, `file:${id}`)
    await repo.local.db.put('files', { id, data: await repo.vault.encrypt(plain, `file:${id}`), synced: false })
  }
  await repo.merge(records, false)
  return records.filter((r) => r.type === 'entry' && !r.deleted).length
}

/** Planilha e comprovantes sem criptografia, para entregar a outra pessoa. */
export async function exportOpen(repo: Repository, entries: Entry[], store?: AppDataStore): Promise<{ file: Blob; missing: number }> {
  const files: Record<string, Uint8Array> = { 'registros.csv': strToU8(toCsv(entries)) }
  let missing = 0
  for (const e of entries) {
    for (const a of e.attachments) {
      const data = await repo.readFile(a, store)
      if (!data) missing++
      else files[`comprovantes/${e.date}_${a.id.slice(0, 8)}_${a.name.replace(/[^\p{L}\p{N}._-]+/gu, '_')}`] = await bytesOf(data)
    }
  }
  return { file: zip(files), missing }
}
