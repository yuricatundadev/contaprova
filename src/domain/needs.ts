import { monthlyVehicleCents } from './bills'
import { isCarCost } from './categories'
import type { Entry, FixedCost, Plan, Vehicle } from './model'
import { daysBetween } from './periods'
import { fuelStats } from './vehicle'

export const WEEKS_PER_MONTH = 52 / 12
const MIN_WEEKS = 4
const MAX_WEEKS = 12

export type NeedsInput = { plan: Plan; fixed: FixedCost[]; vehicles: Vehicle[]; entries: Entry[]; today: string; drives: boolean }
/** `real`: veio dos registros, e não de uma estimativa. */
export type Part = { id: 'fixas' | 'variaveis' | 'carro' | 'combustivel'; cents: number; real?: boolean }
export type Needs = {
  monthCents: number; parts: Part[]; weeks: number
  perDay: number; perHour: number
  /** Por km rodado, com ou sem passageiro. */
  perKm: number | null; carPerKm: number | null
  /** Por km com passageiro, já cobrindo o km vazio. */
  perPaidKm: number | null
  rides: number | null
}

/**
 * Média mensal dos gastos que variam, nas últimas semanas seguidas com algum registro. Uma semana sem nada
 * interrompe a conta: assim um comprovante antigo solto não espalha a média por meses vazios.
 */
export function averageVariable(entries: Entry[], vehicles: Vehicle[], today: string, fuelByKm: boolean): { homeCents: number; carCents: number; weeks: number } | null {
  const weekOf = (date: string) => Math.floor((daysBetween(date, today) - 1) / 7)
  const used = new Set<number>()
  const spent: { week: number; car: boolean; cents: number }[] = []
  for (const e of entries) {
    if (e.deleted || e.date >= today) continue
    const week = weekOf(e.date)
    used.add(week)
    const fromCar = vehicles.length > 0 && (e.category === 'aluguel-carro' || e.category === 'financiamento')
    if (e.kind !== 'gasto' || e.billId || fromCar || (fuelByKm && e.category === 'combustivel')) continue
    spent.push({ week, car: isCarCost(e.category), cents: e.amountCents })
  }
  let weeks = 0
  while (weeks < MAX_WEEKS && used.has(weeks)) weeks++
  if (weeks < MIN_WEEKS) return null
  const monthly = (car: boolean) => (spent.reduce((n, s) => (s.car === car && s.week < weeks ? n + s.cents : n), 0) * WEEKS_PER_MONTH) / weeks
  return { homeCents: monthly(false), carCents: monthly(true), weeks }
}

/** Combustível por km: o consumo medido entre tanques cheios ou, sem ele, o preço e o consumo informados. */
function fuelPerKm(plan: Plan, vehicles: Vehicle[], entries: Entry[]): { cents: number; real: boolean } {
  const measured = vehicles.filter((v) => v.active).flatMap((v) => fuelStats(entries, v.id).slice(-5))
  const km = measured.reduce((n, s) => n + s.km, 0)
  if (km) return { cents: measured.reduce((n, s) => n + s.costCents, 0) / km, real: true }
  return { cents: plan.kmPerLiter ? plan.fuelPriceCents / plan.kmPerLiter : 0, real: false }
}

export function computeNeeds({ plan, fixed, vehicles, entries, today, drives }: NeedsInput): Needs {
  const days = plan.daysPerWeek * WEEKS_PER_MONTH
  const km = drives ? plan.kmPerDay * days : 0
  const fuel = fuelPerKm(plan, vehicles, entries)
  const fuelCents = km * fuel.cents
  const average = averageVariable(entries, vehicles, today, fuelCents > 0)
  const fixedOf = (car: boolean) => fixed.reduce((n, f) => (!f.deleted && isCarCost(f.category) === car ? n + f.amountCents : n), 0)
  const carCents = vehicles.reduce((n, v) => n + monthlyVehicleCents(v, today), 0) + fixedOf(true) + (average?.carCents ?? 0)
  const all: Part[] = [
    { id: 'fixas', cents: fixedOf(false) },
    { id: 'variaveis', cents: average?.homeCents ?? plan.variableCents, real: !!average },
    { id: 'carro', cents: carCents },
    { id: 'combustivel', cents: fuelCents, real: fuel.real },
  ]
  const parts = all.filter((p) => p.cents > 0)
  const monthCents = parts.reduce((n, p) => n + p.cents, 0)
  const target = monthCents + plan.leftoverCents
  const perDay = target / days
  const perKm = km ? target / km : null
  return {
    monthCents, parts, weeks: average?.weeks ?? 0, perDay, perHour: perDay / plan.hoursPerDay, perKm,
    carPerKm: km ? (carCents + fuelCents) / km : null,
    perPaidKm: perKm === null ? null : perKm / (1 - plan.emptyPercent / 100),
    rides: drives && plan.rideCents ? Math.ceil(perDay / plan.rideCents) : null,
  }
}

export const forecast = (monthCents: number) => ([
  ['dia', 'Por dia', 12 / 365], ['semana', 'Por semana', 1 / WEEKS_PER_MONTH], ['mes', 'Por mês', 1],
  ['trimestre', 'Por trimestre', 3], ['semestre', 'Por semestre', 6], ['ano', 'Por ano', 12],
] as const).map(([id, label, times]) => ({ id, label, cents: monthCents * times }))

export type Verdict = 'prejuizo' | 'so-carro' | 'vale'
/**
 * O mínimo da corrida cobre todo o km dela e, no mínimo, o km vazio de costume: uma corrida logo ao lado
 * também precisa pagar a volta sem passageiro.
 */
export function checkRide(cents: number, km: number, pickupKm: number, min: { perKm: number; carPerKm: number; emptyPercent: number }): { verdict: Verdict; minimumCents: number; perKmCents: number } {
  const counted = Math.max(km + pickupKm, km / (1 - min.emptyPercent / 100))
  const minimumCents = counted * min.perKm
  return {
    verdict: cents >= minimumCents ? 'vale' : cents >= counted * min.carPerKm ? 'so-carro' : 'prejuizo',
    minimumCents, perKmCents: cents / (km + pickupKm),
  }
}
