import { deleteDB, openDB, type DBSchema } from 'idb'
import type { VaultHeader } from '../vault/vault'

interface Schema extends DBSchema {
  meta: { key: string; value: unknown }
  records: { key: string; value: { id: string; data: Uint8Array; synced: boolean; updatedAt: number } }
  // `synced` é número para ter índice: contar pendências não pode carregar todos os comprovantes.
  files: { key: string; value: { id: string; data: Uint8Array; synced: 0 | 1 }; indexes: { synced: number } }
}
export const dbName = (uid: string) => `contaprova-${uid}`

export async function createLocal(uid: string) {
  const db = await openDB<Schema>(dbName(uid), 1, {
    upgrade(d) {
      d.createObjectStore('meta')
      d.createObjectStore('records', { keyPath: 'id' })
      d.createObjectStore('files', { keyPath: 'id' }).createIndex('synced', 'synced')
    },
    blocking: () => db.close(),
  })
  const meta = async <T>(key: string) => (await db.get('meta', key)) as T | undefined
  return {
    db,
    getHeader: () => meta<VaultHeader>('header'),
    setHeader: async (h: VaultHeader) => void (await db.put('meta', h, 'header')),
    meta,
    setMeta: async (key: string, value: unknown) => void (await db.put('meta', value, key)),
    close: async () => db.close(),
  }
}
export type Local = Awaited<ReturnType<typeof createLocal>>
export const deleteLocal = (uid: string) => deleteDB(dbName(uid))
