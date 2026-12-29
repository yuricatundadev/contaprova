import { useState } from 'react'
import { CATEGORIES } from '../domain/categories'
import type { FixedCost, Plan } from '../domain/model'
import { formatDecimal, formatMoney, parseDecimal, parseMoney } from '../domain/money'
import { checkRide, computeNeeds, forecast, type Needs, type Part } from '../domain/needs'
import { today } from '../domain/periods'
import type { Repository } from '../data/repository'
import { useApp, useRepo } from './context'
import { Confirm, Empty, Field, go, Money, Page } from './common'

const money = (cents: number) => formatMoney(Math.round(cents))
const text = (cents?: number) => (cents ? (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '')

/** Null enquanto a pessoa não informou a rotina. */
export function needsOf(repo: Pick<Repository, 'plan' | 'fixed' | 'vehicles' | 'entries' | 'profile'>): Needs | null {
  const plan = repo.plan()
  return plan ? computeNeeds({ plan, fixed: repo.fixed(), vehicles: repo.vehicles(), entries: repo.entries(), today: today(), drives: repo.profile()?.drives ?? true }) : null
}

const VERDICTS = { vale: 'Vale a pena', 'so-carro': 'Paga o carro, mas não todas as suas contas', prejuizo: 'Não paga nem o carro' }
function RideCheck({ perKm, carPerKm, emptyPercent }: { perKm: number; carPerKm: number; emptyPercent: number }) {
  const [value, setValue] = useState('')
  const [km, setKm] = useState('')
  const [pickup, setPickup] = useState('')
  const cents = parseMoney(value)
  const distance = parseDecimal(km)
  const r = cents && distance ? checkRide(cents, distance, parseDecimal(pickup) ?? 0, { perKm, carPerKm, emptyPercent }) : null
  return (
    <section>
      <h2>Vale a pena?</h2>
      <form className="quick" onSubmit={(ev) => ev.preventDefault()}>
        <Field label="Valor da corrida">{(p) => <input {...p} inputMode="decimal" placeholder="0,00" value={value} onChange={(e) => setValue(e.target.value)} />}</Field>
        <Field label="Km com passageiro">{(p) => <input {...p} inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} />}</Field>
        <Field label="Km até o passageiro">{(p) => <input {...p} inputMode="decimal" value={pickup} onChange={(e) => setPickup(e.target.value)} />}</Field>
        <output className="verdict" data-v={r?.verdict}>
          {r ? <><strong>{VERDICTS[r.verdict]}</strong><span>Mínimo para esta corrida: {money(r.minimumCents)}. Ela paga {money(r.perKmCents)} por km rodado.</span></> : <span>Preencha o valor e os km. A resposta aparece aqui.</span>}
        </output>
      </form>
      <p className="small">Use o valor que você recebe, já sem a parte do aplicativo. A conta é por km: no trânsito parado, olhe também o seu mínimo por hora.</p>
    </section>
  )
}

const PART_NAMES: Record<Part['id'], string> = { fixas: 'Contas fixas', variaveis: 'Gastos variáveis', carro: 'Carro', combustivel: 'Combustível' }
const partNote = (p: Part, weeks: number) => p.id === 'variaveis' ? (p.real ? `Média das suas últimas ${weeks} semanas` : 'Sua estimativa')
  : p.id === 'combustivel' ? (p.real ? 'Pelo consumo medido do carro' : 'Pelo preço e consumo que você informou') : p.id === 'carro' ? 'Aluguel ou parcela, e outros custos do carro' : ''

