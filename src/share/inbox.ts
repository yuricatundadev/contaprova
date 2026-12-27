import { openDB } from 'idb'
import { sealForInbox, type Vault, type VaultHeader } from '../vault/vault'

const open = () => openDB('contaprova-recebidos', 1, {
  upgrade(d) {
    d.createObjectStore('meta')
    d.createObjectStore('items', { keyPath: 'id', autoIncrement: true })
  },
})
async function withDb<T>(work: (db: Awaited<ReturnType<typeof open>>) => Promise<T>) {
  const db = await open()
  try {
    return await work(db)
  } finally {
    db.close()
  }
}
export const setInboxKey = (header: VaultHeader) => withDb(async (db) => void (await db.put('meta', header, 'header')))
export const forgetInbox = () => withDb(async (db) => {
  await db.clear('meta')
  await db.clear('items')
})

/** Chamado pelo service worker. Criptografa com a chave pública: o cofre pode estar fechado. */
export const receiveShared = (files: File[]) => withDb(async (db) => {
  const header = (await db.get('meta', 'header')) as VaultHeader | undefined
  if (!header) return false
  for (const f of files) {
    const info = new TextEncoder().encode(JSON.stringify({ name: f.name, type: f.type }))
    const body = new Uint8Array(await f.arrayBuffer())
    const plain = new Uint8Array(4 + info.length + body.length)
    new DataView(plain.buffer).setUint32(0, info.length)
    plain.set(info, 4)
    plain.set(body, 4 + info.length)
    await db.add('items', { data: await sealForInbox(header, plain) })
  }
  return true
})
export type SharedItem = { id: number; file: File }
export const readShared = (vault: Vault) => withDb(async (db) => {
  const out: SharedItem[] = []
  for (const row of (await db.getAll('items')) as { id: number; data: Uint8Array }[]) {
    const plain = await vault.openInbox(row.data)
    const size = new DataView(plain.buffer).getUint32(0)
    const info = JSON.parse(new TextDecoder().decode(plain.slice(4, 4 + size))) as { name: string; type: string }
    out.push({ id: row.id, file: new File([plain.slice(4 + size)], info.name, { type: info.type }) })
  }
  return out
})
export const clearShared = (ids: number[]) => withDb(async (db) => {
  for (const id of ids) await db.delete('items', id)
})
