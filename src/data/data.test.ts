import { openDB } from 'idb'
import type { AppDataStore } from '../drive/appDataStore'
import type { Entry } from '../domain/model'
import { changePassword, createVault } from '../vault/vault'
import { exportBackup, importBackup } from './backup'
import { createLocal, deleteLocal, dbName } from './local'
import { openRepository, type Repository } from './repository'
import { eraseRemote, syncNow } from './sync'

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
  const { file } = await exportBackup(a)
  const other = await createVault('outra senha boa 7', 1000)
  const local = await createLocal(`u${++n}`)
  await local.setHeader(other.header)
  const target = await openRepository(local, other.vault)
  await expect(importBackup(target, file, 'senha errada')).rejects.toMatchObject({ code: 'wrong-secret' })
  await importBackup(target, file, PASS)
  expect(parties(target)).toEqual(['Guardado'])
  expect(await (await target.readFile(target.entries()[0]!.attachments[0]!))!.text()).toBe('img')
  await expect(importBackup(target, blob('lixo'), PASS)).rejects.toMatchObject({ code: 'invalid-backup' })
})
test('apagar tudo do aparelho', async () => {
  const a = await device()
  await a.save(entry())
  await a.local.close()
  await deleteLocal(`u${n}`)
  expect(await (await createLocal(`u${n}`)).getHeader()).toBeUndefined()
})

