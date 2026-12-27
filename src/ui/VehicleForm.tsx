import { useState } from 'react'
import type { Vehicle } from '../domain/model'
import { parseMoney } from '../domain/money'
import { today } from '../domain/periods'
import { useApp } from './context'
import { Choice, Confirm, Field, go, Page } from './common'

const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const text = (c?: number) => (c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '')
export function VehicleForm({ id }: { id: string }) {
  const { repo, toast } = useApp()
  const old = repo.vehicles().find((v) => v.id === id)
  const rent = old?.ownership === 'alugado' ? old : undefined
  const own = old?.ownership === 'proprio' ? old : undefined
  const [f, setF] = useState({
    ownership: old?.ownership ?? 'alugado', name: old?.name ?? '', plate: old?.plate ?? '', trackFrom: old?.trackFrom ?? today(), active: old?.active ?? true,
    landlord: rent?.landlord ?? '', weekly: text(rent?.weeklyCents), payWeekday: String(rent?.payWeekday ?? 1), deposit: text(rent?.depositCents), endDate: rent?.endDate ?? '',
    financed: (own ? own.financed : true) ? 'sim' : 'nao', installment: text(own?.installmentCents), dueDay: String(own?.dueDay ?? 10), total: String(own?.installmentsTotal ?? 48), paid: String(own?.installmentsPaid ?? 0),
  })
  const [tried, setTried] = useState(false)
  const set = (over: Partial<typeof f>) => setF((x) => ({ ...x, ...over }))
  const rented = f.ownership === 'alugado'
  const financed = !rented && f.financed === 'sim'
  const [day, total, paid] = [Number(f.dueDay), Number(f.total), Number(f.paid)]
  const errors = {
    name: !f.name.trim() && 'Dê um nome, como "Onix".',
    weekly: rented && !parseMoney(f.weekly) && 'Informe o valor da semana.',
    installment: financed && !parseMoney(f.installment) && 'Informe o valor da parcela.',
    dueDay: financed && !(Number.isInteger(day) && day >= 1 && day <= 31) && 'Use um dia de 1 a 31.',
    total: financed && !(Number.isInteger(total) && total >= 1 && total <= 120) && 'Use de 1 a 120 parcelas.',
    paid: financed && !(Number.isInteger(paid) && paid >= 0 && paid <= total) && 'Não pode passar do total.',
  }
  const input = (key: keyof typeof f, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Field label={label} {...(hint && { hint })} error={tried && (errors as Record<string, string | false>)[key]!}>{(p) => <input {...p} {...props} value={String(f[key])} onChange={(e) => set({ [key]: e.target.value })} />}</Field>
  )
  return (
    <Page title={old ? 'Editar carro' : 'Cadastrar carro'} back="#/trabalho">
      <form className="narrow" onSubmit={async (ev) => {
        ev.preventDefault()
        setTried(true)
        if (Object.values(errors).some(Boolean) || !f.trackFrom) return
        const base = { id: old?.id ?? crypto.randomUUID(), type: 'vehicle' as const, updatedAt: 0, name: f.name.trim(), plate: f.plate.trim().toUpperCase(), active: f.active, trackFrom: f.trackFrom }
        const v: Vehicle = rented
          ? { ...base, ownership: 'alugado', landlord: f.landlord.trim(), weeklyCents: parseMoney(f.weekly)!, payWeekday: Number(f.payWeekday), depositCents: parseMoney(f.deposit) ?? 0, endDate: f.endDate }
          : { ...base, ownership: 'proprio', financed, installmentCents: financed ? parseMoney(f.installment)! : 0, dueDay: financed ? day : 1, installmentsTotal: financed ? total : 0, installmentsPaid: financed ? paid : 0 }
        await repo.save(v)
        toast('Carro salvo.')
        go('/trabalho')
      }}>
        <Choice legend="O carro é" value={f.ownership} options={[['alugado', 'Alugado'], ['proprio', 'Próprio']]} onChange={(ownership) => set({ ownership })} />
        {input('name', 'Nome ou modelo', { placeholder: 'Onix 2024' })}
        {input('plate', 'Placa (opcional)', { autoCapitalize: 'characters', maxLength: 8 })}
        {rented ? <>
          {input('landlord', 'Locadora')}
          <div className="grid">{input('weekly', 'Valor por semana', { inputMode: 'decimal' })}
            <Field label="Dia do pagamento">{(p) => <select {...p} value={f.payWeekday} onChange={(e) => set({ payWeekday: e.target.value })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>}</Field></div>
          <div className="grid">{input('deposit', 'Caução (opcional)', { inputMode: 'decimal' })}{input('endDate', 'Devolução (se já tiver data)', { type: 'date' })}</div>
        </> : <>
          <Choice legend="Está financiado?" value={f.financed} options={[['sim', 'Sim'], ['nao', 'Não, quitado']]} onChange={(financed) => set({ financed })} />
          {financed && <div className="grid">{input('installment', 'Valor da parcela', { inputMode: 'decimal' })}{input('dueDay', 'Dia do vencimento', { inputMode: 'numeric' })}{input('total', 'Total de parcelas', { inputMode: 'numeric' })}{input('paid', 'Parcelas pagas antes desta data', { inputMode: 'numeric' })}</div>}
        </>}
        {input('trackFrom', 'Contar a partir de', { type: 'date', required: true }, 'O app só mostra contas a pagar desta data em diante.')}
        {old && <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => set({ active: e.target.checked })} /><span>Uso este carro hoje</span></label>}
        <div className="actions"><a className="button" href="#/trabalho">Cancelar</a><button className="primary">Salvar carro</button></div>
        {old && <Confirm trigger="Excluir carro" title="Excluir este carro?" text="Os gastos e ganhos já registrados continuam guardados. Para manter o histórico do carro, desmarque “Uso este carro hoje”." action="Excluir" onConfirm={async () => { await repo.remove(old.id); go('/trabalho') }} />}
      </form>
    </Page>
  )
}
