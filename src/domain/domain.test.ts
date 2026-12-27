import type { Entry, Vehicle } from './model'
import { addDays, bucketsOf, periodRange, previousRange, shiftPeriod } from './periods'
import { buildReport } from './reports'
import { nearestBill, pendingBills } from './bills'
import { fuelStats, workStats } from './vehicle'
import { guessCategory, normalize } from './categories'
import { findDuplicate } from './duplicates'
import { toCsv } from './csv'
import { goalProgress, simulate } from './goals'
import { suggest, daysUntilSuggestions } from './suggestions'
import { search } from './search'
import { parseDecimal, parseMoney, formatDecimal, formatMoney } from './money'

let n = 0
const e = (over: Partial<Entry>): Entry => ({
  id: `e${++n}`, type: 'entry', updatedAt: 1, kind: 'gasto', amountCents: 1000, date: '2026-03-10', party: 'X', category: 'outros',
  area: 'pessoal', method: 'pix', reference: '', note: '', attachments: [], ...over,
})
const rented: Vehicle = {
  id: 'v1', type: 'vehicle', updatedAt: 1, name: 'Onix', plate: '', ownership: 'alugado', active: true, trackFrom: '2026-03-01',
  weeklyCents: 100000, payWeekday: 1, landlord: 'Locadora', depositCents: 0, endDate: '',
}

