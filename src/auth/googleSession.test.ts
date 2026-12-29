import { createGoogleSession, DRIVE_SCOPE, type AuthGateway } from './googleSession'

const result = { uid: 'u1', email: 'a@exemplo.com', accessToken: 'tok' }
const gateway = (over: Partial<AuthGateway> = {}): AuthGateway => ({
  popup: vi.fn(async () => result),
  redirect: vi.fn(async () => {}),
  redirectResult: vi.fn(async () => null),
  signOut: vi.fn(async () => {}),
  deleteAccount: vi.fn(async () => {}),
  ...over,
})
const scopes = (scope: string) => (async () => new Response(JSON.stringify({ scope }))) as unknown as typeof fetch
const ok = scopes(`openid ${DRIVE_SCOPE}`)
const fail = (code: string) => gateway({ popup: async () => { throw Object.assign(new Error(), { code }) } })

test('pede só a pasta do app', async () => {
  const g = gateway()
  await createGoogleSession(g, ok).signIn('popup')
  expect(g.popup).toHaveBeenCalledWith([DRIVE_SCOPE])
  expect(DRIVE_SCOPE).toBe('https://www.googleapis.com/auth/drive.appdata')
})
test('permissão desmarcada', async () => {
  await expect(createGoogleSession(gateway(), scopes('openid email')).signIn('popup')).rejects.toMatchObject({ code: 'drive-denied' })
})
test.each([
  ['auth/popup-closed-by-user', 'cancelled'],
  ['auth/popup-blocked', 'popup-blocked'],
  ['auth/network-request-failed', 'offline'],
  ['auth/outra', 'unknown'],
])('%s vira %s', async (code, expected) => {
  await expect(createGoogleSession(fail(code), ok).signIn('popup')).rejects.toMatchObject({ code: expected })
})
test('volta do redirecionamento', async () => {
  expect(await createGoogleSession(gateway(), ok).finishRedirect()).toBeNull()
  expect(await createGoogleSession(gateway({ redirectResult: async () => result }), ok).finishRedirect())
    .toEqual({ uid: 'u1', email: 'a@exemplo.com', driveToken: 'tok' })
})
test('não grava a permissão nem a envia no endereço', async () => {
  const fetchFn = vi.fn(ok)
  await createGoogleSession(gateway(), fetchFn).signIn('popup')
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('tok')
  expect(String(fetchFn.mock.calls[0]![0])).not.toContain('=')
})
test('erro desconhecido leva o código do Google, para dar para investigar', async () => {
  const failing = { popup: () => Promise.reject({ code: 'auth/internal-error' }) } as unknown as Parameters<typeof createGoogleSession>[0]
  await expect(createGoogleSession(failing).signIn('popup')).rejects.toMatchObject({ code: 'unknown', detail: 'auth/internal-error' })
})
