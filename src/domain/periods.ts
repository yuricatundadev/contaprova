export type Range = { from: string; to: string }
export type PeriodKind = 'semana' | 'quinzena' | 'mes' | 'trimestre' | 'ano'
export const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const make = (y: number, m: number, d: number) => iso(new Date(Date.UTC(y, m, d)))
const parts = (date: string) => date.split('-').map(Number) as [number, number, number]

/** Data local do aparelho, e não a data UTC. */
export function today(now = new Date()): string {
  return make(now.getFullYear(), now.getMonth(), now.getDate())
}
export function addDays(date: string, days: number): string {
  const d = utc(date)
  d.setUTCDate(d.getUTCDate() + days)
  return iso(d)
}
export const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000)
export const weekday = (date: string) => utc(date).getUTCDay()
/** Dia `day` do mês, ou o último dia quando o mês é mais curto. `month` começa em 0. */
export const clampedDay = (y: number, month: number, day: number) => {
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate()
  return make(y, month, Math.min(day, last))
}
export const inRange = (date: string, r: Range) => date >= r.from && date <= r.to

export function periodRange(kind: PeriodKind, date: string): Range {
  const [y, m, d] = parts(date)
  switch (kind) {
    case 'semana': {
      const from = addDays(date, -((weekday(date) + 6) % 7))
      return { from, to: addDays(from, 6) }
    }
    case 'quinzena': return d <= 15 ? { from: make(y, m - 1, 1), to: make(y, m - 1, 15) } : { from: make(y, m - 1, 16), to: make(y, m, 0) }
    case 'mes': return { from: make(y, m - 1, 1), to: make(y, m, 0) }
    case 'trimestre': {
      const q = Math.floor((m - 1) / 3) * 3
      return { from: make(y, q, 1), to: make(y, q + 3, 0) }
    }
    case 'ano': return { from: make(y, 0, 1), to: make(y, 11, 31) }
  }
}
export function shiftPeriod(kind: PeriodKind, date: string, step: 1 | -1): string {
  const r = periodRange(kind, date)
  return step === 1 ? addDays(r.to, 1) : periodRange(kind, addDays(r.from, -1)).from
}
/** Período anterior. Se o atual está em andamento, corta o anterior na mesma quantidade de dias. */
export function previousRange(kind: PeriodKind | null, range: Range, todayDate: string): Range {
  const length = daysBetween(range.from, range.to)
  const last = addDays(range.from, -1)
  const full = kind ? periodRange(kind, last) : { from: addDays(last, -length), to: last }
  if (!inRange(todayDate, range) || todayDate === range.to) return full
  const cut = addDays(full.from, daysBetween(range.from, todayDate))
  return { from: full.from, to: cut < full.to ? cut : full.to }
}
export function bucketsOf(range: Range): (Range & { label: string })[] {
  const days = daysBetween(range.from, range.to) + 1
  const out: (Range & { label: string })[] = []
  let from = range.from
  while (from <= range.to) {
    const end = days <= 16 ? from : periodRange(days <= 62 ? 'semana' : 'mes', from).to
    const to = end < range.to ? end : range.to
    const [, m, d] = parts(from)
    out.push({ from, to, label: days <= 62 ? `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}` : MONTH_NAMES[m - 1]!.slice(0, 3) })
    from = addDays(to, 1)
  }
  return out
}
export const formatDate = (date: string) => date.split('-').reverse().join('/')
export function periodLabel(kind: PeriodKind | null, range: Range): string {
  const [y, m] = parts(range.from)
  if (kind === 'mes') return `${MONTH_NAMES[m - 1]} de ${y}`
  if (kind === 'trimestre') return `${Math.ceil(m / 3)}º trimestre de ${y}`
  if (kind === 'ano') return String(y)
  return `${formatDate(range.from).slice(0, 5)} a ${formatDate(range.to)}`
}
