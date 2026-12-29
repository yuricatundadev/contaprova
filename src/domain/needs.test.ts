import type { Entry, FixedCost, Plan, Vehicle } from './model'
import { addDays } from './periods'
import { nearestBill, pendingBills } from './bills'
import { averageVariable, checkRide, computeNeeds, forecast, type NeedsInput } from './needs'

const NOW = '2026-06-30'
let n = 0
const e = (over: Partial<Entry>): Entry => ({
  id: `e${++n}`, type: 'entry', updatedAt: 1, kind: 'gasto', amountCents: 1000, date: '2026-06-10', party: 'X', category: 'mercado',
  area: 'pessoal', method: 'pix', reference: '', note: '', attachments: [], ...over,
})
const plan: Plan = { id: 'plan', type: 'plan', updatedAt: 1, daysPerWeek: 6, hoursPerDay: 10, variableCents: 90000, leftoverCents: 0, kmPerDay: 200, emptyPercent: 30, rideCents: 1400, fuelPriceCents: 600, kmPerLiter: 12 }
const rented: Vehicle = {
  id: 'v1', type: 'vehicle', updatedAt: 1, name: 'Onix', plate: '', ownership: 'alugado', active: true, trackFrom: '2026-01-01', landlord: 'L', weeklyCents: 65000, payWeekday: 1, depositCents: 0, endDate: '',
}
const own: Vehicle = { id: 'v2', type: 'vehicle', updatedAt: 1, name: 'Gol', plate: '', ownership: 'proprio', active: true, trackFrom: '2026-01-01', financed: true, installmentCents: 90000, dueDay: 10, installmentsTotal: 48, installmentsPaid: 0 }
const home: FixedCost = { id: 'f1', type: 'fixed', updatedAt: 1, name: 'Aluguel de casa', amountCents: 180000, dueDay: 5, category: 'moradia', trackFrom: '2026-06-01' }
const input = (over: Partial<NeedsInput> = {}): NeedsInput => ({ plan, fixed: [home], vehicles: [rented], entries: [], today: NOW, drives: true, ...over })
/** `weeks` semanas seguidas com um gasto por semana, terminando ontem. */
const weekly = (weeks: number, over: Partial<Entry>) => Array.from({ length: weeks }, (_, i) => e({ date: addDays(NOW, -1 - i * 7), ...over }))

describe('quanto preciso ganhar', () => {
  test('o exemplo combinado: R$ 312 por dia, R$ 31,22 por hora, R$ 1,56 por km e 23 corridas', () => {
    const r = computeNeeds(input())
    expect(Math.round(r.monthCents)).toBe(811667)
    expect(Math.round(r.perDay)).toBe(31218)
    expect(Math.round(r.perHour)).toBe(3122)
    expect(Math.round(r.perKm!)).toBe(156)
    expect(Math.round(r.carPerKm!)).toBe(104)
    expect(Math.round(r.perPaidKm!)).toBe(223)
    expect(r.rides).toBe(23)
    expect(r.parts.map((p) => [p.id, Math.round(p.cents)])).toEqual([['fixas', 180000], ['variaveis', 90000], ['carro', 281667], ['combustivel', 260000]])
  })
  test('previsão por semana, trimestre, semestre e ano', () => {
    const f = Object.fromEntries(forecast(811667).map((x) => [x.id, Math.round(x.cents / 100)]))
    expect(f).toEqual({ dia: 267, semana: 1873, mes: 8117, trimestre: 24350, semestre: 48700, ano: 97400 })
  })
  test('o que deve sobrar aumenta o mínimo, mas não o custo de vida', () => {
    const r = computeNeeds(input({ plan: { ...plan, leftoverCents: 26000 } }))
    expect(Math.round(r.monthCents)).toBe(811667)
    expect(Math.round(r.perDay)).toBe(32218)
  })
  test('quem não dirige vê dia e hora, sem combustível nem km', () => {
    const r = computeNeeds(input({ drives: false, vehicles: [] }))
    expect(Math.round(r.monthCents)).toBe(270000)
    expect([r.perKm, r.carPerKm, r.perPaidKm, r.rides]).toEqual([null, null, null, null])
  })
  test('sem km ou valor da corrida, não inventa número', () => {
    const r = computeNeeds(input({ plan: { ...plan, kmPerDay: 0, rideCents: 0 } }))
    expect([r.perKm, r.rides]).toEqual([null, null])
    expect(Number.isFinite(r.perDay)).toBe(true)
  })
  test('carro devolvido, encerrado ou quitado deixa de contar', () => {
    const car = (v: Vehicle) => computeNeeds(input({ vehicles: [v] })).parts.find((p) => p.id === 'carro')?.cents ?? 0
    expect(car({ ...rented, endDate: '2026-06-20' })).toBe(0)
    expect(car({ ...rented, active: false })).toBe(0)
    expect(car(own)).toBe(90000)
    expect(car({ ...own, installmentsPaid: 45 })).toBe(0)
  })
  test('conta fixa do carro entra no custo do carro por km', () => {
    const r = computeNeeds(input({ fixed: [{ ...home, category: 'seguro', amountCents: 52000 }], vehicles: [] }))
    expect(Math.round(r.carPerKm!)).toBe(60)
  })
  test('consumo real substitui a estimativa do combustível', () => {
    const fuel = (date: string, odometer: number) => e({ date, category: 'combustivel', vehicleId: 'v1', area: 'trabalho', amountCents: 20000, fuel: { liters: 40, odometer, full: true, type: 'gasolina' } })
    const r = computeNeeds(input({ entries: [fuel('2026-06-01', 1000), fuel('2026-06-05', 1500)] }))
    expect(r.parts.find((p) => p.id === 'combustivel')).toMatchObject({ real: true, cents: 0.4 * 100 * 5200 })
  })
})

