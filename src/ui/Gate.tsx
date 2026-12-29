import { useEffect, useState } from 'react'
import { createVault, passwordProblem, unlock, type VaultHeader } from '../vault/vault'
import { Confirm, Field, Icon } from './common'
import { isConfigured, messageFor } from './messages'

/** No celular, a janela do Google vira outra aba, e o navegador pode descartar a do app antes da volta. */
const SAME_TAB = matchMedia('(pointer: coarse)').matches

export function Landing({ onSignIn, onDemo, error }: { onSignIn(mode: 'popup' | 'redirect'): Promise<void>; onDemo(): Promise<void>; error: unknown }) {
  const [busy, setBusy] = useState(false)
  const act = (f: () => Promise<void>) => async () => {
    setBusy(true)
    try { await f() } finally { setBusy(false) }
  }
  // Quem volta da tela do Google pelo botão "voltar" encontra a página congelada como estava.
  useEffect(() => {
    const back = () => setBusy(false)
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])
  return (
    <main className="landing">
      <div className="landing-text">
        <p className="brand"><img src="/icone.svg" alt="" width="36" height="36" /> Contaprova</p>
        <h1>Controle seus gastos. Guarde seus comprovantes.</h1>
        <p>Fotografe a nota ou receba o Pix do banco. O app lê os dados, você confere e encontra tudo depois em segundos. Para quem dirige e para quem não dirige.</p>
        {!!error && <p className="notice" role="alert">{messageFor(error)} <button className="link" onClick={act(() => onSignIn('redirect'))}>Entrar sem abrir janela</button></p>}
        <div className="actions">
          <button className="primary" disabled={busy || !isConfigured()} onClick={act(() => onSignIn(SAME_TAB ? 'redirect' : 'popup'))}>{busy ? 'Abrindo...' : 'Entrar com Google'}</button>
          <button disabled={busy} onClick={act(onDemo)}>Ver demonstração</button>
        </div>
        {!isConfigured() && <p className="notice">O login ainda não foi configurado nesta cópia do app. A demonstração funciona normalmente.</p>}
        <p className="small">Seus registros ficam criptografados no seu aparelho e no seu Google Drive. O responsável pelo app não tem acesso a eles. <a href="#/privacidade">Privacidade</a>, <a href="#/termos">termos</a> e <a href="https://github.com/yuricatundadev/contaprova">código aberto</a>.</p>
      </div>
      <div className="stack" aria-hidden="true">
        <div className="slip rosa" /><div className="slip amarela" />
        <div className="slip">
          <strong>Posto Orla</strong><span>Combustível, trabalho</span>
          <b>R$ 245,18</b>
          <dl><dt>Data</dt><dd>12/03/2026</dd><dt>Forma</dt><dd>Débito</dd><dt>Referência</dt><dd>Tanque cheio</dd></dl>
        </div>
      </div>
    </main>
  )
}

const Password = ({ label, value, onChange, error, hint, autoComplete }: { label: string; value: string; onChange(v: string): void; error?: string | false; hint?: string; autoComplete: string }) => {
  const [show, setShow] = useState(false)
  return (
    <Field label={label} error={error} hint={hint}>
      {(p) => <span className="with-button"><input {...p} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} /><button type="button" onClick={() => setShow(!show)}>{show ? 'Ocultar' : 'Mostrar'}</button></span>}
    </Field>
  )
}
const PROBLEM = { short: 'Use pelo menos 10 caracteres.', common: 'Essa senha é fácil de adivinhar. Junte algumas palavras que só você usaria.' }

export function NewPassword({ action, onSubmit }: { action: string; onSubmit(password: string): Promise<void> }) {
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const problem = passwordProblem(first)
  return (
    <form onSubmit={async (e) => {
      e.preventDefault()
      setTried(true)
      if (problem || first !== second) return
      setBusy(true)
      try { await onSubmit(first) } finally { setBusy(false) }
    }}>
      <Password label="Senha do cofre" value={first} onChange={setFirst} autoComplete="new-password" hint="Três ou quatro palavras juntas são fáceis de lembrar e difíceis de adivinhar." error={tried && problem ? PROBLEM[problem] : false} />
      <Password label="Repita a senha" value={second} onChange={setSecond} autoComplete="new-password" error={tried && first !== second && 'As senhas não são iguais.'} />
      <button className="primary" disabled={busy}>{busy ? 'Preparando...' : action}</button>
    </form>
  )
}

