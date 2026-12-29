import type { Entry } from './model'

export type FuelSegment = { date: string; entryId: string; km: number; kmPerLiter: number; costPerKmCents: number; costCents: number }

/** Consumo entre dois tanques cheios. Os litros do primeiro tanque não contam: foram gastos antes. */
export function fuelStats(entries: Entry[], vehicleId: string): FuelSegment[] {
  const list = entries
    .filter((e) => !e.deleted && e.vehicleId === vehicleId && e.fuel)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.fuel!.odometer ?? 0) - (b.fuel!.odometer ?? 0))
  const out: FuelSegment[] = []
  let start: number | undefined
  let liters = 0
  let cost = 0
  for (const e of list) {
    liters += e.fuel!.liters
    cost += e.amountCents
    if (!e.fuel!.full || !e.fuel!.odometer) continue
    const km = start === undefined ? 0 : e.fuel!.odometer - start
    if (km > 0 && liters > 0) out.push({ date: e.date, entryId: e.id, km, kmPerLiter: km / liters, costPerKmCents: Math.round(cost / km), costCents: cost })
    start = e.fuel!.odometer
    liters = cost = 0
  }
  return out
}

export function workStats(entries: Entry[]): { perHourCents: number | null; perKmCents: number | null } {
  const rate = (field: 'minutes' | 'km', unit: number) => {
    const list = entries.filter((e) => !e.deleted && e.kind === 'ganho' && e.work?.[field])
    const amount = list.reduce((n, e) => n + e.amountCents, 0)
    const total = list.reduce((n, e) => n + e.work![field]!, 0)
    return total ? Math.round((amount * unit) / total) : null
  }
  return { perHourCents: rate('minutes', 60), perKmCents: rate('km', 1) }
}
