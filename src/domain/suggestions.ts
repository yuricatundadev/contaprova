import { categoryName, isCarCost, isProtected, normalize } from './categories'
import type { Dismissal, Entry } from './model'
import { formatMoney } from './money'
import { addDays, daysBetween, inRange, type Range } from './periods'
import { alive, sum } from './reports'
import { fuelStats } from './vehicle'

export type Rule = 'above-average' | 'small-purchases' | 'cheaper-station' | 'worse-mileage' | 'car-share'
export type Suggestion = { key: string; rule: Rule; category: string; title: string; detail: string; savingCents: number; entryIds: string[]; spentCents: number }

const WINDOW = 28
const MIN_STATION_SAVING = 1000
const SMALL = ['padaria', 'bar', 'lanche']
const windowAt = (today: string, back: number): Range => ({ from: addDays(today, 1 - WINDOW * (back + 1)), to: addDays(today, -WINDOW * back) })
const firstDate = (entries: Entry[]) => entries.reduce<string | null>((min, e) => (alive(e) && (!min || e.date < min) ? e.date : min), null)
const number = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export function daysUntilSuggestions(entries: Entry[], today: string): number {
  const first = firstDate(entries)
  return first ? Math.max(0, WINDOW - daysBetween(first, today)) : WINDOW
}

export function suggest(entries: Entry[], dismissals: Dismissal[], today: string): Suggestion[] {
  if (daysUntilSuggestions(entries, today) > 0) return []
  const first = firstDate(entries)!
  const list = entries.filter((e) => alive(e) && e.kind !== 'transferencia')
  const within = (r: Range) => list.filter((e) => inRange(e.date, r))
  const now = within(windowAt(today, 0))
  const past = [1, 2, 3].map((n) => windowAt(today, n)).filter((r) => r.from >= first).map(within)
  const spends = now.filter((e) => e.kind === 'gasto')
  const out: Suggestion[] = []
  const add = (rule: Rule, category: string, savingCents: number, title: string, detail: string, used: Entry[]) =>
    out.push({ key: `${rule}:${category}`, rule, category, title, detail, savingCents: Math.round(savingCents), entryIds: used.map((e) => e.id), spentCents: sum(used, 'gasto') })

  for (const category of new Set(spends.map((e) => e.category))) {
    if (isProtected(category)) continue
    const used = spends.filter((e) => e.category === category)
    const total = sum(used, 'gasto')
    const name = categoryName(category)
    const average = past.length ? past.reduce((n, w) => n + sum(w.filter((e) => e.category === category), 'gasto'), 0) / past.length : 0
    if (average > 0 && total >= average * 1.2 && total - average >= 5000)
      add('above-average', category, total - average, `${name} acima do seu normal`,
        `Foram ${formatMoney(total)} nas últimas 4 semanas. Sua média é ${formatMoney(Math.round(average))}.`, used)
    const small = SMALL.includes(category) ? used.filter((e) => e.amountCents <= 5000) : []
    if (small.length >= 4) {
      const fewer = Math.max(1, Math.round(small.length * 0.3))
      const smallTotal = sum(small, 'gasto')
      const saving = (smallTotal / small.length) * fewer
      add('small-purchases', category, saving, `${small.length} compras pequenas em ${name.toLowerCase()}`,
        `Somaram ${formatMoney(smallTotal)} em 4 semanas. Com ${fewer} a menos, sobrariam cerca de ${formatMoney(Math.round(saving))}.`, small)
    }
  }

  const refuels = spends.filter((e) => e.fuel && e.fuel.liters > 0 && e.party)
  let stationSaving = 0
  let cheapest = ''
  for (const type of new Set(refuels.map((e) => e.fuel!.type))) {
    const stations = new Map<string, { name: string; cost: number; liters: number }>()
    for (const e of refuels.filter((x) => x.fuel!.type === type)) {
      const s = stations.get(normalize(e.party)) ?? { name: e.party, cost: 0, liters: 0 }
      s.cost += e.amountCents
      s.liters += e.fuel!.liters
      stations.set(normalize(e.party), s)
    }
    const ranked = [...stations.values()].sort((a, b) => a.cost / a.liters - b.cost / b.liters)
    if (ranked.length < 2) continue
    const best = ranked[0]!
    cheapest = best.name
    for (const s of ranked) stationSaving += s.cost - s.liters * (best.cost / best.liters)
  }
  if (stationSaving >= MIN_STATION_SAVING)
    add('cheaper-station', 'combustivel', stationSaving, `Abasteça mais no ${cheapest}`,
      `É o posto mais barato entre os que você usou em 4 semanas. A diferença foi de ${formatMoney(Math.round(stationSaving))}.`, refuels)

  for (const vehicleId of new Set(refuels.map((e) => e.vehicleId))) {
    if (!vehicleId) continue
    const segments = fuelStats(list, vehicleId)
    const last = segments.at(-1)
    const before = segments.slice(0, -1).slice(-3)
    if (!last || !before.length || !inRange(last.date, windowAt(today, 0))) continue
    const usual = before.reduce((n, s) => n + s.kmPerLiter, 0) / before.length
    if (last.kmPerLiter <= usual * 0.9 + 1e-9)
      add('worse-mileage', 'combustivel', last.costCents * (1 - last.kmPerLiter / usual), 'O carro está gastando mais',
        `Fez ${number(last.kmPerLiter)} km/l no último tanque, contra ${number(usual)} antes. Vale verificar pneus e manutenção.`, list.filter((e) => e.id === last.entryId))
  }

  const carShare = (w: Entry[]) => {
    const earned = sum(w, 'ganho')
    return earned ? sum(w.filter((e) => isCarCost(e.category)), 'gasto') / earned : null
  }
  const shareNow = carShare(now)
  const shareBefore = past.map(carShare).filter((s) => s !== null)
  if (shareNow !== null && shareBefore.length) {
    const usual = shareBefore.reduce((a, b) => a + b, 0) / shareBefore.length
    if (shareNow - usual >= 0.05)
      add('car-share', 'carro', (shareNow - usual) * sum(now, 'ganho'), 'O carro está levando mais do seu ganho',
        `De cada R$ 100 ganhos, R$ ${Math.round(shareNow * 100)} foram para o carro. Antes, eram R$ ${Math.round(usual * 100)}.`, spends.filter((e) => isCarCost(e.category)))
  }

  const hidden = new Set(dismissals.filter((d) => !d.deleted && (!d.until || d.until >= today)).map((d) => d.id))
  const seen = new Set<string>()
  return out
    .filter((s) => !hidden.has(s.key))
    .sort((a, b) => b.savingCents - a.savingCents)
    // Duas sugestões da mesma categoria contariam a mesma economia duas vezes.
    .filter((s) => !seen.has(s.category) && seen.add(s.category))
    .slice(0, 3)
}
