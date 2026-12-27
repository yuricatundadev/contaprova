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

export async function exportBackup(repo: Repository, store?: AppDataStore): Promise<{ file: Blob; missing: number }> {
  let missing = 0
  const files: Record<string, Uint8Array> = {
    'vault.json': strToU8(JSON.stringify(await repo.local.getHeader())),
    'records.enc': await repo.seal(await repo.snapshot()),
  }
  for (const a of repo.entries().flatMap((e) => e.attachments)) {
    if (store && !(await repo.local.db.getKey('files', a.id))) await repo.readFile(a, store)
    const row = await repo.local.db.get('files', a.id)
    if (row) files[`files/${a.id}`] = row.data
    else missing++
  }
  return { file: zip(files), missing }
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
  const put = async (data: Uint8Array, from: string, to: string) => {
    const plain = await vault.decrypt(data, `file:${from}`)
    await repo.local.db.put('files', { id: to, data: await repo.vault.encrypt(plain, `file:${to}`), synced: 0 })
  }
  // O que existe hoje não é trocado pela versão antiga: volta só o que falta ou foi excluído.
  const back: AppRecord[] = []
  for (const r of records) {
    if (r.deleted) continue
    if (r.type !== 'entry') {
      if (!repo.has(r.id)) back.push(r)
      continue
    }
    const existing = repo.has(r.id)
    const attachments = []
    for (const a of r.attachments) {
      const data = files[`files/${a.id}`]
      if (existing) {
        if (data && repo.isReferenced(a.id) && !(await repo.local.db.getKey('files', a.id))) await put(data, a.id, a.id)
        continue
      }
      // Identificação nova: a antiga pode estar marcada como excluída em outros aparelhos.
      const id = data ? crypto.randomUUID() : a.id
      if (data) await put(data, a.id, id)
      attachments.push({ ...a, id })
    }
    if (!existing) {
      const { removed: _r, ...rest } = r
      back.push({ ...rest, attachments })
    }
  }
  await repo.save(...back)
  return back.filter((r) => r.type === 'entry').length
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