export function NeedsPage() {
  const repo = useRepo()
  const plan = repo.plan()
  const fixed = repo.fixed().sort((a, b) => a.dueDay - b.dueDay)
  const drives = repo.profile()?.drives ?? true
  const n = needsOf(repo)
  const bills = (
    <section>
      <h2>Contas fixas</h2>
      {fixed.length > 0 && <ul className="list">{fixed.map((f) => (
        <li key={f.id} className="fixed"><a href={`#/conta-fixa/${f.id}`}><span className="row-main"><strong>{f.name}</strong><small>Todo dia {f.dueDay}</small></span><Money cents={f.amountCents} /></a></li>
      ))}</ul>}
      <p className="small">Elas aparecem em “A pagar” perto do vencimento. {drives && 'O aluguel ou a parcela do carro já entra pelo cadastro do carro.'}</p>
      <a className="button" href="#/conta-fixa/nova">Adicionar conta fixa</a>
    </section>
  )
  if (!plan || !n) return (
    <Page title="Quanto preciso ganhar" back="#/">
      <Empty title="Descubra o seu mínimo">
        <p>Conte quantos dias e horas você trabalha. Com as suas contas, o app calcula quanto precisa ganhar por dia e por hora{drives ? ', e o menor valor por km que vale aceitar' : ''}.</p>
        <a className="button primary" href="#/rotina">Informar minha rotina</a>
      </Empty>
      {bills}
    </Page>
  )
  const paid = n.perPaidKm
  return (
    <Page title="Quanto preciso ganhar" back="#/" action={<a className="button" href="#/rotina">Rotina</a>}>
      <section className="needs">
        <div className="slip">
          <span>{paid !== null ? 'Não aceite menos que' : 'Você precisa ganhar'}</span>
          <b><Money cents={Math.round(paid ?? n.perDay)} /></b>
          <span>{paid !== null ? 'por km com passageiro' : 'por dia de trabalho'}</span>
          <dl>
            {paid !== null && <div><dt>Por dia de trabalho</dt><dd>{money(n.perDay)}</dd></div>}
            <div><dt>Por hora</dt><dd>{money(n.perHour)}</dd></div>
            {n.perKm !== null && <div><dt>Por km rodado</dt><dd>{money(n.perKm)}</dd></div>}
            {n.rides !== null && <div><dt>Corridas por dia</dt><dd>cerca de {n.rides}</dd></div>}
          </dl>
        </div>
        {n.carPerKm !== null && <p>O carro sozinho custa {money(n.carPerKm)} por km rodado. Abaixo disso, você paga para trabalhar.</p>}
        {drives && !plan.kmPerDay && <p className="notice">Informe quantos km você roda por dia para ver o mínimo por km. <a href="#/rotina">Completar rotina</a></p>}
        {!n.monthCents && <p className="notice">Ainda não há custos na conta. Adicione suas contas fixas abaixo.</p>}
      </section>
      {n.perKm !== null && <RideCheck perKm={n.perKm} carPerKm={n.carPerKm!} emptyPercent={plan.emptyPercent} />}
      <section className="totals">
        <h2>Quanto sua vida custa</h2>
        <dl>{forecast(n.monthCents).map((f) => <div key={f.id}><dt>{f.label}</dt><dd>{money(f.cents)}</dd></div>)}</dl>
        <p className="small">Previsão se os custos continuarem como estão hoje. “Por dia” conta todos os dias, até os de folga.</p>
      </section>
      <section className="totals">
        <h2>De onde vem a conta do mês</h2>
        <ul className="parts">
          {n.parts.map((p) => <li key={p.id}><span>{PART_NAMES[p.id]}<small>{partNote(p, n.weeks)}</small></span><span className="money">{money(p.cents)}</span></li>)}
          {plan.leftoverCents > 0 && <li><span>Quanto você quer que sobre</span><span className="money">{money(plan.leftoverCents)}</span></li>}
          <li><strong>Precisa ganhar no mês</strong><strong className="money">{money(n.monthCents + plan.leftoverCents)}</strong></li>
        </ul>
        {!n.weeks && <p className="small">Depois de quatro semanas seguidas de registros, a sua média real substitui a estimativa.</p>}
      </section>
      {bills}
    </Page>
  )
}