describe('dinheiro', () => {
  test.each([['1.234,56', 123456], ['R$ 80', 8000], ['0,5', 50], ['12.50', 1250], ['1.234', 123400], ['', null], ['abc', null], ['-5', null]])('%s', (s, v) => expect(parseMoney(s)).toBe(v))
  test('formata', () => expect(formatMoney(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56'))
})
describe('períodos', () => {
  test('semana começa na segunda', () => expect(periodRange('semana', '2026-03-15')).toEqual({ from: '2026-03-09', to: '2026-03-15' }))
  test('quinzenas', () => {
    expect(periodRange('quinzena', '2026-02-15')).toEqual({ from: '2026-02-01', to: '2026-02-15' })
    expect(periodRange('quinzena', '2026-02-16')).toEqual({ from: '2026-02-16', to: '2026-02-28' })
  })
  test('trimestre e ano', () => {
    expect(periodRange('trimestre', '2026-05-10')).toEqual({ from: '2026-04-01', to: '2026-06-30' })
    expect(periodRange('ano', '2026-05-10')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
  test('navega sem pular mês curto', () => {
    expect(shiftPeriod('mes', '2026-03-31', -1).slice(0, 7)).toBe('2026-02')
    expect(shiftPeriod('quinzena', '2026-03-03', -1)).toBe('2026-02-16')
  })
  test('período em andamento compara a mesma quantidade de dias', () => {
    expect(previousRange('mes', { from: '2026-03-01', to: '2026-03-31' }, '2026-03-10')).toEqual({ from: '2026-02-01', to: '2026-02-10' })
    expect(previousRange('mes', { from: '2026-03-01', to: '2026-03-31' }, '2026-04-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })
  test('fatias cobrem o período inteiro sem sobra', () => {
    const b = bucketsOf({ from: '2026-03-01', to: '2026-03-31' })
    expect(b[0]!.from).toBe('2026-03-01')
    expect(b.at(-1)!.to).toBe('2026-03-31')
    b.slice(1).forEach((x, i) => expect(x.from).toBe(addDays(b[i]!.to, 1)))
  })
})
describe('relatório', () => {
  const list = [
    e({ kind: 'ganho', amountCents: 520000, category: 'uber', area: 'trabalho' }),
    e({ amountCents: 100000, category: 'aluguel-carro', area: 'trabalho', party: 'Locadora' }),
    e({ amountCents: 60000, category: 'mercado', party: 'Mercado Bom' }),
    e({ kind: 'transferencia', amountCents: 999900 }),
    e({ amountCents: 30000, category: 'mercado', party: 'mercado bom', date: '2026-02-05' }),
    e({ amountCents: 5, deleted: true }),
  ]
  const range = periodRange('mes', '2026-03-10')
  test('soma, ignora transferências e excluídos', () => {
    const r = buildReport(list, range, { from: '2026-02-01', to: '2026-02-28' })
    expect(r).toMatchObject({ earned: 520000, spent: 160000, left: 360000 })
    expect(r.byCategory[0]).toMatchObject({ key: 'aluguel-carro', total: 100000, share: 0.625 })
    expect(r.byCategory[1]).toMatchObject({ key: 'mercado', previous: 30000, change: 1 })
    expect(r.carShare).toBeCloseTo(100000 / 520000)
  })
  test('junta o mesmo estabelecimento escrito diferente', () => {
    expect(buildReport(list, { from: '2026-02-01', to: '2026-03-31' }).byParty.find((p) => p.key === 'mercado bom')!.total).toBe(90000)
  })
  test('filtros', () => expect(buildReport(list, range, undefined, { area: 'pessoal' })).toMatchObject({ earned: 0, spent: 60000 }))
  test('sem dados não divide por zero', () => expect(buildReport([], range)).toMatchObject({ earned: 0, spent: 0, left: 0, carShare: null, byCategory: [] }))
})
describe('contas a pagar', () => {
  test('aluguel semanal, sem cobrar antes do cadastro', () => {
    expect(pendingBills([rented], [], '2026-03-10').map((b) => b.due)).toEqual(['2026-03-02', '2026-03-09', '2026-03-16'])
  })
  test('paga some, mesmo com valor diferente', () => {
    const paid = e({ billId: 'v1:2026-03-02', amountCents: 95000 })
    expect(pendingBills([rented], [paid], '2026-03-10').map((b) => b.due)).toEqual(['2026-03-09', '2026-03-16'])
    expect(pendingBills([rented], [{ ...paid, deleted: true }], '2026-03-10')).toHaveLength(3)
  })
  test('devolução encerra o aluguel', () => {
    expect(pendingBills([{ ...rented, endDate: '2026-03-05' }], [], '2026-03-10').map((b) => b.due)).toEqual(['2026-03-02'])
  })
  test('parcela no dia 31 cai no fim do mês curto e para na última', () => {
    const own: Vehicle = { id: 'v2', type: 'vehicle', updatedAt: 1, name: 'Gol', plate: '', ownership: 'proprio', active: true, trackFrom: '2026-01-31', financed: true, installmentCents: 90000, dueDay: 31, installmentsTotal: 48, installmentsPaid: 46 }
    expect(pendingBills([own], [], '2026-06-01').map((b) => [b.due, b.label])).toEqual([['2026-01-31', 'Parcela 47 de 48'], ['2026-02-28', 'Parcela 48 de 48']])
  })
})
describe('carro', () => {
  const fuel = (date: string, odometer: number, liters: number, full = true) => e({ date, category: 'combustivel', vehicleId: 'v1', amountCents: Math.round(liters * 600), fuel: { liters, odometer, full, type: 'gasolina' } })
  test('consumo entre tanques cheios, somando parciais', () => {
    const s = fuelStats([fuel('2026-03-01', 1000, 40), fuel('2026-03-03', 1100, 10, false), fuel('2026-03-05', 1400, 30)], 'v1')
    expect(s[0]).toMatchObject({ kmPerLiter: 10, costPerKmCents: 60 })
  })
  test('hodômetro que volta é ignorado', () => expect(fuelStats([fuel('2026-03-01', 1000, 40), fuel('2026-03-05', 900, 30)], 'v1')).toEqual([]))
  test('ganho por hora e km usa só dias informados', () => {
    const g = [e({ kind: 'ganho', amountCents: 30000, work: { minutes: 600, km: 150 } }), e({ kind: 'ganho', amountCents: 10000, work: {} })]
    expect(workStats(g)).toEqual({ perHourCents: 3000, perKmCents: 200 })
  })
})
describe('categorias', () => {
  test.each([['POSTO BAHIA LTDA', 'combustivel'], ['Panificadora Estrela', 'padaria'], ['Supermercado Bom', 'mercado'], ['Drogaria X', 'saude'], ['Fulano', 'outros']])('%s', (p, c) => expect(guessCategory(p, [])).toBe(c))
  test('aprende com a correção', () => expect(guessCategory('posto bahia ltda', [{ id: 'm', type: 'merchant', updatedAt: 1, party: normalize('POSTO BAHIA LTDA'), category: 'lanche' }])).toBe('lanche'))
})
describe('duplicados e busca', () => {
  const a = e({ party: 'João Silva', amountCents: 8000, reference: 'aluguel março', attachments: [{ id: 'f', name: 'a.pdf', mime: 'application/pdf', size: 1, hash: 'h1' }] })
  test('arquivo idêntico', () => expect(findDuplicate([a], { amountCents: 1, date: '2020-01-01', party: '', hash: 'h1' })).toBe(a))
  test('mesma data, valor e pessoa', () => expect(findDuplicate([a], { amountCents: 8000, date: a.date, party: 'joao silva' })).toBe(a))
  test('não acusa pessoa vazia', () => expect(findDuplicate([{ ...a, party: '' }], { amountCents: 8000, date: a.date, party: '' })).toBeUndefined())
  test('busca sem acento, por várias palavras, valor e mês', () => {
    for (const q of ['joao', 'marco aluguel', '80,00', 'março 2026', '10/03/2026']) expect(search([a], { text: q })).toEqual([a])
    expect(search([a], { text: 'joao mercado' })).toEqual([])
  })
})
test('CSV neutraliza fórmulas e aspas', () => {
  const csv = toCsv([e({ party: '=1+1', reference: 'a;"b"', amountCents: 123456 })])
  expect(csv).toContain(`"'=1+1"`)
  expect(csv).toContain('"a;""b"""')
  expect(csv).toContain('1234,56')
})
describe('metas', () => {
  test('progresso na semana', () => {
    const goal = { id: 'g', type: 'goal', updatedAt: 1, category: 'combustivel', weeklyLimitCents: 90000, savingCents: 10000, destination: 'reserva', createdOn: '2026-03-01' } as const
    expect(goalProgress(goal, [e({ category: 'combustivel', amountCents: 45000 }), e({ category: 'combustivel', amountCents: 1, date: '2026-03-01' })], '2026-03-11')).toEqual({ spent: 45000, ratio: 0.5 })
  })
  test('simulador', () => {
    expect(simulate(43333, 12, 0)).toBe(519996)
    expect(simulate(10000, 12, 12)).toBeGreaterThan(120000)
    expect(simulate(10000, 12, 12)).toBeLessThan(127000)
  })
})
describe('onde economizar', () => {
  const today = '2026-04-30'
  const old = e({ date: '2026-02-01', amountCents: 100 })
  test('espera quatro semanas', () => {
    expect(daysUntilSuggestions([e({ date: '2026-04-20' })], today)).toBe(18)
    expect(daysUntilSuggestions([e({ date: '2026-04-02' })], today)).toBe(0)
    expect(suggest([e({ date: '2026-04-20', category: 'mercado', amountCents: 900000 })], [], today)).toEqual([])
  })
  const market = (now: number) => [old, ...['2026-02-20', '2026-03-20'].map((date) => e({ date, category: 'mercado', amountCents: 50000 })), e({ date: '2026-04-20', category: 'mercado', amountCents: now })]
  test('categoria acima da média: 20% e R$ 50', () => {
    expect(suggest(market(60000), [], today)[0]).toMatchObject({ rule: 'above-average', category: 'mercado', savingCents: 10000 })
    expect(suggest(market(59900), [], today)).toEqual([])
  })
  test('saúde e aluguel nunca viram corte', () => {
    for (const category of ['saude', 'educacao', 'aluguel-carro']) expect(suggest(market(90000).map((x) => ({ ...x, category })), [], today)).toEqual([])
  })
  const bakery = (count: number) => [old, ...Array.from({ length: count }, (_, i) => e({ date: addDays('2026-04-10', i), category: 'padaria', amountCents: 1500 }))]
  test('compras pequenas frequentes', () => {
    expect(suggest(bakery(14), [], today).find((s) => s.rule === 'small-purchases')).toMatchObject({ savingCents: 6000, entryIds: expect.any(Array) })
    expect(suggest(bakery(3), [], today).find((s) => s.rule === 'small-purchases')).toBeUndefined()
  })
  test('posto mais barato, só no mesmo combustível', () => {
    const f = (party: string, price: number, type: 'gasolina' | 'etanol') => e({ date: '2026-04-15', category: 'combustivel', party, amountCents: price * 50, fuel: { liters: 50, full: false, type } })
    expect(suggest([old, f('Posto A', 600, 'gasolina'), f('Posto B', 650, 'gasolina')], [], today).find((s) => s.rule === 'cheaper-station')).toMatchObject({ savingCents: 2500 })
    expect(suggest([old, f('Posto A', 400, 'etanol'), f('Posto B', 650, 'gasolina')], [], today).find((s) => s.rule === 'cheaper-station')).toBeUndefined()
  })
  test('carro pesando mais nos ganhos', () => {
    const month = (date: string, gain: number, cost: number) => [e({ date, kind: 'ganho', category: 'uber', amountCents: gain }), e({ date, category: 'aluguel-carro', amountCents: cost })]
    const s = suggest([old, ...month('2026-03-20', 100000, 58000), ...month('2026-04-20', 100000, 67000)], [], today)
    expect(s).toHaveLength(1)
    expect(s[0]).toMatchObject({ rule: 'car-share', savingCents: 9000 })
  })
  test('consumo do carro piorou', () => {
    const f = (date: string, odometer: number, liters: number) => e({ date, vehicleId: 'v1', category: 'combustivel', party: 'Posto', amountCents: liters * 600, fuel: { liters, odometer, full: true, type: 'gasolina' } })
    const drop = suggest([old, f('2026-04-05', 1000, 40), f('2026-04-10', 1400, 40), f('2026-04-20', 1760, 40)], [], today)
    expect(drop.find((x) => x.rule === 'worse-mileage')).toMatchObject({ savingCents: 2400 })
  })
  test('no máximo três, da maior para a menor, sem as dispensadas', () => {
    const many = ['mercado', 'lazer', 'roupas', 'casa'].flatMap((category, i) => market(100000 + i * 10000).map((x) => ({ ...x, category })))
    const s = suggest(many, [], today)
    expect(s.map((x) => x.category)).toEqual(['casa', 'roupas', 'lazer'])
    expect(suggest(many, [{ id: s[0]!.key, type: 'dismissal', updatedAt: 1, until: '' }], today).map((x) => x.category)).toEqual(['roupas', 'lazer', 'mercado'])
    expect(suggest(many, [{ id: s[0]!.key, type: 'dismissal', updatedAt: 1, until: '2026-04-01' }], today)[0]!.category).toBe('casa')
  })
})

describe('achados da revisão', () => {
  test.each([['35.5', 35.5], ['35,5', 35.5], ['120,5', 120.5], ['1.250', 1250], ['45.230', 45230], ['1.234,5', 1234.5], ['1,234.5', 1234.5], ['1.2.3', null], ['', null], ['abc', null]])('número %s', (text, value) => {
    expect(parseDecimal(text)).toBe(value)
  })
  test('número guardado volta igual ao editar', () => {
    for (const x of [120.5, 35.125, 45230, 1250]) expect(parseDecimal(formatDecimal(x))).toBe(x)
    expect(parseMoney('1,234.56')).toBe(123456)
  })
  const rented: Vehicle = { id: 'v1', type: 'vehicle', updatedAt: 1, name: 'Onix', plate: '', ownership: 'alugado', active: true, trackFrom: '2026-03-01', landlord: 'L', weeklyCents: 95000, payWeekday: 1, depositCents: 0, endDate: '' }
  test.each([[1, 5], [5, 1], [1, 0], [0, 6]])('mudar o dia do aluguel de %i para %i não reabre semanas pagas', (from, to) => {
    const paid = pendingBills([{ ...rented, payWeekday: from }], [], '2026-04-30').map((b) => e({ billId: b.id }))
    expect(pendingBills([{ ...rented, payWeekday: to }], paid, '2026-04-30').length).toBeLessThanOrEqual(1)
  })
  test('mudar o vencimento da parcela não reabre as pagas', () => {
    const own: Vehicle = { id: 'v2', type: 'vehicle', updatedAt: 1, name: 'Gol', plate: '', ownership: 'proprio', active: true, trackFrom: '2026-01-01', financed: true, installmentCents: 90000, dueDay: 10, installmentsTotal: 48, installmentsPaid: 0 }
    const paid = pendingBills([own], [], '2026-04-12').map((b) => e({ billId: b.id }))
    for (const dueDay of [5, 20]) expect(pendingBills([{ ...own, dueDay }], paid, '2026-04-12')).toEqual([])
  })
  test('semana sem pagamento continua aberta mesmo com outras pagas', () => {
    expect(pendingBills([rented], [e({ billId: 'v1:2026-03-09' })], '2026-03-10').map((b) => b.due)).toEqual(['2026-03-02', '2026-03-16'])
  })
  test('pagamento avulso é ligado à conta aberta mais próxima', () => {
    const bills = pendingBills([rented], [], '2026-03-10')
    expect(nearestBill(bills, '2026-03-08')?.due).toBe('2026-03-09')
    expect(nearestBill(bills, '2026-06-30')).toBeUndefined()
  })
})