describe('média dos gastos variáveis', () => {
  test('usa a estimativa até completar quatro semanas seguidas', () => {
    expect(averageVariable(weekly(3, {}), [], NOW, false)).toBeNull()
    expect(averageVariable(weekly(4, { amountCents: 12000 }), [], NOW, false)).toMatchObject({ weeks: 4, homeCents: 52000 })
  })
  test('comprovante antigo solto não derruba a média', () => {
    expect(averageVariable([...weekly(4, { amountCents: 12000 }), e({ date: '2025-11-01' })], [], NOW, false)).toMatchObject({ weeks: 4, homeCents: 52000 })
  })
  test('conta fixa paga, aluguel do carro e combustível por km não somam duas vezes', () => {
    const list = [...weekly(4, { amountCents: 12000 }), ...weekly(4, { category: 'moradia', billId: 'f1:2026-06-05' }), ...weekly(4, { category: 'aluguel-carro' }), ...weekly(4, { category: 'combustivel' })]
    expect(averageVariable(list, [rented], NOW, true)).toMatchObject({ homeCents: 52000, carCents: 0 })
    expect(averageVariable(list, [rented], NOW, false)!.carCents).toBeCloseTo(1000 * 52 / 12)
  })
  test('separa gastos do carro, e ignora ganhos, transferências, excluídos e o dia de hoje', () => {
    const list = [...weekly(4, { amountCents: 12000 }), ...weekly(4, { category: 'lavagem', amountCents: 3000 }), ...weekly(4, { kind: 'ganho' }), ...weekly(4, { kind: 'transferencia' }), ...weekly(4, { deleted: true }), e({ date: NOW, amountCents: 99999 })]
    expect(averageVariable(list, [], NOW, false)).toMatchObject({ homeCents: 52000, carCents: 13000 })
  })
})

describe('vale a pena?', () => {
  const min = { perKm: 156, carPerKm: 104, emptyPercent: 30 }
  test('três respostas', () => {
    expect(checkRide(1000, 10, 0, min).verdict).toBe('prejuizo')
    expect(checkRide(1800, 10, 0, min).verdict).toBe('so-carro')
    expect(checkRide(2300, 10, 0, min).verdict).toBe('vale')
  })
  test('ida até o passageiro maior que o normal sobe o mínimo', () => {
    expect(Math.round(checkRide(2300, 10, 2, min).minimumCents)).toBe(2229)
    expect(checkRide(2300, 10, 8, min)).toMatchObject({ verdict: 'so-carro', minimumCents: 2808, perKmCents: 2300 / 18 })
  })
})

describe('contas fixas na lista de contas a pagar', () => {
  test('aparecem no vencimento e somem ao pagar', () => {
    expect(pendingBills([], [], '2026-06-10', [home]).map((b) => [b.id, b.label, b.party])).toEqual([['f1:2026-06-05', 'Aluguel de casa', 'Aluguel de casa']])
    expect(pendingBills([], [e({ billId: 'f1:2026-06-05' })], '2026-06-10', [home])).toEqual([])
    expect(pendingBills([], [], '2026-06-10', [{ ...home, deleted: true }])).toEqual([])
  })
  test('mudar o vencimento não reabre as pagas', () => {
    const paid = pendingBills([], [], '2026-08-20', [home]).map((b) => e({ billId: b.id }))
    expect(pendingBills([], paid, '2026-08-20', [{ ...home, dueDay: 15 }])).toEqual([])
  })
  test('gasto parecido só encerra a conta fixa sozinho com o mesmo nome ou valor', () => {
    const bills = pendingBills([], [], '2026-06-10', [home])
    expect(nearestBill(bills, '2026-06-05', { party: 'Pintor', amountCents: 5000 })).toBeUndefined()
    expect(nearestBill(bills, '2026-06-05', { party: 'aluguel de casa', amountCents: 5000 })?.id).toBe('f1:2026-06-05')
    expect(nearestBill(bills, '2026-06-05', { party: 'Maria', amountCents: 180000 })?.id).toBe('f1:2026-06-05')
  })
})