export function RoutineForm() {
  const { repo, toast } = useApp()
  const old = repo.plan()
  const drives = repo.profile()?.drives ?? true
  const dec = (n?: number) => (n ? formatDecimal(n) : '')
  const [f, setF] = useState({
    days: dec(old?.daysPerWeek), hours: dec(old?.hoursPerDay), variable: text(old?.variableCents), leftover: text(old?.leftoverCents), km: dec(old?.kmPerDay),
    empty: old ? formatDecimal(old.emptyPercent) : '30', ride: text(old?.rideCents), price: text(old?.fuelPriceCents), mileage: dec(old?.kmPerLiter),
  })
  const [tried, setTried] = useState(false)
  const n = (s: string) => (s.trim() ? parseDecimal(s) : 0)
  const cents = (s: string) => (s.trim() ? parseMoney(s) : 0)
  const [days, hours, empty] = [n(f.days) ?? 0, n(f.hours) ?? 0, n(f.empty)]
  const bad = (v: number | null) => v === null && 'Use só números, como 25,90.'
  const errors: Partial<Record<keyof typeof f, string | false>> = {
    days: !(days >= 1 && days <= 7) && 'Use de 1 a 7 dias.', hours: !(hours > 0 && hours <= 24) && 'Use até 24 horas.',
    variable: bad(cents(f.variable)), leftover: bad(cents(f.leftover)),
    ...(drives && {
      km: bad(n(f.km)), ride: bad(cents(f.ride)), price: bad(cents(f.price)), mileage: bad(n(f.mileage)),
      empty: (empty === null || empty > 90) && 'Use de 0 a 90.',
    }),
  }
  const input = (key: keyof typeof f, label: string, hint?: string) => (
    <Field label={label} {...(hint && { hint })} error={tried && errors[key]!}>{(p) => <input {...p} inputMode="decimal" value={f[key]} onChange={(e) => setF((x) => ({ ...x, [key]: e.target.value }))} />}</Field>
  )
  return (
    <Page title="Minha rotina" back="#/quanto">
      <form className="narrow" onSubmit={async (ev) => {
        ev.preventDefault()
        setTried(true)
        if (Object.values(errors).some(Boolean)) return
        const plan: Plan = {
          id: 'plan', type: 'plan', updatedAt: 0, daysPerWeek: days, hoursPerDay: hours, variableCents: cents(f.variable)!, leftoverCents: cents(f.leftover)!,
          ...(drives
            ? { kmPerDay: n(f.km)!, emptyPercent: empty!, rideCents: cents(f.ride)!, fuelPriceCents: cents(f.price)!, kmPerLiter: n(f.mileage)! }
            : { kmPerDay: old?.kmPerDay ?? 0, emptyPercent: old?.emptyPercent ?? 30, rideCents: old?.rideCents ?? 0, fuelPriceCents: old?.fuelPriceCents ?? 0, kmPerLiter: old?.kmPerLiter ?? 0 }),
        }
        await repo.save(plan)
        toast('Rotina salva.')
        go('/quanto')
      }}>
        <div className="grid">{input('days', 'Dias de trabalho por semana')}{input('hours', 'Horas por dia')}</div>
        {input('variable', 'Gastos variáveis por mês', `Uma estimativa: mercado, lanche, farmácia, lazer.${drives ? ' Sem o combustível.' : ''} Depois o app usa sua média real.`)}
        {input('leftover', 'Quanto quer que sobre por mês (opcional)')}
        {drives && <>
          <h2>Ao volante</h2>
          <div className="grid">{input('km', 'Km rodados por dia', 'Conte tudo, com e sem passageiro.')}{input('empty', 'Quanto disso é sem passageiro (%)', 'Se não souber, comece com 30 e ajuste depois.')}</div>
          <div className="grid">{input('ride', 'Valor médio de uma corrida')}</div>
          <div className="grid">{input('price', 'Preço do litro')}{input('mileage', 'Km por litro do carro')}</div>
          <p className="small">Ao registrar dois tanques cheios com a quilometragem do painel, o app passa a usar o consumo real.</p>
        </>}
        <div className="actions"><a className="button" href="#/quanto">Cancelar</a><button className="primary">Salvar rotina</button></div>
      </form>
    </Page>
  )
}

