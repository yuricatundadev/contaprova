import { useEffect, useRef, useState } from 'react'
import { pendingBills } from '../domain/bills'
import { CATEGORIES, guessCategory, isCarCost, normalize } from '../domain/categories'
import { findDuplicate } from '../domain/duplicates'
import type { AppRecord, Entry, FuelType } from '../domain/model'
import { parseMoney } from '../domain/money'
import { formatDate, today } from '../domain/periods'
import { hashOf } from '../data/repository'
import { assertAccepted, extractText } from '../receipts/extractText'
import { parseReceiptText } from '../receipts/parseReceiptText'
import { shrinkImage } from '../receipts/image'
import { clearShared, readShared } from '../share/inbox'
import { useApp } from './context'
import { CategorySelect, Choice, Confirm, Field, go, Icon, Page } from './common'
import { METHODS } from './EntryDetail'
import { FileView } from './FileView'
import { messageFor } from './messages'

const decimal = (cents: number) => (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })
const num = (s: string) => Number(s.replaceAll('.', '').replace(',', '.')) || undefined
/** Fotos grandes são reduzidas. Se isso não ajudar ou falhar, guarda o original. */
async function compact(file: File): Promise<File> {
  if (file.type === 'application/pdf' || file.size < 400_000) return file
  const small = await shrinkImage(file, 2200).catch(() => file)
  return small.size < file.size ? new File([small], file.name.replace(/\.\w+$/, '.jpg'), { type: small.type }) : file
}

