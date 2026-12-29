export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export type Session = { uid: string; email: string; driveToken: string }
export type AuthErrorCode = 'recent-login' | 'cancelled' | 'popup-blocked' | 'drive-denied' | 'offline' | 'unknown'
export class AuthError extends Error {
  readonly code: AuthErrorCode
  /** Código original do Google, mostrado quando não há mensagem própria. */
  readonly detail: string | undefined
  constructor(code: AuthErrorCode, detail?: string) {
    super(code)
    this.code = code
    this.detail = detail
  }
}
export type GoogleResult = { uid: string; email: string; accessToken: string }
export interface AuthGateway {
  popup(scopes: string[]): Promise<GoogleResult>
  redirect(scopes: string[]): Promise<void>
  redirectResult(): Promise<GoogleResult | null>
  signOut(): Promise<void>
  deleteAccount(): Promise<void>
}

const CODES: Record<string, AuthErrorCode> = {
  'auth/popup-closed-by-user': 'cancelled',
  'auth/cancelled-popup-request': 'cancelled',
  'auth/user-cancelled': 'cancelled',
  'auth/popup-blocked': 'popup-blocked',
  'auth/network-request-failed': 'offline',
  'auth/requires-recent-login': 'recent-login',
}

export function createGoogleSession(gateway: AuthGateway, fetchFn: typeof fetch = (...a) => fetch(...a)) {
  async function translate<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      if (error instanceof AuthError) throw error
      const detail = (error as { code?: string }).code ?? ''
      throw new AuthError(CODES[detail] ?? 'unknown', detail)
    }
  }
  async function toSession(r: GoogleResult): Promise<Session> {
    let granted: string
    try {
      const res = await fetchFn('https://oauth2.googleapis.com/tokeninfo', {
        method: 'POST',
        body: new URLSearchParams({ access_token: r.accessToken }),
      })
      granted = ((await res.json()) as { scope?: string }).scope ?? ''
    } catch {
      throw new AuthError('offline')
    }
    if (!granted.split(' ').includes(DRIVE_SCOPE)) throw new AuthError('drive-denied')
    return { uid: r.uid, email: r.email, driveToken: r.accessToken }
  }
  return {
    signIn: (mode: 'popup' | 'redirect') => translate(async () => {
      if (mode === 'popup') return toSession(await gateway.popup([DRIVE_SCOPE]))
      await gateway.redirect([DRIVE_SCOPE])
      return null
    }),
    finishRedirect: () => translate(async () => {
      const r = await gateway.redirectResult()
      return r ? toSession(r) : null
    }),
    signOut: () => gateway.signOut(),
    /** O Firebase exige login recente: chame logo depois de `signIn`. */
    deleteAccount: () => translate(() => gateway.deleteAccount()),
  }
}
export type GoogleSession = ReturnType<typeof createGoogleSession>
