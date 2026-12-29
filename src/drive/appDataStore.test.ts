import { createAppDataStore } from './appDataStore'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const setup = (...replies: (Response | Error)[]) => {
  const calls: { url: URL; init: RequestInit }[] = []
  const fetchFn = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url: new URL(url), init })
    const r = replies.shift()!
    if (r instanceof Error) throw r
    return r
  }) as typeof fetch
  return { calls, store: createAppDataStore(() => 'segredo-token', fetchFn) }
}
const f = (id: string, name: string) => ({ id, name, modifiedTime: '2026-01-01T00:00:00Z' })

test('lista todas as páginas da pasta do app', async () => {
  const { calls, store } = setup(json({ files: [f('1', 'a')], nextPageToken: 'p2' }), json({ files: [f('2', 'b')] }))
  expect((await store.list()).map((x) => x.id)).toEqual(['1', '2'])
  expect(calls.map((c) => c.url.searchParams.get('spaces'))).toEqual(['appDataFolder', 'appDataFolder'])
  expect(calls[1]!.url.searchParams.get('pageToken')).toBe('p2')
})
test('cria na pasta do app', async () => {
  const { calls, store } = setup(json({ files: [] }), json(f('1', 'novo')))
  await store.put('novo', new Blob(['x']))
  expect(calls[1]!.init.method).toBe('POST')
  expect(await (calls[1]!.init.body as Blob).text()).toContain('"parents":["appDataFolder"]')
})
test('substitui pelo nome', async () => {
  const { calls, store } = setup(json({ files: [f('9', 'n')] }), json(f('9', 'n')))
  await store.put('n', new Blob(['x']))
  expect(calls[1]!.init.method).toBe('PATCH')
  expect(calls[1]!.url.pathname).toMatch(/\/9$/)
})
test('escapa aspas no nome', async () => {
  const { calls, store } = setup(json({ files: [] }), json(f('1', 'x')))
  await store.put("d'agua", new Blob(['x']))
  expect(calls[0]!.url.searchParams.get('q')).toContain("d\\'agua")
})
test.each([
  [json({}, 401), 'expired'],
  [json({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, 403), 'quota'],
  [json({}, 403), 'forbidden'],
  [new TypeError('rede'), 'offline'],
  [json({}, 500), 'unknown'],
])('traduz erros %#', async (reply, code) => {
  const error = await setup(reply).store.list().catch((e) => e)
  expect(error.code).toBe(code)
  expect(String(error)).not.toContain('segredo-token')
})
test('apagar algo que já não existe não é erro', async () => {
  await expect(setup(json({}, 404)).store.remove('1')).resolves.toBeUndefined()
})
test('diferencia Drive desligado no projeto de permissão negada', async () => {
  const store = (reason: string) => createAppDataStore(() => 't', async () => new Response(JSON.stringify({ error: { errors: [{ reason }] } }), { status: 403 }))
  await expect(store('accessNotConfigured').list()).rejects.toMatchObject({ code: 'drive-off' })
  await expect(store('insufficientPermissions').list()).rejects.toMatchObject({ code: 'forbidden' })
})
