import { useEffect, useState } from 'react'
import type { Draft } from '../data/repository'
import { pendingBills } from '../domain/bills'
import { formatMoney } from '../domain/money'
import { formatDate, MONTH_NAMES, periodRange, today } from '../domain/periods'
import { buildReport } from '../domain/reports'
import { search } from '../domain/search'
import { readShared } from '../share/inbox'
import { useApp, useRepo } from './context'
import { NeedsLine } from './Needs'
import { Empty, EntryRow, Icon, Money, Page } from './common'

export function SyncButton() {
  const { demo, status, sync, store, repo } = useApp()
  if (demo) return null
  const pending = repo.pending()
  const text = status.running ? 'Sincronizando...' : pending ? `Enviar ${pending} ${pending === 1 ? 'item' : 'itens'}` : store ? 'Tudo no Drive' : 'Sincronizar'
  return <button className="sync" onClick={sync} disabled={status.running}><Icon name="sync" />{text}</button>
}

export function Home({ received }: { received: string | null }) {
  const { repo: vaultRepo, demo } = useApp()
  const repo = useRepo()
  const [waiting, setWaiting] = useState(0)
  const version = repo.version()
  const [drafts, setDrafts] = useState<Draft[]>([])
  useEffect(() => {
    if (demo) return
    void vaultRepo.drafts().then(async (list) => {
      setDrafts(list)
      const taken = new Set(list.flatMap((d) => d.fields.shared as number[]))
      setWaiting((await readShared(vaultRepo.vault)).filter((i) => !taken.has(i.id)).length)
    }).catch(() => {})
  }, [vaultRepo, demo, version])
  const now = today()
  const entries = repo.entries()
  const r = buildReport(entries, periodRange('mes', now))
  const bills = pendingBills(repo.vehicles(), entries, now, repo.fixed())
  const recent = search(entries, { text: '', to: now }).slice(0, 6)
  const profile = repo.profile()
  const name = profile?.name
  const invite = !demo && profile && !profile.reviewAsked && entries.length >= 10
  return (
    <Page title={name ? `Olá, ${name.split(' ')[0]}` : 'Início'} action={<SyncButton />}>
      {received === 'falhou' && <p className="notice" role="alert">Não recebi o arquivo. Entre no app, crie seu cofre e compartilhe de novo.</p>}
      {drafts[0] && <p className="notice">Você tem {drafts.length === 1 ? 'um registro não terminado' : `${drafts.length} registros não terminados`}. <a href={`#/${repo.has(drafts[0].id) ? `editar/${drafts[0].id}` : 'novo'}?rascunho=${drafts[0].id}`}>Continuar</a></p>}
      {waiting > 0 && <p className="notice">Há {waiting === 1 ? 'um comprovante recebido' : `${waiting} comprovantes recebidos`} esperando conferência. <a href="#/novo?recebido=1">Conferir agora</a></p>}
      {invite && <p className="notice">Você já tem {entries.length} registros. O que está achando? <a href="#/avaliar">Avaliar o app</a> <button className="link" onClick={() => repo.save({ ...profile, reviewAsked: true })}>Agora não</button></p>}
      <a className="search-link" href="#/buscar"><Icon name="search" /> Buscar comprovante, pessoa ou valor</a>
      <section className="sheets" aria-label={`Resumo de ${MONTH_NAMES[Number(now.slice(5, 7)) - 1]}`}>
        <div className="slip">
          <span>{r.left < 0 ? 'Faltou' : 'Sobrou'} em {MONTH_NAMES[Number(now.slice(5, 7)) - 1]}</span>
          <b><Money cents={Math.abs(r.left)} /></b>
          <dl><dt>Ganhos</dt><dd><Money cents={r.earned} /></dd><dt>Gastos</dt><dd><Money cents={r.spent} /></dd></dl>
        </div>
      </section>
      <NeedsLine />
      {bills.length > 0 && <section>
        <h2>A pagar</h2>
        <ul className="list">
          {bills.slice(0, 5).map((b) => (
            <li key={b.id} className="bill">
              <span className="row-main"><strong>{b.label}</strong><small data-late={b.due < now || undefined}>{b.due < now ? `Venceu em ${formatDate(b.due)}` : b.due === now ? 'Vence hoje' : `Vence em ${formatDate(b.due)}`}</small></span>
              <Money cents={b.amountCents} />
              <a className="button" href={`#/novo?conta=${encodeURIComponent(b.id)}`}>Registrar pagamento</a>
            </li>
          ))}
        </ul>
        {bills.length > 5 && <p className="small">Mais {bills.length - 5}, somando {formatMoney(bills.slice(5).reduce((n, b) => n + b.amountCents, 0))}.</p>}
      </section>}
      <section>
        <h2>Últimos registros</h2>
        {recent.length ? <><ul className="list">{recent.map((e) => <EntryRow key={e.id} entry={e} />)}</ul><p><a href="#/buscar">Ver todos</a></p></>
          : <Empty title="Guarde seu primeiro comprovante"><p>Tire uma foto da nota ou escolha o PDF do Pix. O app lê os dados e você confere.</p><a className="button primary" href="#/novo">Adicionar comprovante</a></Empty>}
      </section>
    </Page>
  )
}
