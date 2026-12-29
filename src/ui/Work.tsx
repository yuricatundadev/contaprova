import { useState } from 'react'
import { pendingBills } from '../domain/bills'
import { CATEGORIES, categoryName, isCarCost } from '../domain/categories'
import type { Entry } from '../domain/model'
import { formatMoney, parseDecimal, parseMoney } from '../domain/money'
import { formatDate, periodRange, today } from '../domain/periods'
import { buildReport, filterEntries } from '../domain/reports'
import { fuelStats, workStats } from '../domain/vehicle'
import { useApp, useRepo } from './context'
import { CategorySelect, Empty, EntryRow, Field, Money, Page } from './common'

function QuickEarning({ vehicleId }: { vehicleId?: string }) {
  const { repo, toast } = useApp()
  const [app, setApp] = useState('uber')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [hours, setHours] = useState('')
  const [km, setKm] = useState('')
  const [tried, setTried] = useState(false)
  const cents = parseMoney(amount)
  const n = (s: string) => parseDecimal(s) ?? 0
  return (
    <form className="quick" onSubmit={async (ev) => {
      ev.preventDefault()
      setTried(true)
      if (!cents || !date) return
      const entry: Entry = {
        id: crypto.randomUUID(), type: 'entry', updatedAt: 0, kind: 'ganho', amountCents: cents, date, party: categoryName(app), category: app, area: 'trabalho', method: 'transferencia',
        reference: '', note: '', attachments: [], ...(vehicleId && { vehicleId }),
        ...((n(hours) || n(km)) && { work: { ...(n(hours) && { minutes: Math.round(n(hours) * 60) }), ...(n(km) && { km: n(km) }) } }),
      }
      await repo.save(entry)
      setAmount(''); setHours(''); setKm(''); setTried(false)
      toast(`${formatMoney(cents)} de ${categoryName(app)} registrados.`)
    }}>
      <Field label="Aplicativo">{({ id }) => <CategorySelect id={id} kind="ganho" value={app} onChange={setApp} />}</Field>
      <Field label="Valor recebido" error={tried && !cents && 'Informe um valor, como 180,00.'}>{(p) => <input {...p} inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
      <Field label="Data">{(p) => <input {...p} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
      <Field label="Horas (opcional)">{(p) => <input {...p} inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} />}</Field>
      <Field label="Km (opcional)">{(p) => <input {...p} inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} />}</Field>
      <button className="primary">Registrar ganho</button>
    </form>
  )
}

export function Work() {
  const repo = useRepo()
  const now = today()
  const entries = repo.entries()
  const vehicles = repo.vehicles()
  const active = vehicles.filter((v) => v.active)
  const month = periodRange('mes', now)
  const work = filterEntries(entries, month, { area: 'trabalho' })
  const r = buildReport(entries, month, undefined, { area: 'trabalho' })
  const rate = workStats(work)
  const apps = CATEGORIES.filter((c) => c.kind === 'ganho').map((c) => ({ ...c, total: work.reduce((n, e) => (e.kind === 'ganho' && e.category === c.id ? n + e.amountCents : n), 0) })).filter((c) => c.total)
  return (
    <Page title="Trabalho">
      <section><h2>Ganho do dia</h2><QuickEarning {...(active[0] && { vehicleId: active[0].id })} /></section>
      <section className="totals">
        <h2>Resultado do mês</h2>
        <dl>
          <div><dt>Ganhos</dt><dd><Money cents={r.earned} /></dd></div>
          <div><dt>Custos</dt><dd><Money cents={r.spent} /></dd></div>
          <div><dt>{r.left < 0 ? 'Faltou' : 'Sobrou'}</dt><dd><Money cents={Math.abs(r.left)} /></dd></div>
          {rate.perHourCents !== null && <div><dt>Por hora</dt><dd><Money cents={rate.perHourCents} /></dd></div>}
          {rate.perKmCents !== null && <div><dt>Por km rodado</dt><dd><Money cents={rate.perKmCents} /></dd></div>}
        </dl>
        {apps.length > 0 && <p className="small">{apps.map((a) => `${a.name}: ${formatMoney(a.total)}`).join('. ')}.</p>}
      </section>
      <p><a href="#/quanto">Quanto preciso ganhar e qual corrida vale a pena</a></p>
      <section>
        <h2>{active.length > 1 ? 'Seus carros' : 'Seu carro'}</h2>
        {!vehicles.length && <Empty title="Cadastre o carro que você usa"><p>Alugado ou próprio. O app lembra do aluguel ou da parcela e calcula o consumo.</p></Empty>}
        <ul className="cars">{vehicles.map((v) => {
          const fuel = fuelStats(entries, v.id).at(-1)
          const next = pendingBills([v], entries, now)[0]
          const costs = work.filter((e) => e.vehicleId === v.id && e.kind === 'gasto' && isCarCost(e.category)).reduce((n, e) => n + e.amountCents, 0)
          return <li key={v.id} className="car">
            <h3>{v.name}{v.active ? '' : ' (encerrado)'}</h3>
            <p>{v.ownership === 'alugado' ? `Alugado${v.landlord ? ` de ${v.landlord}` : ''}, ${formatMoney(v.weeklyCents)} por semana` : v.financed ? `Próprio, parcelas de ${formatMoney(v.installmentCents)}` : 'Próprio, quitado'}</p>
            <dl>
              <div><dt>Custos no mês</dt><dd><Money cents={costs} /></dd></div>
              {fuel && <><div><dt>Consumo</dt><dd>{fuel.kmPerLiter.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km/l</dd></div><div><dt>Combustível por km</dt><dd><Money cents={fuel.costPerKmCents} /></dd></div></>}
              {next && <div><dt>{next.label}</dt><dd>{formatDate(next.due)}</dd></div>}
            </dl>
            <div className="actions"><a className="button" href={`#/carro/${v.id}`}>Editar carro</a><a className="button" href="#/novo?categoria=combustivel">Abastecer</a><a className="button" href="#/novo?categoria=manutencao">Outro custo</a></div>
          </li>
        })}</ul>
        <a className="button" href="#/carro/novo">{vehicles.length ? 'Cadastrar outro carro' : 'Cadastrar carro'}</a>
      </section>
      {work.length > 0 && <section><h2>Movimentos do mês</h2><ul className="list">{work.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12).map((e) => <EntryRow key={e.id} entry={e} />)}</ul></section>}
    </Page>
  )
}
