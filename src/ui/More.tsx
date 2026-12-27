import { useEffect, useRef, useState } from 'react'
import type { Stats } from '../community/community'
import type { AppDataStore } from '../drive/appDataStore'
import { exportBackup, exportOpen, importBackup } from '../data/backup'
import type { Profile } from '../domain/model'
import { formatDate, inRange, today } from '../domain/periods'
import { download } from '../share/output'
import { changePassword } from '../vault/vault'
import { googleSession, loadCommunity, useApp, useRepo } from './context'
import { Choice, Confirm, Empty, Field, go, Page } from './common'
import { NewPassword } from './Gate'
import { messageFor } from './messages'
import { SyncButton } from './Home'

const EMPTY: Profile = { id: 'profile', type: 'profile', updatedAt: 0, name: '', phone: '', city: '', drives: true, lockMinutes: 5, reviewAsked: false }

export function More() {
  const { demo, account, store, connect, eraseDrive, lock, leave, toast, status } = useApp()
  const repo = useRepo()
  const profile = repo.profile() ?? EMPTY
  const [p, setP] = useState(profile)
  const [current, setCurrent] = useState('')
  const [from, setFrom] = useState(`${today().slice(0, 4)}-01-01`)
  const [to, setTo] = useState(today())
  const [backupPass, setBackupPass] = useState('')
  const [admin, setAdmin] = useState(false)
  const [problem, setProblem] = useState('')
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!demo) void loadCommunity().then((c) => c.isAdmin(account.uid)).then(setAdmin).catch(() => {}) }, [demo, account.uid])
  const attempt = async (work: () => Promise<void>) => {
    setProblem('')
    try { await work() } catch (e) { setProblem(messageFor(e)) }
  }
  /** Alguns comprovantes podem estar só no Drive: conecta antes, para o arquivo sair completo. */
  const complete = async <T extends { missing: number }>(make: (from?: AppDataStore) => Promise<T>) => {
    const from = store ?? (repo.missingFiles() && !demo ? await connect().catch(() => undefined) : undefined)
    const out = await make(from)
    if (out.missing) setProblem(`Arquivo incompleto: ${out.missing === 1 ? 'falta 1 comprovante que está' : `faltam ${out.missing} comprovantes que estão`} só no Google Drive. Sincronize e baixe de novo.`)
    return out
  }
  const erase = () => attempt(async () => {
    const session = await googleSession()
    await eraseDrive()
    await (await loadCommunity()).erase(account.uid)
    await session.deleteAccount()
    await leave()
  })
  return (
    <Page title="Mais" action={<SyncButton />}>
      {problem && <p className="notice" role="alert">{problem}</p>}
      <div className="settings">
        <section><h2>Seus dados</h2>
          <form onSubmit={async (e) => { e.preventDefault(); await repo.save({ ...(repo.profile() ?? EMPTY), name: p.name.trim(), phone: p.phone.trim(), city: p.city.trim(), drives: p.drives, lockMinutes: p.lockMinutes }); toast('Dados salvos.') }}>
            <Field label="Nome (opcional)">{(f) => <input {...f} autoComplete="name" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />}</Field>
            <Field label="Telefone (opcional)">{(f) => <input {...f} type="tel" autoComplete="tel" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} />}</Field>
            <Field label="Cidade (opcional)">{(f) => <input {...f} autoComplete="address-level2" value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })} />}</Field>
            <label className="check"><input type="checkbox" checked={p.drives} onChange={(e) => setP({ ...p, drives: e.target.checked })} /><span>Trabalho com carro</span></label>
            <Field label="Fechar o cofre sem uso após">{(f) => <select {...f} value={p.lockMinutes} onChange={(e) => setP({ ...p, lockMinutes: Number(e.target.value) })}>{[1, 5, 15, 30].map((m) => <option key={m} value={m}>{m} {m === 1 ? 'minuto' : 'minutos'}</option>)}</select>}</Field>
            <button className="primary">Salvar dados</button>
          </form>
        </section>
        <section><h2>Exportar</h2>
          <p>Planilha e comprovantes do período, para entregar a alguém. Este arquivo sai <strong>sem criptografia</strong>.</p>
          <div className="grid"><Field label="De">{(f) => <input {...f} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field><Field label="Até">{(f) => <input {...f} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}</Field></div>
          <button onClick={() => attempt(async () => {
            const list = repo.entries().filter((e) => inRange(e.date, { from, to })).sort((a, b) => a.date.localeCompare(b.date))
            if (!list.length) return toast('Não há registros nesse período.')
            const out = await complete((from) => exportOpen(repo, list, from))
            download(new File([out.file], `contaprova-${from}-a-${to}.zip`))
            if (!out.missing) toast('Arquivo baixado.')
          })}>Exportar período</button>
        </section>
        {demo ? <section><h2>Avaliar</h2><p>Entre com sua conta para guardar seus dados e avaliar o app.</p></section> : <>
          <section><h2>Backup</h2>
            <p>Cópia completa e criptografada. Para restaurar, use a senha do cofre do dia em que ela foi feita. Volta o que foi excluído ou está faltando; o que você editou depois não muda.</p>
            <button onClick={() => attempt(async () => { const out = await complete((from) => exportBackup(repo, from)); download(new File([out.file], `contaprova-backup-${today()}.zip`)); if (!out.missing) toast('Backup baixado.') })}>Baixar backup</button>
            <form onSubmit={(e) => {
              e.preventDefault()
              const chosen = file.current?.files?.[0]
              if (!chosen) return setProblem('Escolha o arquivo de backup.')
              void attempt(async () => { const n = await importBackup(repo, chosen, backupPass); setBackupPass(''); toast(n ? `${n} ${n === 1 ? 'registro restaurado' : 'registros restaurados'}.` : 'Nada faltava: todos os registros do backup já estão aqui.') })
            }}>
              <Field label="Arquivo de backup">{(f) => <input {...f} ref={file} type="file" accept=".zip,application/zip" />}</Field>
              <Field label="Senha do backup">{(f) => <input {...f} type="password" autoComplete="off" value={backupPass} onChange={(e) => setBackupPass(e.target.value)} />}</Field>
              <button>Restaurar backup</button>
            </form>
          </section>
          <section><h2>Segurança</h2>
            <button onClick={lock}>Fechar o cofre agora</button>
            <details><summary>Trocar a senha do cofre</summary>
              <Field label="Senha atual">{(f) => <input {...f} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>
              <NewPassword action="Trocar senha" onSubmit={(next) => attempt(async () => {
                await repo.local.setHeader(await changePassword((await repo.local.getHeader())!, { password: current }, next))
                await repo.refresh()
                setCurrent('')
                toast(store ? 'Senha trocada.' : 'Senha trocada. Sincronize para valer nos outros aparelhos.')
              })} />
            </details>
          </section>
          <section><h2>Avaliar e sugerir</h2><p>Conte o que está bom e o que falta.</p><a className="button" href="#/avaliar">Avaliar o app</a>{admin && <p><a href="#/painel">Abrir painel do responsável</a></p>}</section>
          <section><h2>Privacidade</h2>
            <label className="check"><input type="checkbox" checked={!!profile.usage} onChange={(e) => attempt(async () => {
              const usage = e.target.checked
              await repo.save({ ...profile, usage })
              const c = await loadCommunity()
              await (usage ? c.registerUse(account.uid, true, today()) : c.forgetUse(account.uid))
            })} /><span>Registrar a data do meu último uso</span></label>
            <p><a href="#/privacidade">Política de privacidade</a> e <a href="#/termos">termos de uso</a></p>
          </section>
          <section><h2>Conta</h2><p>{account.email}</p>
            {status.last && <p className="small">Última sincronização: {new Date(status.last).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>}
            <Confirm className="" trigger="Sair da conta" title="Sair da conta neste aparelho?" text={repo.pending() ? `Há ${repo.pending()} item(ns) que ainda não foram para o Drive e serão perdidos. Sincronize antes de sair.` : 'Seus dados saem deste aparelho e continuam no seu Google Drive.'} action={repo.pending() ? 'Sair e perder os itens' : 'Sair'} onConfirm={leave} />
            <Confirm trigger="Excluir conta e dados" title="Excluir tudo para sempre?" text="Apaga registros e comprovantes deste aparelho e do Google Drive, sua avaliação e sua conta. Baixe um backup antes, se quiser guardar algo." action="Excluir tudo" onConfirm={erase} />
          </section>
        </>}
      </div>
    </Page>
  )
}

export function ReviewPage() {
  const { account, demo, toast, repo } = useApp()
  const [rating, setRating] = useState<'1' | '2' | '3' | '4' | '5'>('5')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (demo) return
    void loadCommunity().then((c) => c.getReview(account.uid)).then((r) => { if (r) { setRating(String(r.rating) as '5'); setText(r.text) } }).catch(() => {})
  }, [account.uid, demo])
  if (demo) return <Page title="Avaliar" back="#/mais"><Empty title="Entre com sua conta para avaliar" /></Page>
  return (
    <Page title="Avaliar o Contaprova" back="#/mais">
      <form className="narrow" onSubmit={async (e) => {
        e.preventDefault()
        setError('')
        try {
          await (await loadCommunity()).sendReview(account.uid, Number(rating), text)
          const p = repo.profile()
          if (p) await repo.save({ ...p, reviewAsked: true })
          toast('Avaliação enviada. Obrigado!')
          go('/mais')
        } catch { setError('Não consegui enviar. Confira a internet e, se continuar, saia e entre de novo na conta.') }
      }}>
        <Choice legend="Sua nota" value={rating} options={[['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']]} onChange={(v) => setRating(v)} />
        <Field label="Sugestão (opcional)" hint={`Não inclua dados pessoais ou financeiros. ${text.length} de 1.000 caracteres.`} error={error}>{(p) => <textarea {...p} rows={5} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <button className="primary">Enviar avaliação</button>
      </form>
    </Page>
  )
}

