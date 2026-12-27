import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createGoogleSession, type Session } from '../auth/googleSession'
import type { Community } from '../community/community'
import type { Repository } from '../data/repository'
import { eraseRemote, syncNow } from '../data/sync'
import { createAppDataStore, type AppDataStore } from '../drive/appDataStore'
import { isConfigured } from './messages'

/** Marca que a página saiu para o login do Google e vai voltar. */
export const RETURNING = 'contaprova-voltando'
export type Account = { uid: string; email: string }
const ACCOUNT = 'contaprova-conta'
export const savedAccount = (): Account | null => JSON.parse(localStorage.getItem(ACCOUNT) ?? 'null')
export const saveAccount = (a: Account | null) => (a ? localStorage.setItem(ACCOUNT, JSON.stringify({ uid: a.uid, email: a.email })) : localStorage.removeItem(ACCOUNT))
export const googleSession = async () => createGoogleSession((await import('../auth/firebaseGateway')).firebaseGateway)
/** Carrega o login antes do toque: navegadores bloqueiam a janela que demora a abrir. */
export const prepareLogin = () => {
  if (isConfigured()) void import('../auth/firebaseGateway').then((m) => m.prepare()).catch(() => {})
}
export const connectByRedirect = async () => {
  sessionStorage.setItem(RETURNING, '1')
  await (await googleSession()).signIn('redirect')
}
export const loadCommunity = async (): Promise<Community> => {
  const [{ createCommunity }, { firestoreGateway }] = await Promise.all([import('../community/community'), import('../community/firestoreGateway')])
  return createCommunity(firestoreGateway)
}

export type SyncStatus = { running: boolean; error: unknown; last: number | null }
type App = {
  repo: Repository
  demo: boolean
  account: Account
  store: AppDataStore | undefined
  status: SyncStatus
  sync(): Promise<void>
  connect(): Promise<AppDataStore>
  eraseDrive(): Promise<void>
  lock(): void
  leave(): Promise<void>
  toast(text: string): void
}
const Context = createContext<App | null>(null)
export const useApp = () => useContext(Context)!
/** Redesenha a tela sempre que um registro muda. */
export function useRepo() {
  const { repo } = useApp()
  useSyncExternalStore(repo.subscribe, repo.version)
  return repo
}

type Props = { repo: Repository; account: Account; demo: boolean; token: string | null; onToken(t: string | null): void; onLock(): void; onLeave(): Promise<void>; children: ReactNode }
export function AppProvider({ repo, account, demo, token, onToken, onLock, onLeave, children }: Props) {
  const [status, setStatus] = useState<SyncStatus>({ running: false, error: null, last: null })
  const [note, setNote] = useState('')
  const busy = useRef<Promise<void> | null>(null)
  const store = token ? createAppDataStore(() => token) : undefined

  const erasing = useRef(false)
  useEffect(() => { if (!demo) prepareLogin() }, [demo])

  const run = useCallback((target: AppDataStore) => (erasing.current ? Promise.resolve() : busy.current ??= (async () => {
    setStatus((s) => ({ ...s, running: true, error: null }))
    try {
      await syncNow(repo, target)
      setStatus({ running: false, error: null, last: Date.now() })
    } catch (error) {
      if ((error as { code?: string }).code === 'expired') onToken(null)
      setStatus((s) => ({ ...s, running: false, error }))
    } finally {
      busy.current = null
    }
  })()), [repo, onToken])

  const connect = async () => {
    try {
      const s = (await (await googleSession()).signIn('popup')) as Session
      if (s.uid !== account.uid) throw Object.assign(new Error('wrong-account'), { code: 'wrong-account' })
      setStatus((x) => ({ ...x, error: null }))
      onToken(s.driveToken)
      return createAppDataStore(() => s.driveToken)
    } catch (error) {
      setStatus((x) => ({ ...x, error }))
      throw error
    }
  }
  /** Pede o login de novo, para a sincronização, e só então apaga: nada volta para o Drive no meio. */
  const eraseDrive = async () => {
    erasing.current = true
    try {
      const target = await connect().catch((error: { code?: string }) => {
        if (error.code === 'popup-blocked' && store) return store
        throw error
      })
      await busy.current
      await eraseRemote(target)
    } catch (error) {
      erasing.current = false
      throw error
    }
  }
  const sync = async () => {
    try {
      await run(store ?? (await connect()))
    } catch { /* o aviso já está em `status` */ }
  }

  const version = useSyncExternalStore(repo.subscribe, repo.version)
  const [first, setFirst] = useState(true)
  useEffect(() => {
    if (!token || demo || (!first && !repo.pending())) return
    const t = setTimeout(() => {
      setFirst(false)
      void run(createAppDataStore(() => token))
    }, first ? 0 : 2500)
    return () => clearTimeout(t)
  }, [token, demo, version, first, repo, run])

  const minutes = repo.profile()?.lockMinutes ?? 5
  useEffect(() => {
    if (demo) return
    let last = Date.now()
    const active = () => { last = Date.now() }
    const check = () => { if (Date.now() - last > minutes * 60_000) onLock() }
    const timer = setInterval(check, 10_000)
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, active, { passive: true }))
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      events.forEach((e) => window.removeEventListener(e, active))
      document.removeEventListener('visibilitychange', check)
    }
  }, [demo, minutes, onLock])

  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(''), 5000)
    return () => clearTimeout(t)
  }, [note])

  return (
    <Context.Provider value={{ repo, demo, account, store, status, sync, connect, eraseDrive, lock: onLock, leave: onLeave, toast: setNote }}>
      {children}
      <div className="toast" role="status" data-on={!!note}>{note}</div>
    </Context.Provider>
  )
}
