import { normalize } from './categories'
import type { Entry, FixedCost, Vehicle } from './model'
import { addDays, clampedDay, daysBetween, weekday } from './periods'

export type Bill = { id: string; vehicleId?: string; due: string; amountCents: number; label: string; party: string; category: string }
const AHEAD_DAYS = 7

function billsOf(v: Vehicle, until: string): Bill[] {
  const bill = (due: string, amountCents: number, label: string, party: string, category: string): Bill =>
    ({ id: `${v.id}:${due}`, vehicleId: v.id, due, amountCents, label, party, category })
  const out: Bill[] = []
  if (v.ownership === 'alugado') {
    const last = v.endDate && v.endDate < until ? v.endDate : until
    for (let due = addDays(v.trackFrom, (v.payWeekday - weekday(v.trackFrom) + 7) % 7); due <= last; due = addDays(due, 7))
      out.push(bill(due, v.weeklyCents, 'Aluguel da semana', v.landlord, 'aluguel-carro'))
    return out
  }
  if (!v.financed) return out
  const [y, m] = v.trackFrom.split('-').map(Number) as [number, number]
  const skip = clampedDay(y, m - 1, v.dueDay) < v.trackFrom ? 1 : 0
  for (let i = 0; i < v.installmentsTotal - v.installmentsPaid; i++) {
    const due = clampedDay(y, m - 1 + skip + i, v.dueDay)
    if (due > until) break
    out.push(bill(due, v.installmentCents, `Parcela ${v.installmentsPaid + i + 1} de ${v.installmentsTotal}`, 'Financiamento', 'financiamento'))
  }
  return out
}

/** Quanto o carro custa por mês em aluguel ou parcela. Zero quando não há mais nada a vencer. */
export function monthlyVehicleCents(v: Vehicle, today: string): number {
  if (v.deleted || !v.active || !billsOf(v, addDays(today, 31)).some((b) => b.due >= today)) return 0
  return v.ownership === 'alugado' ? (v.weeklyCents * 52) / 12 : v.installmentCents
}

function fixedBills(f: FixedCost, until: string): Bill[] {
  const out: Bill[] = []
  const [y, m] = f.trackFrom.split('-').map(Number) as [number, number]
  for (let i = 0; ; i++) {
    const due = clampedDay(y, m - 1 + i, f.dueDay)
    if (due > until) return out
    if (due >= f.trackFrom) out.push({ id: `${f.id}:${due}`, due, amountCents: f.amountCents, label: f.name, party: f.name, category: f.category })
  }
}

/**
 * Liga cada pagamento a uma conta. Se o dia do vencimento mudou depois, a data guardada no pagamento
 * não existe mais na agenda: ele quita a primeira conta em aberto do mesmo período.
 */
function openBills(bills: Bill[], paidDates: string[], period: number): Bill[] {
  const paid = new Set(paidDates)
  const left = bills.filter((b) => !paid.has(b.due))
  const known = new Set(bills.map((b) => b.due))
  for (const date of [...paid].filter((d) => !known.has(d)).sort()) {
    const i = left.findIndex((b) => Math.abs(daysBetween(date, b.due)) <= period)
    if (i >= 0) left.splice(i, 1)
  }
  return left
}

export function pendingBills(vehicles: Vehicle[], entries: Entry[], today: string, fixed: FixedCost[] = []): Bill[] {
  const paid = entries.filter((e) => !e.deleted && e.billId).map((e) => e.billId!)
  const paidOf = (owner: string) => paid.filter((id) => id.startsWith(`${owner}:`)).map((id) => id.slice(owner.length + 1))
  const until = addDays(today, AHEAD_DAYS)
  return [
    ...vehicles.filter((v) => !v.deleted && v.active).flatMap((v) => openBills(billsOf(v, until), paidOf(v.id), v.ownership === 'alugado' ? 6 : 27)),
    ...fixed.filter((f) => !f.deleted).flatMap((f) => openBills(fixedBills(f, until), paidOf(f.id), 27)),
  ].sort((a, b) => a.due.localeCompare(b.due))
}
/**
 * A conta que um pagamento avulso provavelmente encerra, até 10 dias antes ou depois do vencimento. Uma conta fixa
 * divide a categoria com gastos comuns, então só é sugerida quando o nome ou o valor também batem.
 */
export function nearestBill(bills: Bill[], date: string, paid?: { party: string; amountCents: number }): Bill | undefined {
  const distance = (b: Bill) => Math.abs(daysBetween(date, b.due))
  const same = (b: Bill) => !!b.vehicleId || (!!paid && (b.amountCents === paid.amountCents || normalize(b.party) === normalize(paid.party)))
  return bills.filter((b) => distance(b) <= 10 && same(b)).sort((a, b) => distance(a) - distance(b))[0]
}
