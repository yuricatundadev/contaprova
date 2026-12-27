import { useState } from 'react'
import { categoryName } from '../domain/categories'
import { goalProgress, simulate } from '../domain/goals'
import type { Area, Goal } from '../domain/model'
import { formatMoney, parseDecimal, parseMoney } from '../domain/money'
import { addDays, periodLabel, periodRange, previousRange, shiftPeriod, today, type PeriodKind, type Range } from '../domain/periods'
import { buildReport, filterEntries, type Filter, type Slice } from '../domain/reports'
import { daysUntilSuggestions, suggest, type Suggestion } from '../domain/suggestions'
import { reportToPdf, shareFiles } from '../share/output'
import { useApp, useRepo } from './context'
import { Choice, Confirm, Empty, EntryRow, Field, Icon, Money, Page } from './common'

const KINDS = [['semana', 'Semana'], ['quinzena', 'Quinzena'], ['mes', 'Mês'], ['trimestre', 'Trimestre'], ['ano', 'Ano'], ['livre', 'Datas']] as const
const percent = (n: number) => `${Math.round(n * 100)}%`
const Change = ({ value }: { value: number | null }) => <>{value === null ? 'novo' : Math.abs(value) < 0.005 ? 'igual' : `${value > 0 ? '+' : '−'}${percent(Math.abs(value))}`}</>

function Columns({ series }: { series: { from: string; label: string; earned: number; spent: number }[] }) {
  const [at, setAt] = useState(-1)
  const max = Math.max(1, ...series.flatMap((s) => [s.earned, s.spent]))
  const s = series[at]
  return (
    <figure className="columns">
      <figcaption>
        <span className="legend"><i data-c="earned" /> Ganhos</span><span className="legend"><i data-c="spent" /> Gastos</span>
        <output>{s ? `${s.label}: ganhou ${formatMoney(s.earned)}, gastou ${formatMoney(s.spent)}` : 'Toque em uma coluna para ver os valores.'}</output>
      </figcaption>
      <div className="plot" onPointerLeave={() => setAt(-1)}>
        {series.map((b, i) => (
          <button type="button" key={b.from} data-on={i === at || undefined} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)} aria-label={`${b.label}: ganhos ${formatMoney(b.earned)}, gastos ${formatMoney(b.spent)}`}>
            <span className="pair"><i data-c="earned" style={{ height: `${(b.earned / max) * 100}%` }} /><i data-c="spent" style={{ height: `${(b.spent / max) * 100}%` }} /></span>
            <small>{series.length > 9 && i % 2 ? '' : b.label}</small>
          </button>
        ))}
      </div>
    </figure>
  )
}
const Bars = ({ rows, nameOf, onPick }: { rows: Slice[]; nameOf(s: Slice): string; onPick(s: Slice): void }) => (
  <ul className="bars">{rows.map((r) => (
    <li key={r.key}><button type="button" onClick={() => onPick(r)}>
      <span>{nameOf(r)}</span><strong><Money cents={r.total} /></strong>
      <i style={{ width: `${Math.max(1, (r.total / rows[0]!.total) * 100)}%` }} />
    </button></li>
  ))}</ul>
)
type Sort = 'label' | 'total' | 'share' | 'change'
function Table({ rows, nameOf, caption }: { rows: Slice[]; nameOf(s: Slice): string; caption: string }) {
  const [sort, setSort] = useState<Sort>('total')
  const sorted = [...rows].sort((a, b) => (sort === 'label' ? nameOf(a).localeCompare(nameOf(b)) : (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity)))
  const head = (key: Sort, text: string) => <th scope="col" aria-sort={sort === key ? (key === 'label' ? 'ascending' : 'descending') : undefined}><button type="button" onClick={() => setSort(key)}>{text}</button></th>
  return (
    <div className="table-wrap"><table>
      <caption>{caption}</caption>
      <thead><tr>{head('label', 'Nome')}{head('total', 'Total')}{head('share', 'Parte')}<th scope="col" className="wide">Registros</th><th scope="col" className="wide">Antes</th>{head('change', 'Variação')}</tr></thead>
      <tbody>{sorted.map((r) => <tr key={r.key}><th scope="row">{nameOf(r)}</th><td><Money cents={r.total} /></td><td>{percent(r.share)}</td><td className="wide">{r.count}</td><td className="wide"><Money cents={r.previous} /></td><td><Change value={r.change} /></td></tr>)}</tbody>
    </table></div>
  )
}

