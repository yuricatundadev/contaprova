import type { Entry, Vehicle } from './model'
import { addDays, clampedDay, weekday } from './periods'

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

export function pendingBills(vehicles: Vehicle[], entries: Entry[], today: string): Bill[] {
  const paid = new Set(entries.filter((e) => !e.deleted && e.billId).map((e) => e.billId))
  return vehicles
    .filter((v) => !v.deleted && v.active)
    .flatMap((v) => billsOf(v, addDays(today, AHEAD_DAYS)))
    .filter((b) => !paid.has(b.id))
    .sort((a, b) => a.due.localeCompare(b.due))
}
