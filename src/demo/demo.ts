import type { AppRecord, Entry, FixedCost, Vehicle } from '../domain/model'
import { addDays, weekday } from '../domain/periods'

/** Oito semanas de dados inventados, sempre terminando hoje. */
export function demoRecords(today: string): AppRecord[] {
  let n = 0
  const id = () => `demo-${++n}`
  const entry = (over: Partial<Entry> & Pick<Entry, 'amountCents' | 'date' | 'party' | 'category'>): Entry => ({
    id: id(), type: 'entry', updatedAt: 1, kind: 'gasto', area: 'pessoal', method: 'pix', reference: '', note: '', attachments: [], ...over,
  })
  const start = addDays(today, -56)
  const car: Vehicle = {
    id: 'demo-carro', type: 'vehicle', updatedAt: 1, name: 'Onix 2024', plate: '', active: true, trackFrom: start,
    ownership: 'alugado', landlord: 'Locadora Exemplo', weeklyCents: 65000, payWeekday: 1, depositCents: 100000, endDate: '',
  }
  const out: AppRecord[] = [car, { id: 'profile', type: 'profile', updatedAt: 1, name: 'Rafa', phone: '', city: '', drives: true, lockMinutes: 5, reviewAsked: true }]
  const fixed = (name: string, amountCents: number, dueDay: number, category: string): FixedCost => ({ id: id(), type: 'fixed', updatedAt: 1, name, amountCents, dueDay, category, trackFrom: today })
  out.push(fixed('Aluguel de casa', 95000, 5, 'moradia'), fixed('Internet', 9990, 15, 'contas-casa'), fixed('Energia', 16000, 20, 'contas-casa'))
  out.push({ id: 'plan', type: 'plan', updatedAt: 1, daysPerWeek: 6, hoursPerDay: 9, variableCents: 150000, leftoverCents: 30000, kmPerDay: 155, emptyPercent: 30, rideCents: 1400, fuelPriceCents: 619, kmPerLiter: 11.5 })
  let odometer = 42000
  for (let i = 0; i <= 56; i++) {
    const date = addDays(start, i)
    const day = weekday(date)
    const week = Math.floor(i / 7) + 1
    const work = { vehicleId: car.id, area: 'trabalho' as const }
    if (day !== 0) {
      const uber = 21000 + ((i * 37) % 9) * 900
      out.push(entry({ ...work, kind: 'ganho', date, party: 'Uber', category: 'uber', amountCents: uber, work: { minutes: 330, km: 120 } }))
      if (i % 2) out.push(entry({ ...work, kind: 'ganho', date, party: '99', category: '99', amountCents: 11000 + (i % 5) * 700, work: { minutes: 170, km: 62 } }))
    }
    if (day === 1 && i < 55) out.push(entry({ ...work, date, party: car.landlord, category: 'aluguel-carro', amountCents: 65000, reference: `Aluguel, semana ${week}`, billId: `${car.id}:${date}` }))
    if (day === 2 || day === 5) {
      const pricey = day === 5
      odometer += 470
      out.push(entry({ ...work, date, party: pricey ? 'Posto Avenida' : 'Posto Orla', category: 'combustivel', method: 'debito', amountCents: Math.round(41 * (pricey ? 639 : 598)), fuel: { liters: 41, odometer, full: true, type: 'gasolina' } }))
    }
    if (day === 6) out.push(entry({ date, party: 'Mercado Bom Preço', category: 'mercado', method: 'debito', amountCents: week > 4 ? 41000 : 29000, reference: 'Compras da semana' }))
    if (i % 2 === 0) out.push(entry({ date, party: 'Padaria Estrela', category: 'padaria', method: 'dinheiro', amountCents: 1350 + (i % 4) * 150 }))
    if (day === 5 && week % 2) out.push(entry({ date, party: 'Bar do Porto', category: 'bar', method: 'credito', amountCents: 7800 }))
    if (i === 20 || i === 50) out.push(entry({ date, party: 'João Exemplo', category: 'casa', amountCents: 18000, reference: 'Conserto da torneira' }))
  }
  return out
}
/** Um comprovante de mentira, desenhado na hora. */
export async function demoReceipt(): Promise<File | null> {
  const c = document.createElement('canvas')
  c.width = 720
  c.height = 900
  const x = c.getContext('2d')
  if (!x) return null
  x.fillStyle = '#fff'
  x.fillRect(0, 0, 720, 900)
  x.fillStyle = '#1B2559'
  const lines: [string, number, number, string][] = [
    ['Comprovante de Pix', 90, 44, 'bold'], ['DEMONSTRAÇÃO, SEM VALOR', 140, 22, 'normal'], ['Valor', 240, 26, 'normal'], ['R$ 180,00', 300, 56, 'bold'],
    ['Destino', 420, 26, 'normal'], ['João Exemplo', 462, 34, 'bold'], ['Instituição', 560, 26, 'normal'], ['Banco Fictício', 602, 34, 'bold'],
  ]
  for (const [text, y, size, weight] of lines) {
    x.font = `${weight} ${size}px sans-serif`
    x.fillText(text, 60, y)
  }
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'))
  return blob && new File([blob], 'pix-demonstracao.png', { type: 'image/png' })
}
