import { isCarCost, normalize } from './categories'
import type { Area, Entry } from './model'
import { bucketsOf, inRange, type Range } from './periods'

export type Filter = { area?: Area; category?: string; party?: string; vehicleId?: string }
export type Slice = { key: string; label: string; total: number; count: number; share: number; previous: number; change: number | null }
export type Report = {
  earned: number; spent: number; left: number; count: number
  previous: { earned: number; spent: number; left: number } | null
  byCategory: Slice[]; byParty: Slice[]
  series: (Range & { label: string; earned: number; spent: number })[]
  carShare: number | null
}

export const alive = (e: Entry) => !e.deleted
export const filterEntries = (entries: Entry[], range: Range, f: Filter = {}) =>
  entries.filter((e) => alive(e) && e.kind !== 'transferencia' && inRange(e.date, range)
    && (!f.area || e.area === f.area) && (!f.category || e.category === f.category)
    && (!f.party || normalize(e.party) === f.party) && (!f.vehicleId || e.vehicleId === f.vehicleId))
export const sum = (entries: Entry[], kind: Entry['kind']) => entries.reduce((n, e) => (e.kind === kind ? n + e.amountCents : n), 0)

const totals = (list: Entry[]) => {
  const earned = sum(list, 'ganho')
  const spent = sum(list, 'gasto')
  return { earned, spent, left: earned - spent }
}
function slices(now: Entry[], before: Entry[], keyOf: (e: Entry) => string, labelOf: (e: Entry) => string): Slice[] {
  const map = new Map<string, Slice>()
  const spent = sum(now, 'gasto')
  for (const e of now) {
    if (e.kind !== 'gasto') continue
    const key = keyOf(e)
    const s = map.get(key) ?? { key, label: labelOf(e), total: 0, count: 0, share: 0, previous: 0, change: null }
    s.total += e.amountCents
    s.count++
    map.set(key, s)
  }
  for (const e of before) {
    const s = e.kind === 'gasto' && map.get(keyOf(e))
    if (s) s.previous += e.amountCents
  }
  return [...map.values()]
    .map((s) => ({ ...s, share: spent ? s.total / spent : 0, change: s.previous ? (s.total - s.previous) / s.previous : null }))
    .sort((a, b) => b.total - a.total)
}

export function buildReport(entries: Entry[], range: Range, previous?: Range, filter?: Filter): Report {
  const now = filterEntries(entries, range, filter)
  const before = previous ? filterEntries(entries, previous, filter) : []
  const t = totals(now)
  return {
    ...t,
    count: now.length,
    previous: before.length ? totals(before) : null,
    byCategory: slices(now, before, (e) => e.category, (e) => e.category),
    byParty: slices(now, before, (e) => normalize(e.party), (e) => e.party || 'Sem nome'),
    series: bucketsOf(range).map((b) => {
      const { earned, spent } = totals(now.filter((e) => inRange(e.date, b)))
      return { ...b, earned, spent }
    }),
    carShare: t.earned ? sum(now.filter((e) => isCarCost(e.category)), 'gasto') / t.earned : null,
  }
}