type Made = Awaited<ReturnType<typeof createVault>>
export function Setup({ onReady, onLeave }: { onReady(m: Made, choice: { drives: boolean; usage: boolean }): Promise<void>; onLeave(): void }) {
  const [made, setMade] = useState<Made | null>(null)
  const [accepted, setAccepted] = useState(false)
  const [usage, setUsage] = useState(false)
  const [drives, setDrives] = useState(true)
  const [typed, setTyped] = useState('')
  const [tried, setTried] = useState(false)
  if (made) {
    const last = made.recoveryCode.slice(-4)
    const ok = typed.trim().toUpperCase() === last
    return (
      <main className="gate">
        <h1>Guarde seu código de recuperação</h1>
        <p>Se você esquecer a senha, este código é a única forma de abrir o cofre. Ninguém consegue gerar outro, nem o responsável pelo app.</p>
        <output className="code">{made.recoveryCode}</output>
        <div className="actions">
          <button onClick={() => navigator.clipboard?.writeText(made.recoveryCode)}>Copiar</button>
          <button onClick={async () => (await import('../share/output')).download(new File([`Contaprova\nCódigo de recuperação: ${made.recoveryCode}\nGuarde em lugar seguro e não compartilhe.\n`], 'codigo-contaprova.txt', { type: 'text/plain' }))}>Baixar</button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); setTried(true); if (ok) void onReady(made, { drives, usage }) }}>
          <Field label="Digite os 4 últimos caracteres do código" error={tried && !ok && 'Não confere. Veja os 4 últimos caracteres acima.'}>{(p) => <input {...p} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" maxLength={4} />}</Field>
          <button className="primary">Já guardei, abrir o app</button>
        </form>
      </main>
    )
  }
  return (
    <main className="gate">
      <h1>Crie a senha do seu cofre</h1>
      <p>Ela é diferente da senha do Google e protege seus comprovantes, mesmo que alguém acesse sua conta.</p>
      <label className="check"><input type="checkbox" checked={drives} onChange={(e) => setDrives(e.target.checked)} /><span>Trabalho com carro. Mostrar ganhos, combustível e custos.</span></label>
      <label className="check"><input type="checkbox" checked={usage} onChange={(e) => setUsage(e.target.checked)} /><span>Permitir registrar a data do meu último uso, para o responsável saber quantas pessoas usam o app. Opcional.</span></label>
      <label className="check"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /><span>Li e aceito a <a href="#/privacidade" target="_blank">política de privacidade</a> e os <a href="#/termos" target="_blank">termos de uso</a>.</span></label>
      {accepted ? <NewPassword action="Criar cofre" onSubmit={async (p) => setMade(await createVault(p))} /> : <p className="notice">Aceite a política e os termos para criar o cofre.</p>}
      <button className="link" onClick={onLeave}>Sair desta conta</button>
    </main>
  )
}

export function Unlock({ problem, header, email, onOpen, onReset, onLeave }: { problem: unknown; header: VaultHeader; email: string; onOpen(v: Awaited<ReturnType<typeof unlock>>): Promise<void>; onReset(code: string, password: string): Promise<void>; onLeave(): void }) {
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [recover, setRecover] = useState<'no' | 'code' | 'new'>('no')
  const [error, setError] = useState<string | false>(false)
  const [busy, setBusy] = useState(false)
  const attempt = async (work: () => Promise<void>, wrong: string) => {
    setBusy(true)
    setError(false)
    try { await work() } catch (e) { setError((e as { code?: string }).code === 'wrong-secret' ? wrong : messageFor(e)) } finally { setBusy(false) }
  }
  return (
    <main className="gate">
      <p className="lock"><Icon name="lock" /></p>
      {recover === 'new' ? <>
        <h1>Crie uma nova senha</h1>
        <NewPassword action="Trocar senha e abrir" onSubmit={(p) => onReset(code, p)} />
      </> : recover === 'code' ? <>
        <h1>Abrir com o código</h1>
        <form onSubmit={(e) => { e.preventDefault(); void attempt(async () => { await unlock(header, { recoveryCode: code }); setRecover('new') }, 'Código incorreto. Confira as letras e os números.') }}>
          <Field label="Código de recuperação" error={error}>{(p) => <input {...p} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" />}</Field>
          <button className="primary" disabled={busy}>Continuar</button>
        </form>
        <button className="link" onClick={() => { setRecover('no'); setError(false) }}>Voltar para a senha</button>
      </> : <>
        <h1>Abra seu cofre</h1>
        <p>{email}</p>
        {!!problem && <p className="notice" role="alert">{messageFor(problem)}</p>}
        <form onSubmit={(e) => { e.preventDefault(); void attempt(async () => onOpen(await unlock(header, { password })), 'Senha incorreta. Confira e tente de novo.') }}>
          <Password label="Senha do cofre" value={password} onChange={setPassword} autoComplete="current-password" error={error} />
          <button className="primary" disabled={busy}>{busy ? 'Abrindo...' : 'Abrir'}</button>
        </form>
        <button className="link" onClick={() => { setRecover('code'); setError(false) }}>Esqueci a senha</button>
        <Confirm className="link" trigger="Usar outra conta" title="Sair desta conta?" text="O cofre sai deste aparelho. O que já foi enviado ao seu Google Drive continua lá, mas o que ainda não foi enviado será perdido." action="Sair e apagar daqui" onConfirm={onLeave} />
      </>}
    </main>
  )
}