export function Admin() {
  const { demo } = useApp()
  const [s, setS] = useState<Stats | 'error' | null>(demo ? 'error' : null)
  useEffect(() => { if (!demo) void loadCommunity().then((c) => c.stats(today())).then(setS).catch(() => setS('error')) }, [demo])
  return (
    <Page title="Painel do responsável" back="#/mais">
      {s === null ? <p>Carregando...</p> : s === 'error' ? <Empty title="Painel indisponível"><p>Só a conta de administrador abre este painel, e ele precisa de internet.</p></Empty> : <>
        <section className="totals"><dl>
          <div><dt>Contas criadas</dt><dd>{s.accounts}</dd></div><div><dt>Ativas em 7 dias</dt><dd>{s.active7}</dd></div><div><dt>Ativas em 30 dias</dt><dd>{s.active30}</dd></div>
          <div><dt>Nota média</dt><dd>{s.average === null ? 'Sem notas' : s.average.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</dd></div>
        </dl><p className="small">As contas ativas incluem só quem permitiu registrar o uso. O número real pode ser maior.</p></section>
        <section><h2>Avaliações</h2>{s.reviews.length ? <ul className="reviews">{s.reviews.map((r, i) => <li key={i}><strong>Nota {r.rating}</strong> <small>{formatDate(r.date)}</small><p>{r.text || 'Sem comentário.'}</p></li>)}</ul> : <p>Nenhuma avaliação ainda.</p>}</section>
      </>}
    </Page>
  )
}
