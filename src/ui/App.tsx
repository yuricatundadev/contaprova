import { useCallback, useEffect, useState } from 'react'
import { createLocal, deleteLocal, type Local } from '../data/local'
import { openRepository, type Repository } from '../data/repository'
import { readRemoteHeader } from '../data/sync'
import { createAppDataStore } from '../drive/appDataStore'
import { today } from '../domain/periods'
import type { Session } from '../auth/googleSession'
import { changePassword, createVault, unlock, type Vault, type VaultHeader } from '../vault/vault'
import { forgetInbox, setInboxKey } from '../share/inbox'
import { AppProvider, googleSession, loadCommunity, saveAccount, savedAccount, type Account } from './context'
import { useRoute } from './common'
import { Landing, Setup, Unlock } from './Gate'
import { Legal, POLICY_VERSION } from './Legal'
import { Shell } from './Shell'
import { setUsageAllowed, usageAllowed } from './usage'

type State =
  | { at: 'loading' } | { at: 'landing' }
  | { at: 'setup'; account: Account; local: Local }
  | { at: 'locked'; account: Account; local: Local; header: VaultHeader }
  | { at: 'open'; account: Account; repo: Repository; demo: boolean }
const DEMO: Account = { uid: 'demonstracao', email: '' }

export default function App() {
  const [state, setState] = useState<State>({ at: 'loading' })
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const route = useRoute()

  const enter = useCallback(async (session: Session) => {
    const account = { uid: session.uid, email: session.email }
    const local = await createLocal(account.uid)
    let header = await local.getHeader()
    if (!header) {
      header = (await readRemoteHeader(createAppDataStore(() => session.driveToken))) ?? undefined
      if (header) await local.setHeader(header)
    }
    saveAccount(account)
    setToken(session.driveToken)
    setState(header ? { at: 'locked', account, local, header } : { at: 'setup', account, local })
  }, [])

  useEffect(() => {
    void (async () => {
      try {
        if (sessionStorage.getItem('contaprova-voltando')) {
          sessionStorage.removeItem('contaprova-voltando')
          const s = await (await googleSession()).finishRedirect()
          if (s) return await enter(s)
        }
        const account = savedAccount()
        if (account) {
          const local = await createLocal(account.uid)
          const header = await local.getHeader()
          if (header) return setState({ at: 'locked', account, local, header })
          await local.close()
        }
      } catch (e) {
        setError(e)
      }
      setState({ at: 'landing' })
    })()
  }, [enter])

  const signIn = async (mode: 'popup' | 'redirect') => {
    setError(null)
    try {
      if (mode === 'redirect') sessionStorage.setItem('contaprova-voltando', '1')
      const s = await (await googleSession()).signIn(mode)
      if (s) await enter(s)
    } catch (e) {
      sessionStorage.removeItem('contaprova-voltando')
      setError(e)
    }
  }
  const open = async (account: Account, local: Local, vault: Vault) => {
    await setInboxKey((await local.getHeader())!)
    const repo = await openRepository(local, vault)
    setState({ at: 'open', account, repo, demo: false })
    if (navigator.onLine) void loadCommunity().then(async (c) => {
      await c.ensureAccount(account.uid, POLICY_VERSION)
      await c.registerUse(account.uid, usageAllowed(), today())
    }).catch(() => {})
    void navigator.storage?.persist?.()
    return repo
  }
  const demo = async () => {
    await deleteLocal(DEMO.uid)
    const local = await createLocal(DEMO.uid)
    const { header, vault } = await createVault(crypto.randomUUID(), 1000)
    await local.setHeader(header)
    const repo = await openRepository(local, vault)
    const { demoRecords, demoReceipt } = await import('../demo/demo')
    const records = demoRecords(today())
    const receipt = await demoReceipt()
    const target = records.findLast((r) => r.type === 'entry' && r.party === 'João Exemplo')
    if (receipt && target?.type === 'entry') target.attachments = [await repo.addFile(receipt, receipt.name)]
    await repo.merge(records)
    location.hash = '/'
    setState({ at: 'open', account: DEMO, repo, demo: true })
  }
  const lock = useCallback(() => {
    setState((s) => {
      if (s.at !== 'open' || s.demo) return s
      void s.repo.local.getHeader().then((header) => setState({ at: 'locked', account: s.account, local: s.repo.local, header: header! }))
      return { at: 'loading' }
    })
  }, [])
  /** Sai da conta e apaga a cópia deste aparelho. O que está no Drive continua lá. */
  const leave = async (account: Account, local: Local) => {
    await local.close()
    await deleteLocal(account.uid)
    if (account.uid !== DEMO.uid) {
      await forgetInbox()
      saveAccount(null)
      await googleSession().then((g) => g.signOut()).catch(() => {})
    }
    setToken(null)
    location.hash = '/'
    setState({ at: 'landing' })
  }

  if (state.at !== 'open' && (route.name === 'privacidade' || route.name === 'termos')) return <Legal kind={route.name} />
  switch (state.at) {
    case 'loading': return <main className="gate" aria-busy="true"><p>Abrindo...</p></main>
    case 'landing': return <Landing onSignIn={signIn} onDemo={demo} error={error} />
    case 'setup': return (
      <Setup onLeave={() => leave(state.account, state.local)} onReady={async (made, choice) => {
        setUsageAllowed(choice.usage)
        await state.local.setHeader(made.header)
        const repo = await open(state.account, state.local, made.vault)
        await repo.save({ id: 'profile', type: 'profile', updatedAt: 0, name: '', phone: '', city: '', drives: choice.drives, lockMinutes: 5, reviewAsked: false })
      }} />
    )
    case 'locked': return (
      <Unlock header={state.header} email={state.account.email} onLeave={() => leave(state.account, state.local)}
        onOpen={async (vault) => void (await open(state.account, state.local, vault))}
        onReset={async (recoveryCode, password) => {
          const header = await changePassword(state.header, { recoveryCode }, password)
          await state.local.setHeader(header)
          await open(state.account, state.local, await unlock(header, { password }))
        }} />
    )
    case 'open': return (
      <AppProvider repo={state.repo} account={state.account} demo={state.demo} token={state.demo ? null : token}
        onToken={setToken} onLock={lock} onLeave={() => leave(state.account, state.repo.local)}>
        <Shell route={route} />
      </AppProvider>
    )
  }
}
