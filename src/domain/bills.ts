import type { Entry, Vehicle } from './model'
import { addDays, clampedDay, daysBetween, weekday } from './periods'

export type Bill = { id: string; vehicleId: string; due: string; amountCents: number; label: string; party: string; category: string }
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

/**
 * Liga cada pagamento a uma conta. Se o dia do vencimento mudou depois, a data guardada no pagamento
 * não existe mais na agenda: ele quita a primeira conta em aberto do mesmo período.
 */
function openBills(v: Vehicle, paidDates: string[], today: string): Bill[] {
  const bills = billsOf(v, addDays(today, AHEAD_DAYS))
  const paid = new Set(paidDates)
  const period = v.ownership === 'alugado' ? 6 : 27
  const left = bills.filter((b) => !paid.has(b.due))
  const known = new Set(bills.map((b) => b.due))
  for (const date of [...paid].filter((d) => !known.has(d)).sort()) {
    const i = left.findIndex((b) => Math.abs(daysBetween(date, b.due)) <= period)
    if (i >= 0) left.splice(i, 1)
  }
  return left
}

export function pendingBills(vehicles: Vehicle[], entries: Entry[], today: string): Bill[] {
  const paid = entries.filter((e) => !e.deleted && e.billId).map((e) => e.billId!)
  return vehicles
    .filter((v) => !v.deleted && v.active)
    .flatMap((v) => openBills(v, paid.filter((id) => id.startsWith(`${v.id}:`)).map((id) => id.slice(v.id.length + 1)), today))
    .sort((a, b) => a.due.localeCompare(b.due))
}
/** A conta que um pagamento avulso provavelmente encerra, até 10 dias antes ou depois do vencimento. */
export function nearestBill(bills: Bill[], date: string): Bill | undefined {
  const distance = (b: Bill) => Math.abs(daysBetween(date, b.due))
  return bills.filter((b) => distance(b) <= 10).sort((a, b) => distance(a) - distance(b))[0]
}