/** Aluguel e parcela do carro vêm do cadastro do carro: aqui, somariam duas vezes. */
const OPTIONS = CATEGORIES.filter((c) => c.kind === 'gasto' && c.id !== 'aluguel-carro' && c.id !== 'financiamento')
export function FixedCostForm({ id }: { id: string }) {
  const { repo, toast } = useApp()
  const old = repo.fixed().find((f) => f.id === id)
  const [f, setF] = useState({ name: old?.name ?? '', amount: text(old?.amountCents), day: String(old?.dueDay ?? 10), category: old?.category ?? 'moradia' })
  const [tried, setTried] = useState(false)
  const set = (over: Partial<typeof f>) => setF((x) => ({ ...x, ...over }))
  const cents = parseMoney(f.amount)
  const day = Number(f.day)
  const errors = { name: !f.name.trim() && 'Dê um nome, como "Internet".', amount: !cents && 'Informe um valor, como 120,00.', day: !(Number.isInteger(day) && day >= 1 && day <= 31) && 'Use um dia de 1 a 31.' }
  return (
    <Page title={old ? 'Editar conta fixa' : 'Nova conta fixa'} back="#/quanto">
      <form className="narrow" onSubmit={async (ev) => {
        ev.preventDefault()
        setTried(true)
        if (Object.values(errors).some(Boolean)) return
        const cost: FixedCost = { id: old?.id ?? crypto.randomUUID(), type: 'fixed', updatedAt: 0, name: f.name.trim(), amountCents: cents!, dueDay: day, category: f.category, trackFrom: old?.trackFrom ?? today() }
        await repo.save(cost)
        toast('Conta fixa salva.')
        go('/quanto')
      }}>
        <Field label="Nome" error={tried && errors.name}>{(p) => <input {...p} placeholder="Internet" value={f.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
        <div className="grid">
          <Field label="Valor por mês" error={tried && errors.amount}>{(p) => <input {...p} inputMode="decimal" placeholder="0,00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />}</Field>
          <Field label="Dia do vencimento" error={tried && errors.day}>{(p) => <input {...p} inputMode="numeric" value={f.day} onChange={(e) => set({ day: e.target.value })} />}</Field>
        </div>
        <Field label="Categoria">{(p) => <select {...p} value={f.category} onChange={(e) => set({ category: e.target.value })}>{OPTIONS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</Field>
        <div className="actions"><a className="button" href="#/quanto">Cancelar</a><button className="primary">Salvar conta</button></div>
        {old && <Confirm trigger="Excluir conta fixa" title="Excluir esta conta fixa?" text="Ela sai da previsão e de “A pagar”. Os pagamentos já registrados continuam guardados." action="Excluir" onConfirm={async () => { await repo.remove(old.id); go('/quanto') }} />}
      </form>
    </Page>
  )
}

/** A linha da tela inicial: a meta de hoje para quem dirige, o custo da semana para os demais. */
export function NeedsLine() {
  const repo = useRepo()
  const n = needsOf(repo)
  if (!n || !n.monthCents) return <a className="goal-line" href="#/quanto"><strong>Quanto você precisa ganhar por dia?</strong><span>Descubra com as suas contas</span></a>
  if (!(repo.profile()?.drives ?? true)) return <a className="goal-line" href="#/quanto"><strong>Sua semana custa {money(forecast(n.monthCents).find((f) => f.id === 'semana')!.cents)}</strong><span>Ver quanto preciso ganhar</span></a>
  const now = today()
  const earned = repo.entries().reduce((sum, e) => (e.kind === 'ganho' && e.date === now ? sum + e.amountCents : sum), 0)
  const target = Math.round(n.perDay)
  return (
    <a className="goal-line" href="#/quanto">
      <strong>{earned >= target ? `Meta de hoje batida: ${money(earned)}` : `Faltam ${money(target - earned)} para a meta de hoje`}</strong>
      <progress value={Math.min(earned, target)} max={target} aria-label="Meta de hoje" />
      <span>{money(earned)} de {money(target)}{n.perPaidKm !== null && `. Mínimo por km com passageiro: ${money(n.perPaidKm)}`}</span>
    </a>
  )
}