const tick = () => new Promise((r) => setTimeout(r, 5))
const dumpOf = async () => {
  const db = await openDB(dbName(`u${n}`))
  let dump = ''
  for (const s of db.objectStoreNames) dump += JSON.stringify([await db.getAllKeys(s), await db.getAll(s)], (_, x) => (x instanceof Uint8Array || x instanceof ArrayBuffer ? new TextDecoder().decode(x) : x))
  return dump
}
describe('achados da revisão', () => {
  test('restaurar traz de volta registro excluído, com o comprovante, e chega aos outros aparelhos', async () => {
    const [a, b, d] = [await device(), await device(), drive()]
    const e = entry({ party: 'Volta', attachments: [await a.addFile(blob('img'), 'n.png')] })
    await a.save(e, entry({ party: 'Fica' }))
    await syncNow(a, d.store)
    const { file } = await exportBackup(a)
    await a.remove(e.id)
    await syncNow(a, d.store); await syncNow(b, d.store)
    expect(await importBackup(a, file, PASS)).toBe(1)
    expect(parties(a)).toEqual(['Fica', 'Volta'])
    const back = a.entries().find((x) => x.party === 'Volta')!
    expect(await (await a.readFile(back.attachments[0]!))!.text()).toBe('img')
    await syncNow(a, d.store); await syncNow(b, d.store); await syncNow(a, d.store)
    expect(parties(b)).toEqual(['Fica', 'Volta'])
    expect(await (await b.readFile(b.entries().find((x) => x.party === 'Volta')!.attachments[0]!, d.store))!.text()).toBe('img')
  })
  test('backup avisa quantos comprovantes ficaram de fora', async () => {
    const [a, b, d] = [await device(), await device(), drive()]
    await a.save(entry({ attachments: [await a.addFile(blob('img'), 'n.png')] }))
    await syncNow(a, d.store); await syncNow(b, d.store)
    expect(b.missingFiles()).toBe(1)
    expect((await exportBackup(b)).missing).toBe(1)
    expect((await exportBackup(b, d.store)).missing).toBe(0)
  })
  test('remover um comprovante e editar em outro aparelho: as duas mudanças valem', async () => {
    const [a, b, d] = [await device(), await device(), drive()]
    const [x, y] = [await a.addFile(blob('x'), 'x.png'), await a.addFile(blob('y'), 'y.png')]
    const e = entry({ attachments: [x, y] })
    await a.save(e); await syncNow(a, d.store); await syncNow(b, d.store)
    await a.save({ ...e, attachments: [y] })
    await tick()
    await b.save({ ...e, note: 'depois' })
    await syncNow(b, d.store); await syncNow(a, d.store); await syncNow(b, d.store); await syncNow(a, d.store)
    for (const r of [a, b]) {
      expect(r.entries()[0]).toMatchObject({ note: 'depois', attachments: [{ id: y.id }] })
      expect(await (await r.readFile(y, d.store))!.text()).toBe('y')
    }
  })
  test('excluir em um aparelho e editar depois no outro mantém o comprovante', async () => {
    const [a, b, d] = [await device(), await device(), drive()]
    const x = await a.addFile(blob('x'), 'x.png')
    const e = entry({ attachments: [x] })
    await a.save(e); await syncNow(a, d.store); await syncNow(b, d.store)
    await a.remove(e.id)
    await tick()
    await b.save({ ...e, note: 'depois' })
    await syncNow(b, d.store); await syncNow(a, d.store); await syncNow(b, d.store)
    for (const r of [a, b]) expect(await (await r.readFile(r.entries()[0]!.attachments[0]!, d.store))!.text()).toBe('x')
  })
  test.each(['quem anexou envia primeiro', 'quem editou envia primeiro'])('anexar e editar ao mesmo tempo não perde o comprovante: %s', async (order) => {
    const [a, b, d] = [await device(), await device(), drive()]
    const e = entry()
    await a.save(e); await syncNow(a, d.store); await syncNow(b, d.store)
    const x = await b.addFile(blob('x'), 'x.png')
    await b.save({ ...e, attachments: [x] })
    await tick()
    await a.save({ ...e, note: 'depois' })
    const [p, q] = order.startsWith('quem anexou') ? [b, a] : [a, b]
    await syncNow(p, d.store); await syncNow(q, d.store); await syncNow(p, d.store); await syncNow(q, d.store)
    for (const r of [a, b]) {
      expect(r.entries()[0]!.note).toBe('depois')
      expect(await (await r.readFile(r.entries()[0]!.attachments[0]!, d.store))!.text()).toBe('x')
      expect(r.pending()).toBe(0)
    }
  })
  test('duas abas abertas não apagam o que a outra enviou', async () => {
    const [one, d] = [await device(), drive()]
    const two = await openRepository(one.local, one.vault)
    await one.save(entry({ party: 'Y' })); await syncNow(one, d.store)
    await two.save(entry({ party: 'Z' })); await syncNow(two, d.store)
    const fresh = await device()
    await syncNow(fresh, d.store)
    expect(parties(fresh)).toEqual(['Y', 'Z'])
    await vi.waitFor(() => expect(parties(one)).toEqual(['Y', 'Z']))
  })
  test('cofre fechado esquece os dados e não envia um arquivo vazio', async () => {
    const [a, d] = [await device(), drive()]
    await a.save(entry())
    a.close()
    expect(a.entries()).toEqual([])
    await expect(syncNow(a, d.store)).rejects.toThrow()
    expect([...d.files.keys()].some((k) => k.startsWith('records-'))).toBe(false)
  })
  test('chaves dos registros não revelam nomes nem categorias', async () => {
    const r = await device()
    await r.save({ id: 'merchant:joao da silva', type: 'merchant', updatedAt: 0, party: 'joao da silva', category: 'casa' }, { id: 'small-purchases:padaria', type: 'dismissal', updatedAt: 0, until: '' })
    expect(await dumpOf()).not.toMatch(/joao|silva|padaria|merchant/)
    expect((await openRepository(r.local, r.vault)).merchants()).toHaveLength(1)
  })
  test('trocar a senha conta como pendente e chega ao Drive', async () => {
    const [a, d] = [await device(), drive()]
    await syncNow(a, d.store)
    expect(a.pending()).toBe(0)
    await a.local.setHeader(await changePassword((await a.local.getHeader())!, { password: PASS }, 'nova senha longa 9'))
    await a.refresh()
    expect(a.pending()).toBe(1)
    await syncNow(a, d.store)
    expect(a.pending()).toBe(0)
    expect(JSON.parse(await d.files.get('vault.json')!.data.text()).rev).toBe(2)
  })
  test('apagar tudo do Drive alcança o que chegou durante a limpeza', async () => {
    const [a, d] = [await device(), drive()]
    await a.save(entry()); await syncNow(a, d.store)
    let late = true
    const store = { ...d.store, remove: async (id: string) => { await d.store.remove(id); if (late) { late = false; await d.store.put('file-atrasado.enc', blob('x')) } } }
    await eraseRemote(store)
    expect(d.files.size).toBe(0)
  })
  test('exclusão recebida também sai do arquivo deste aparelho no Drive', async () => {
    const [a, b, d] = [await device(), await device(), drive()]
    const e = entry()
    await a.save(e); await syncNow(a, d.store)
    await b.save(entry({ party: 'B' })); await syncNow(b, d.store)
    await a.remove(e.id); await syncNow(a, d.store); await syncNow(b, d.store)
    for (const [name, f] of d.files) if (name.startsWith('records-')) expect(JSON.stringify(await a.unseal(new Uint8Array(await f.data.arrayBuffer())))).not.toContain('Fulano')
  })
  test('rascunho fica criptografado e volta com os arquivos', async () => {
    const r = await device()
    await r.saveDraft('d1', { party: 'Fulano Secreto' }, [new File(['foto-aberta'], 'nota-aberta.png', { type: 'image/png' })])
    expect(await dumpOf()).not.toMatch(/Fulano|foto-aberta|nota-aberta/)
    const [draft] = await r.drafts()
    expect(draft).toMatchObject({ id: 'd1', fields: { party: 'Fulano Secreto' } })
    expect([draft!.files[0]!.name, await draft!.files[0]!.text()]).toEqual(['nota-aberta.png', 'foto-aberta'])
    await r.dropDraft('d1')
    expect(await r.drafts()).toEqual([])
  })
})