export function Simulator({ monthlyCents }: { monthlyCents: number }) {
  const [amount, setAmount] = useState((monthlyCents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
  const [rate, setRate] = useState('0')
  const cents = parseMoney(amount) ?? 0
  const yearly = Math.min(100, Math.max(0, parseDecimal(rate) ?? 0))
  return (
    <div className="simulator">
      <div className="grid">
        <Field label="Guardar por mês">{(p) => <input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Field label="Rendimento ao ano, em %">{(p) => <input {...p} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />}</Field>
      </div>
      <dl>{[6, 12, 24].map((m) => <div key={m}><dt>Em {m} meses</dt><dd><Money cents={simulate(cents, m, yearly)} /></dd></div>)}</dl>
      <p className="small">Conta estimada com a taxa que você digitou, sem descontar impostos. Não é promessa de ganho nem indicação de investimento. Quitar dívida cara e formar uma reserva costumam vir antes.</p>
    </div>
  )
}
const DESTINATIONS = [['reserva', 'Reserva'], ['divida', 'Quitar dívida'], ['carro', 'Entrada do carro'], ['outro', 'Outro']] as const

function SuggestionCard({ s }: { s: Suggestion }) {
  const { repo, toast } = useApp()
  const [open, setOpen] = useState(false)
  const [destination, setDestination] = useState<(typeof DESTINATIONS)[number][0]>('reserva')
  const canGoal = s.category !== 'carro'
  const dismiss = (days: number) => repo.save({ id: s.key, type: 'dismissal', updatedAt: 0, until: days ? addDays(today(), days) : '' })
  const makeGoal = async () => {
    const goal: Goal = { id: `goal:${s.category}`, type: 'goal', updatedAt: 0, category: s.category, weeklyLimitCents: Math.max(0, Math.round((categoryTotal() - s.savingCents) / 4)), savingCents: s.savingCents, destination, createdOn: today() }
    await repo.save(goal, { id: s.key, type: 'dismissal', updatedAt: 0, until: addDays(today(), 28) })
    toast('Meta criada. Acompanhe aqui nos relatórios.')
  }
  const categoryTotal = () => filterEntries(repo.entries(), { from: addDays(today(), -27), to: today() }, { category: s.category }).reduce((n, e) => n + e.amountCents, 0)
  const used = repo.entries().filter((e) => s.entryIds.includes(e.id))
  return (
    <li className="suggestion">
      <h3>{s.title}</h3>
      <p>{s.detail}</p>
      <p className="saving">Economia possível: <strong>{formatMoney(s.savingCents)}</strong> em 4 semanas</p>
      <div className="actions">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fechar' : 'Ver como'}</button>
        <button type="button" className="link" onClick={() => dismiss(28)}>Adiar</button>
        <button type="button" className="link" onClick={() => dismiss(0)}>Não sugerir mais</button>
      </div>
      {open && <div className="suggestion-more">
        {canGoal && <><Choice legend="Para onde vai essa economia?" value={destination} options={DESTINATIONS} onChange={(v) => setDestination(v)} />
          <button type="button" className="primary" onClick={makeGoal}>Virar meta</button></>}
        <h4>Quanto isso vira com o tempo</h4>
        <Simulator monthlyCents={Math.round((s.savingCents * 365) / 12 / 28)} />
        <details><summary>Ver os {used.length} registros usados na conta</summary><ul className="list">{used.map((e) => <EntryRow key={e.id} entry={e} />)}</ul></details>
      </div>}
    </li>
  )
}

export function Reports() {
  const { toast } = useApp()
  const repo = useRepo()
  const now = today()
  const [kind, setKind] = useState<PeriodKind | 'livre'>('mes')
  const [date, setDate] = useState(now)
  const [custom, setCustom] = useState<Range>({ from: addDays(now, -29), to: now })
  const [filter, setFilter] = useState<Filter>({})
  const [table, setTable] = useState(false)
  const period = kind === 'livre' ? null : kind
  const range = period ? periodRange(period, date) : custom
  const valid = !!range.from && !!range.to && range.from <= range.to
  const entries = repo.entries()
  const safe = valid ? range : { from: now, to: now }
  const r = buildReport(entries, safe, previousRange(period, safe, now), filter)
  const vehicles = repo.vehicles()
  const wait = daysUntilSuggestions(entries, now)
  const tips = suggest(entries, repo.dismissals(), now)
  const catName = (s: Slice) => categoryName(s.key)
  const partyName = (s: Slice) => s.label
  const active = [filter.category && categoryName(filter.category), filter.party && (entries.find((e) => filterEntries([e], { from: e.date, to: e.date }, { party: filter.party! }).length)?.party ?? filter.party)].filter(Boolean)
  const rents = filterEntries(entries, safe, filter).filter((e) => e.category === 'aluguel-carro').length
  const title = periodLabel(period, safe)
  return (
    <Page title="Relatórios" action={<button type="button" disabled={!r.count} onClick={async () => {
      try { if ((await shareFiles([await reportToPdf(r, title)])) === 'downloaded') toast('Relatório em PDF baixado.') } catch { toast('Não consegui gerar o PDF. Tente de novo.') }
    }}><Icon name="share" /> PDF</button>}>
      <Choice legend="Período" value={kind} options={KINDS} onChange={(k) => { setKind(k); setDate(now) }} />
      <div className="period">
        {period ? <>
          <button type="button" className="round" aria-label="Período anterior" onClick={() => setDate(shiftPeriod(period, date, -1))}><Icon name="back" /></button>
          <h2 aria-live="polite">{title}</h2>
          <button type="button" className="round" aria-label="Próximo período" disabled={range.to >= now} onClick={() => setDate(shiftPeriod(period, date, 1))}><Icon name="next" /></button>
        </> : <div className="grid">
          <Field label="De">{(p) => <input {...p} type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />}</Field>
          <Field label="Até" error={!valid && 'A data final precisa ser depois da inicial.'}>{(p) => <input {...p} type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />}</Field>
        </div>}
      </div>
      <div className="filter-row">
        <select aria-label="Área" value={filter.area ?? ''} onChange={(e) => { const { area: _a, ...rest } = filter; setFilter(e.target.value ? { ...rest, area: e.target.value as Area } : rest) }}><option value="">Trabalho e pessoal</option><option value="trabalho">Só trabalho</option><option value="pessoal">Só pessoal</option></select>
        {vehicles.length > 1 && <select aria-label="Carro" value={filter.vehicleId ?? ''} onChange={(e) => { const { vehicleId: _v, ...rest } = filter; setFilter(e.target.value ? { ...rest, vehicleId: e.target.value } : rest) }}><option value="">Todos os carros</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>}
        {active.length > 0 && <button type="button" onClick={() => setFilter(filter.area ? { area: filter.area } : {})}><Icon name="close" /> {active.join(', ')}</button>}
      </div>

      {!r.count ? <Empty title="Nada registrado neste período"><p>Escolha outro período ou adicione um registro.</p><a className="button primary" href="#/novo">Adicionar</a></Empty> : <div className="dash">
        <section className="totals" aria-label="Totais">
          <dl>
            <div><dt>Ganhos</dt><dd><Money cents={r.earned} /></dd></div>
            <div><dt>Gastos</dt><dd><Money cents={r.spent} /></dd></div>
            <div><dt>{r.left < 0 ? 'Faltou' : 'Sobrou'}</dt><dd><Money cents={Math.abs(r.left)} /></dd></div>
          </dl>
          {r.previous && <p className="small">No período anterior{range.to > now && range.from <= now ? ', até o mesmo dia' : ''}: ganhos de {formatMoney(r.previous.earned)} e gastos de {formatMoney(r.previous.spent)}.</p>}
          {r.carShare !== null && r.carShare > 0 && <p>De cada R$ 100 ganhos, <strong>R$ {Math.round(r.carShare * 100)}</strong> foram para o carro.</p>}
          {rents === 5 && kind === 'mes' && <p className="small">Este mês teve cinco aluguéis semanais.</p>}
        </section>
        <section className="wide-panel"><h2>Ganhos e gastos no período</h2><Columns series={r.series} /></section>
        {r.byCategory.length > 0 && <>
          <section><h2>Para onde foi</h2><Bars rows={r.byCategory.slice(0, 8)} nameOf={catName} onPick={(s) => setFilter({ ...filter, category: s.key })} /></section>
          <section><h2>Quem mais recebeu</h2><Bars rows={r.byParty.slice(0, 8)} nameOf={partyName} onPick={(s) => setFilter({ ...filter, party: s.key })} /></section>
        </>}
        <section className="wide-panel">
          <button type="button" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'Ocultar tabelas' : 'Ver em tabelas'}</button>
          {table && <><Table rows={r.byCategory} nameOf={catName} caption="Por categoria" /><Table rows={r.byParty} nameOf={partyName} caption="Por pessoa ou empresa" /></>}
        </section>
        {active.length > 0 && <section className="wide-panel"><h2>Registros de {active.join(', ')}</h2><ul className="list">{filterEntries(entries, safe, filter).sort((a, b) => b.date.localeCompare(a.date)).map((e) => <EntryRow key={e.id} entry={e} />)}</ul></section>}
      </div>}

      <section className="economy">
        <h2>Onde economizar</h2>
        {wait > 0 ? <p>As sugestões aparecem depois de 4 semanas de registros. {entries.length ? `Faltam ${wait} ${wait === 1 ? 'dia' : 'dias'}.` : 'Comece guardando seus gastos do dia.'}</p>
          : tips.length ? <ul className="suggestions">{tips.map((s) => <SuggestionCard key={s.key} s={s} />)}</ul>
            : <p>Nada fora do seu normal nas últimas 4 semanas.</p>}
      </section>
      {repo.goals().length > 0 && <section>
        <h2>Suas metas nesta semana</h2>
        <ul className="goals">{repo.goals().map((g) => {
          const p = goalProgress(g, entries, now)
          return <li key={g.id}>
            <strong>{categoryName(g.category)}</strong>
            <span>{formatMoney(p.spent)} de {formatMoney(g.weeklyLimitCents)}{p.ratio > 1 ? ', acima da meta' : ''}</span>
            <progress max={1} value={Math.min(1, p.ratio)} aria-label={`Meta de ${categoryName(g.category)}`} />
            <small>Destino da economia: {DESTINATIONS.find(([d]) => d === g.destination)?.[1]}</small>
            <Confirm className="link" trigger="Encerrar meta" title="Encerrar esta meta?" text="Seus registros continuam guardados." action="Encerrar" onConfirm={() => repo.remove(g.id)} />
          </li>
        })}</ul>
      </section>}
    </Page>
  )
}
