import type { Entry, Goal } from './model'
import { inRange, periodRange } from './periods'

export function goalProgress(goal: Goal, entries: Entry[], today: string) {
  const week = periodRange('semana', today)
  const spent = entries.reduce((n, e) => (!e.deleted && e.kind === 'gasto' && e.category === goal.category && inRange(e.date, week) ? n + e.amountCents : n), 0)
  return { spent, ratio: goal.weeklyLimitCents ? spent / goal.weeklyLimitCents : 0 }
}
/** Depósitos no fim de cada mês, com a taxa anual que a pessoa digitou. Não é promessa de rendimento. */
export function simulate(monthlyCents: number, months: number, yearlyPercent: number): number {
  const rate = (1 + yearlyPercent / 100) ** (1 / 12) - 1
  let total = 0
  for (let i = 0; i < months; i++) total = total * (1 + rate) + monthlyCents
  return Math.round(total)
}
