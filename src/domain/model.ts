type Base<T extends string> = { id: string; type: T; updatedAt: number; deleted?: true }
export type EntryKind = 'gasto' | 'ganho' | 'transferencia'
export type Area = 'trabalho' | 'pessoal'
export type PayMethod = 'pix' | 'debito' | 'credito' | 'dinheiro' | 'boleto' | 'transferencia'
export type FuelType = 'gasolina' | 'etanol' | 'diesel' | 'gnv'
export type Attachment = { id: string; name: string; mime: string; size: number; hash: string }
export type Entry = Base<'entry'> & {
  kind: EntryKind
  amountCents: number
  date: string
  party: string
  category: string
  area: Area
  method: PayMethod
  reference: string
  note: string
  attachments: Attachment[]
  /** Comprovantes retirados de propósito. Sem isto, outro aparelho não saberia diferenciar "retirado" de "ainda não visto". */
  removed?: string[]
  vehicleId?: string
  billId?: string
  fuel?: { liters: number; odometer?: number; full: boolean; type: FuelType }
  work?: { minutes?: number; km?: number }
}
type VehicleBase = Base<'vehicle'> & { name: string; plate: string; active: boolean; trackFrom: string }
export type RentedVehicle = VehicleBase & {
  ownership: 'alugado'; landlord: string; weeklyCents: number; payWeekday: number; depositCents: number; endDate: string
}
export type OwnVehicle = VehicleBase & {
  ownership: 'proprio'; financed: boolean; installmentCents: number; dueDay: number; installmentsTotal: number; installmentsPaid: number
}
export type Vehicle = RentedVehicle | OwnVehicle
export type Goal = Base<'goal'> & {
  category: string; weeklyLimitCents: number; savingCents: number; destination: string; createdOn: string
}
export type Merchant = Base<'merchant'> & { party: string; category: string }
export type Dismissal = Base<'dismissal'> & { until: string }
export type Profile = Base<'profile'> & {
  name: string; phone: string; city: string; drives: boolean; lockMinutes: number; reviewAsked: boolean
  /** Permissão para registrar a data do último uso. Vale para a conta, não para o aparelho. */
  usage?: boolean
}
/** Conta que vence todo mês. Aluguel e parcela do carro não entram aqui: vêm do cadastro do carro. */
export type FixedCost = Base<'fixed'> & { name: string; amountCents: number; dueDay: number; category: string; trackFrom: string }
/** A rotina que a pessoa informou, usada para dizer quanto ela precisa ganhar. */
export type Plan = Base<'plan'> & {
  daysPerWeek: number; hoursPerDay: number
  /** Estimativa por mês, usada até haver quatro semanas de registros. */
  variableCents: number
  leftoverCents: number
  /** Só para quem dirige. Zero quando não informado. */
  kmPerDay: number; emptyPercent: number; rideCents: number; fuelPriceCents: number; kmPerLiter: number
}
export type AppRecord = Entry | Vehicle | Goal | Merchant | Dismissal | Profile | FixedCost | Plan
