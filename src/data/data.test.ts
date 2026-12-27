import { openDB } from 'idb'
import type { AppDataStore } from '../drive/appDataStore'
import type { Entry } from '../domain/model'
import { createVault } from '../vault/vault'
import { exportBackup, importBackup } from './backup'
import { createLocal, deleteLocal, dbName } from './local'
import { openRepository, type Repository } from './repository'
import { syncNow } from './sync'

const PASS = 'ladeira azul 42'
const entry = (over: Partial<Entry> = {}): Entry => ({
  id: crypto.randomUUID(), type: 'entry', updatedAt: 0, kind: 'gasto', amountCents: 8000, date: '2026-03-10', party: 'Fulano Secreto', category: 'outros',
  area: 'pessoal', method: 'pix', reference: '', note: '', attachments: [], ...over,
})
const blob = (s: string) => new Blob([s], { type: 'image/png' })
const created = createVault(PASS, 1000)
let n = 0
async function device(header?: Awaited<typeof created>['header']) {
  const { header: h, vault } = await created
  const local = await createLocal(`u${++n}`)
  await local.setHeader(header ?? h)
  return openRepository(local, vault)
}
function drive() {
  const files = new Map<string, { id: string; name: string; modifiedTime: string; data: Blob }>()
  let clock = 0
  let failOn: ((name: string) => boolean) | null = null
  const store: AppDataStore = {
    list: async () => [...files.values()].map(({ id, name, modifiedTime }) => ({ id, name, modifiedTime })),
    async put(name, data) {
      if (failOn?.(name)) throw Object.assign(new Error('offline'), { code: 'offline' })
      const f = { id: name, name, modifiedTime: String(++clock), data }
      files.set(name, f)
      return f
    },
    get: async (id) => files.get(id)!.data,
    remove: async (id) => void files.delete(id),
  }
  return { store, files, fail: (f: typeof failOn) => { failOn = f } }
}
const parties = (r: Repository) => r.entries().map((e) => e.party).sort()

test('guarda e reabre registros e comprovantes', async () => {
  const r = await device()
  const att = await r.addFile(blob('imagem'), 'nota.png')
  await r.save(entry({ attachments: [att] }))
  const again = await openRepository(r.local, r.vault)
  expect(parties(again)).toEqual(['Fulano Secreto'])
  expect(await (await again.readFile(att))!.text()).toBe('imagem')
  expect(att.hash).toMatch(/^[0-9a-f]{64}$/)
})
test('nada legível fica no aparelho', async () => {
  const r = await device()
  await r.save(entry({ attachments: [await r.addFile(blob('conteudo-aberto'), 'nota-aberta.png')] }))
  const db = await openDB(dbName(`u${n}`))
  let dump = ''
  for (const s of db.objectStoreNames) for (const v of await db.getAll(s)) dump += JSON.stringify(v, (_, x) => (x instanceof Uint8Array || x instanceof ArrayBuffer ? new TextDecoder().decode(x) : x))
  expect(dump).not.toMatch(/Fulano|conteudo-aberto|nota-aberta/)
})
test('dois aparelhos trocam registros e comprovantes', async () => {
  const [a, b, d] = [await device(), await device(), drive()]
  const att = await a.addFile(blob('img'), 'n.png')
  await a.save(entry({ party: 'A', attachments: [att] }))
  await b.save(entry({ party: 'B' }))
  await syncNow(a, d.store); await syncNow(b, d.store); await syncNow(a, d.store)
  expect(parties(a)).toEqual(['A', 'B'])
  expect(parties(b)).toEqual(['A', 'B'])
  expect(await (await b.readFile(att, d.store))!.text()).toBe('img')
  expect(a.pending()).toBe(0)
  for (const f of d.files.values()) if (f.name !== 'vault.json') expect(await f.data.text()).not.toContain('Fulano')
})
test('conflito: vale a alteração mais recente; exclusão também sincroniza', async () => {
  const [a, b, d] = [await device(), await device(), drive()]
  const e = entry()
  await a.save(e); await syncNow(a, d.store); await syncNow(b, d.store)
  await a.save({ ...e, party: 'antiga' })
  await new Promise((r) => setTimeout(r, 5))
  await b.save({ ...e, party: 'nova' })
  await syncNow(a, d.store); await syncNow(b, d.store); await syncNow(a, d.store)
  expect(parties(a)).toEqual(['nova'])
  expect(parties(b)).toEqual(['nova'])
  await a.remove(e.id)
  await syncNow(a, d.store); await syncNow(b, d.store)
  expect(parties(b)).toEqual([])
})
test('excluir registro apaga o comprovante no aparelho e no Drive', async () => {
  const [a, d] = [await device(), drive()]
  const att = await a.addFile(blob('x'), 'x.png')
  const e = entry({ attachments: [att] })
  await a.save(e); await syncNow(a, d.store)
  expect([...d.files.keys()]).toContain(`file-${att.id}.enc`)
  await a.remove(e.id); await syncNow(a, d.store)
  expect([...d.files.keys()]).not.toContain(`file-${att.id}.enc`)
  expect(await a.readFile(att)).toBeNull()
})
test('envio interrompido continua pendente e termina depois', async () => {
  const [a, b, d] = [await device(), await device(), drive()]
  await a.save(entry({ attachments: [await a.addFile(blob('x'), 'x.png')] }))
  d.fail((name) => name.startsWith('records-'))
  await expect(syncNow(a, d.store)).rejects.toMatchObject({ code: 'offline' })
  expect(a.pending()).toBeGreaterThan(0)
  d.fail(null)
  await syncNow(a, d.store); await syncNow(b, d.store)
  expect(parties(b)).toHaveLength(1)
})
test('recusa misturar cofres diferentes', async () => {
  const [a, d] = [await device(), drive()]
  await syncNow(a, d.store)
  const other = await createVault(PASS, 1000)
  const local = await createLocal(`u${++n}`)
  await local.setHeader(other.header)
  await expect(syncNow(await openRepository(local, other.vault), d.store)).rejects.toMatchObject({ code: 'vault-mismatch' })
})
test('backup restaura em outro cofre e exige a senha', async () => {
  const a = await device()
  const att = await a.addFile(blob('img'), 'n.png')
  await a.save(entry({ party: 'Guardado', attachments: [att] }))
  const file = await exportBackup(a)
  const other = await createVault('outra senha boa 7', 1000)
  const local = await createLocal(`u${++n}`)
  await local.setHeader(other.header)
  const target = await openRepository(local, other.vault)
  await expect(importBackup(target, file, 'senha errada')).rejects.toMatchObject({ code: 'wrong-secret' })
  await importBackup(target, file, PASS)
  expect(parties(target)).toEqual(['Guardado'])
  expect(await (await target.readFile(att))!.text()).toBe('img')
  await expect(importBackup(target, blob('lixo'), PASS)).rejects.toMatchObject({ code: 'invalid-backup' })
})
test('apagar tudo do aparelho', async () => {
  const a = await device()
  await a.save(entry())
  await a.local.close()
  await deleteLocal(`u${n}`)
  expect(await (await createLocal(`u${n}`)).getHeader()).toBeUndefined()
})