export function EntryForm({ id, query }: { id?: string; query: URLSearchParams }) {
  const { repo, toast } = useApp()
  const old = id ? repo.entries().find((e) => e.id === id) : undefined
  const vehicles = repo.vehicles().filter((v) => v.active)
  const bill = pendingBills(vehicles, repo.entries(), today()).find((b) => b.id === query.get('conta'))
  const firstKind = query.get('tipo') === 'ganho' ? 'ganho' : 'gasto'
  const drives = repo.profile()?.drives ?? true
  const [e, setE] = useState<Entry>(() => old ?? {
    id: crypto.randomUUID(), type: 'entry', updatedAt: 0, kind: firstKind, amountCents: 0, date: today(), party: bill?.party ?? '', method: 'pix',
    category: bill?.category ?? query.get('categoria') ?? (firstKind === 'ganho' ? (drives ? 'uber' : 'outros-ganhos') : 'outros'),
    area: bill || (firstKind === 'ganho' && drives) || query.get('categoria') ? 'trabalho' : 'pessoal', reference: bill?.label ?? '', note: '', attachments: [],
    ...(bill ? { billId: bill.id, vehicleId: bill.vehicleId } : vehicles[0] && (firstKind === 'ganho' || query.get('categoria')) ? { vehicleId: vehicles[0].id } : {}),
  })
  const [amount, setAmount] = useState(old ? decimal(old.amountCents) : bill ? decimal(bill.amountCents) : '')
  const [files, setFiles] = useState<File[]>([])
  const [hashes, setHashes] = useState<string[]>([])
  const [reading, setReading] = useState(false)
  const [notice, setNotice] = useState('')
  const [unsure, setUnsure] = useState<string[]>([])
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [manualCategory, setManualCategory] = useState(!!old || !!bill || !!query.get('categoria'))
  const [liters, setLiters] = useState(old?.fuel ? String(old.fuel.liters).replace('.', ',') : '')
  const [odometer, setOdometer] = useState(old?.fuel?.odometer ? String(old.fuel.odometer) : '')
  const [full, setFull] = useState(old?.fuel?.full ?? true)
  const [fuelType, setFuelType] = useState<FuelType>(old?.fuel?.type ?? 'gasolina')
  const [hours, setHours] = useState(old?.work?.minutes ? String(old.work.minutes / 60).replace('.', ',') : '')
  const [km, setKm] = useState(old?.work?.km ? String(old.work.km) : '')
  const shared = useRef<number[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const change = (over: Partial<Entry>) => setE((x) => ({ ...x, ...over }))
  const setParty = (party: string, base?: Partial<Entry>) => {
    const category = manualCategory || e.kind !== 'gasto' ? undefined : guessCategory(party, repo.merchants())
    change({ ...base, party, ...(category && { category, area: isCarCost(category) && drives ? 'trabalho' : e.area }) })
  }

  const add = async (list: File[]) => {
    setNotice('')
    const good: File[] = []
    for (const f of list) {
      try {
        assertAccepted(f)
        good.push(f)
      } catch (error) {
        setNotice(messageFor(error))
      }
    }
    if (!good.length) return
    setReading(true)
    const first = !files.length && !old?.attachments.length
    // O original serve para achar duplicatas; a versão reduzida é a que fica guardada.
    const originals = await Promise.all(good.map(hashOf))
    const kept = await Promise.all(good.map(compact))
    setFiles((x) => [...x, ...kept])
    setHashes((x) => [...x, ...originals])
    if (first) {
      try {
        const p = parseReceiptText((await extractText(good[0]!)).text)
        const doubts: string[] = []
        if (!amount && p.amountCents.value) setAmount(decimal(p.amountCents.value))
        if (!amount && !p.amountCents.confident) doubts.push('valor')
        if (!p.date.confident) doubts.push('data')
        if (!p.counterparty.confident) doubts.push('pessoa')
        setUnsure(doubts)
        setParty(e.party || p.counterparty.value || '', { ...(p.date.value && { date: p.date.value }), ...(p.kind === 'pix' && { method: 'pix' as const }) })
      } catch (error) {
        setUnsure(['valor', 'data', 'pessoa'])
        setNotice(messageFor(error))
      }
    }
    setReading(false)
  }
  useEffect(() => {
    if (query.get('recebido') !== '1') return
    let alive = true
    void readShared(repo.vault).then((items) => {
      if (!alive || !items.length) return
      shared.current = items.map((i) => i.id)
      void add(items.map((i) => i.file))
    }).catch(() => setNotice('Não consegui abrir o arquivo recebido. Compartilhe de novo.'))
    return () => { alive = false }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const cents = parseMoney(amount)
  const amountError = !cents ? 'Informe um valor maior que zero, como 25,90.' : ''
  const duplicate = findDuplicate(repo.entries(), { id: e.id, amountCents: cents, date: e.date, party: e.party })
    ?? hashes.map((hash) => findDuplicate(repo.entries(), { id: e.id, amountCents: null, date: '', party: '', hash })).find(Boolean)
  const isFuel = e.kind === 'gasto' && e.category === 'combustivel'
  const dirty = files.length > 0 || (!old && !!amount && !bill)

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setTried(true)
    if (!cents || !e.date) return document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
    setBusy(true)
    try {
      const added = []
      for (const [i, f] of files.entries()) added.push({ ...(await repo.addFile(f, f.name)), hash: hashes[i]! })
      const { fuel: _f, work: _w, ...base } = e
      const record: Entry = {
        ...base, amountCents: cents, party: e.party.trim(), reference: e.reference.trim(), note: e.note.trim(), attachments: [...e.attachments, ...added],
        ...(isFuel && num(liters) && { fuel: { liters: num(liters)!, full, type: fuelType, ...(num(odometer) && { odometer: num(odometer)! }) } }),
        ...(e.kind === 'ganho' && (num(hours) || num(km)) && { work: { ...(num(hours) && { minutes: Math.round(num(hours)! * 60) }), ...(num(km) && { km: num(km)! }) } }),
      }
      const extra: AppRecord[] = []
      const party = normalize(record.party)
      if (record.kind === 'gasto' && party && guessCategory(party, repo.merchants()) !== record.category)
        extra.push({ id: `merchant:${party}`, type: 'merchant', updatedAt: 0, party, category: record.category })
      await repo.save(record, ...extra)
      await clearShared(shared.current)
      toast(old ? 'Alterações salvas.' : 'Registro salvo.')
      go(`/registro/${record.id}`)
    } catch {
      setNotice('Não consegui salvar. Verifique o espaço livre no aparelho e tente de novo.')
      setBusy(false)
    }
  }
  const doubt = (field: string) => (unsure.includes(field) ? 'Confira: não tenho certeza da leitura.' : undefined)
  const leave = old ? `/registro/${old.id}` : '/'

  return (
    <Page title={old ? 'Editar registro' : bill ? 'Registrar pagamento' : 'Novo registro'}>
      <form className="entry-form" onSubmit={save}>
        <section className="capture" aria-busy={reading}>
          {files.map((f, i) => <figure key={i}><FileView file={f} name={f.name} /><button type="button" className="link" onClick={() => { setFiles(files.filter((_, n) => n !== i)); setHashes(hashes.filter((_, n) => n !== i)) }}>Remover {f.name}</button></figure>)}
          {e.attachments.map((a) => <p key={a.id} className="attached"><Icon name="file" /> {a.name} <button type="button" className="link" onClick={() => change({ attachments: e.attachments.filter((x) => x.id !== a.id) })}>Remover</button></p>)}
          {reading && <p role="status" className="reading">Lendo o comprovante neste aparelho...</p>}
          {notice && <p className="notice" role="alert">{notice}</p>}
          <div className="capture-buttons">
            <button type="button" onClick={() => camera.current?.click()}><Icon name="camera" /> Tirar foto</button>
            <button type="button" onClick={() => picker.current?.click()}><Icon name="file" /> Escolher arquivo</button>
          </div>
          <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={(ev) => { void add([...(ev.target.files ?? [])]); ev.target.value = '' }} />
          <input ref={picker} hidden type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" data-testid="arquivo" onChange={(ev) => { void add([...(ev.target.files ?? [])]); ev.target.value = '' }} />
        </section>
        <section className="fields">
          <Choice legend="Tipo" value={e.kind} options={[['gasto', 'Gasto'], ['ganho', 'Ganho'], ['transferencia', 'Transferência']]} onChange={(kind) => {
            const fits = CATEGORIES.find((c) => c.id === e.category)?.kind === kind
            change({ kind, ...(!fits && { category: kind === 'ganho' ? (drives ? 'uber' : 'outros-ganhos') : 'outros' }) })
          }} />
          {e.kind === 'transferencia' && <p className="hint">Só entre contas suas. Não entra em ganhos nem em gastos. Pix para outra pessoa é gasto.</p>}
          <Field label="Valor" error={tried && amountError} hint={doubt('valor')}>{(p) => <input {...p} className="amount" inputMode="decimal" placeholder="0,00" value={amount} onChange={(ev) => setAmount(ev.target.value)} />}</Field>
          <Field label={e.kind === 'ganho' ? 'De quem' : 'Para quem'} hint={doubt('pessoa')}>{(p) => <input {...p} value={e.party} onChange={(ev) => setParty(ev.target.value)} list="pessoas" autoComplete="off" />}</Field>
          <datalist id="pessoas">{[...new Set(repo.entries().map((x) => x.party).filter(Boolean))].slice(0, 200).map((p) => <option key={p} value={p} />)}</datalist>
          <Field label="Referência">{(p) => <input {...p} value={e.reference} placeholder="O que foi esse pagamento?" onChange={(ev) => change({ reference: ev.target.value })} />}</Field>
          <div className="grid">
            <Field label="Data" hint={doubt('data')} error={tried && !e.date && 'Informe a data.'}>{(p) => <input {...p} type="date" required value={e.date} onChange={(ev) => change({ date: ev.target.value })} />}</Field>
            <Field label="Forma">{(p) => <select {...p} value={e.method} onChange={(ev) => change({ method: ev.target.value as Entry['method'] })}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
          </div>
          {e.kind !== 'transferencia' && <Field label="Categoria">{({ id: fid }) => <CategorySelect id={fid} kind={e.kind as 'gasto' | 'ganho'} value={e.category} onChange={(category) => { setManualCategory(true); change({ category }) }} />}</Field>}
          <Choice legend="Área" value={e.area} options={[['trabalho', 'Trabalho'], ['pessoal', 'Pessoal']]} onChange={(area) => change({ area })} />
          {isFuel && <div className="grid">
            <Field label="Litros">{(p) => <input {...p} inputMode="decimal" value={liters} onChange={(ev) => setLiters(ev.target.value)} />}</Field>
            <Field label="Quilometragem do painel">{(p) => <input {...p} inputMode="numeric" value={odometer} onChange={(ev) => setOdometer(ev.target.value)} />}</Field>
            <Field label="Combustível">{(p) => <select {...p} value={fuelType} onChange={(ev) => setFuelType(ev.target.value as FuelType)}><option value="gasolina">Gasolina</option><option value="etanol">Etanol</option><option value="diesel">Diesel</option><option value="gnv">GNV</option></select>}</Field>
            <label className="check"><input type="checkbox" checked={full} onChange={(ev) => setFull(ev.target.checked)} /><span>Enchi o tanque</span></label>
          </div>}
          {e.kind === 'ganho' && drives && <div className="grid">
            <Field label="Horas trabalhadas">{(p) => <input {...p} inputMode="decimal" value={hours} onChange={(ev) => setHours(ev.target.value)} />}</Field>
            <Field label="Quilômetros rodados">{(p) => <input {...p} inputMode="numeric" value={km} onChange={(ev) => setKm(ev.target.value)} />}</Field>
          </div>}
          {vehicles.length > 0 && e.area === 'trabalho' && <Field label="Carro">{(p) => <select {...p} value={e.vehicleId ?? ''} onChange={(ev) => {
            const { vehicleId: _v, ...rest } = e
            setE(ev.target.value ? { ...rest, vehicleId: ev.target.value } : rest)
          }}><option value="">Nenhum</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>}</Field>}
          <Field label="Observação">{(p) => <textarea {...p} rows={2} value={e.note} onChange={(ev) => change({ note: ev.target.value })} />}</Field>
          {duplicate && <p className="notice" role="status">Parece repetido: já existe um registro de {duplicate.party || 'mesmo arquivo'} em {formatDate(duplicate.date)}. Você pode salvar mesmo assim.</p>}
          <div className="actions sticky">
            {dirty ? <Confirm className="" trigger="Cancelar" title="Descartar este registro?" text="O comprovante e os dados preenchidos não serão guardados." action="Descartar" onConfirm={async () => { await clearShared(shared.current); go(leave) }} />
              : <a className="button" href={`#${leave}`}>Cancelar</a>}
            <button className="primary" disabled={busy || reading}>{busy ? 'Salvando...' : 'Salvar'}</button>
          </div>
        </section>
      </form>
    </Page>
  )
}
