import { useEffect, useRef, useState } from 'react'
import { nearestBill, pendingBills } from '../domain/bills'
import { CATEGORIES, guessCategory, isCarCost, normalize } from '../domain/categories'
import { findDuplicate } from '../domain/duplicates'
import type { AppRecord, Entry, FuelType } from '../domain/model'
import { formatDecimal, parseDecimal, parseMoney } from '../domain/money'
import { formatDate, today } from '../domain/periods'
import { hashOf, type Draft } from '../data/repository'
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
const num = (s: string) => parseDecimal(s) || undefined
type Item = { file: File; hash: string; shared?: number }
type Touched = 'valor' | 'data' | 'pessoa' | 'forma' | 'categoria'
/** Fotos grandes são reduzidas. Se isso não ajudar ou falhar, guarda o original. */
async function compact(file: File): Promise<File> {
  if (file.type === 'application/pdf' || file.size < 400_000) return file
  const small = await shrinkImage(file, 2200).catch(() => file)
  return small.size < file.size ? new File([small], file.name.replace(/\.\w+$/, '.jpg'), { type: small.type }) : file
}

type Props = { id?: string; query: URLSearchParams }
export function EntryForm({ id, query }: Props) {
  const { repo } = useApp()
  const wanted = query.get('rascunho')
  const [draft, setDraft] = useState<Draft | null | undefined>(wanted ? undefined : null)
  useEffect(() => {
    if (wanted) void repo.drafts().then((l) => setDraft(l.find((d) => d.id === wanted) ?? null)).catch(() => setDraft(null))
  }, [repo, wanted])
  if (draft === undefined) return <Page title="Abrindo rascunho..."><p>Um instante.</p></Page>
  return <Form query={query} draft={draft} {...(id && { id })} />
}
function Form({ id, query, draft }: Props & { draft: Draft | null }) {
  const { repo, demo, toast } = useApp()
  const old = id ? repo.entries().find((e) => e.id === id) : undefined
  const vehicles = repo.vehicles().filter((v) => v.active)
  const asked = pendingBills(vehicles, repo.entries(), today(), repo.fixed()).find((b) => b.id === query.get('conta'))
  const firstKind = query.get('tipo') === 'ganho' ? 'ganho' : 'gasto'
  const drives = repo.profile()?.drives ?? true
  const [start] = useState(() => {
    const entry: Entry = old ?? {
      id: crypto.randomUUID(), type: 'entry', updatedAt: 0, kind: firstKind, amountCents: 0, date: today(), party: asked?.party ?? '', method: 'pix',
      category: asked?.category ?? query.get('categoria') ?? (firstKind === 'ganho' ? (drives ? 'uber' : 'outros-ganhos') : 'outros'),
      area: asked?.vehicleId || (asked && isCarCost(asked.category)) || (firstKind === 'ganho' && drives) || (!asked && query.get('categoria')) ? 'trabalho' : 'pessoal', reference: asked?.vehicleId ? asked.label : '', note: '', attachments: [],
      ...(asked ? asked.vehicleId && { vehicleId: asked.vehicleId } : vehicles[0] && (firstKind === 'ganho' || query.get('categoria')) ? { vehicleId: vehicles[0].id } : {}),
    }
    const fresh = {
      entry, amount: old ? decimal(old.amountCents) : asked ? decimal(asked.amountCents) : '',
      liters: old?.fuel ? formatDecimal(old.fuel.liters) : '', odometer: old?.fuel?.odometer ? formatDecimal(old.fuel.odometer) : '',
      full: old?.fuel?.full ?? true, fuelType: old?.fuel?.type ?? ('gasolina' as FuelType),
      hours: old?.work?.minutes ? formatDecimal(old.work.minutes / 60) : '', km: old?.work?.km ? formatDecimal(old.work.km) : '',
      bill: old?.billId ?? asked?.id ?? (null as string | null), dropped: [] as string[], shared: [] as number[], hashes: [] as string[], sharedOf: [] as (number | null)[],
      touched: (old ? ['valor', 'data', 'pessoa', 'forma', 'categoria'] : asked ? ['valor', 'pessoa', 'categoria'] : query.get('categoria') ? ['categoria'] : []) as Touched[],
    }
    return draft ? { ...fresh, ...(draft.fields as Partial<typeof fresh>) } : fresh
  })
  const [e, setE] = useState(start.entry)
  const [amount, setAmount] = useState(start.amount)
  const [items, setItems] = useState<Item[]>(() => (draft?.files ?? []).map((file, i) => ({ file, hash: start.hashes[i]!, ...(start.sharedOf[i] != null && { shared: start.sharedOf[i]! }) })))
  const [reading, setReading] = useState(false)
  const [notice, setNotice] = useState('')
  const [unsure, setUnsure] = useState<string[]>([])
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [liters, setLiters] = useState(start.liters)
  const [odometer, setOdometer] = useState(start.odometer)
  const [full, setFull] = useState(start.full)
  const [fuelType, setFuelType] = useState<FuelType>(start.fuelType)
  const [hours, setHours] = useState(start.hours)
  const [km, setKm] = useState(start.km)
  /** null: o app escolhe a conta mais próxima. Texto vazio: nenhuma. */
  const [billChoice, setBillChoice] = useState(start.bill)
  const [dropped, setDropped] = useState(start.dropped)
  const [dirty, setDirty] = useState(!!draft)
  const [waiting, setWaiting] = useState<number | null>(null)
  const touched = useRef(new Set<Touched>(start.touched))
  const finished = useRef(false)
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const change = (over: Partial<Entry>) => setE((x) => ({ ...x, ...over }))
  const setParty = (party: string) => setE((x) => {
    const category = touched.current.has('categoria') || x.kind !== 'gasto' ? undefined : guessCategory(party, repo.merchants())
    return { ...x, party, ...(category && { category, area: isCarCost(category) && drives ? 'trabalho' : x.area }) }
  })

  // Rascunho: guardado enquanto a pessoa preenche, para sobreviver à troca de tela e ao fechamento do cofre.
  const keep = useRef((_leaving?: boolean) => {})
  useEffect(() => {
    keep.current = (leaving) => {
      if (!dirty || finished.current || demo) return
      const fields = {
        entry: e, amount, liters, odometer, full, fuelType, hours, km, bill: billChoice, dropped, touched: [...touched.current],
        hashes: items.map((i) => i.hash), sharedOf: items.map((i) => i.shared ?? null), shared: items.flatMap((i) => i.shared ?? []),
      }
      void repo.saveDraft(e.id, fields, items.map((i) => i.file)).then(async () => {
        if (finished.current) await repo.dropDraft(e.id)
        // Avisa a tela inicial, que pode ter aberto antes de o rascunho terminar de gravar.
        if (leaving) await repo.refresh()
      }).catch(() => {})
    }
    const t = setTimeout(() => keep.current(), 400)
    return () => clearTimeout(t)
  })
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => keep.current(true), [])

  const add = async (list: File[], sharedId?: number) => {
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
    const first = !items.length && !old
    // O original serve para achar duplicatas; a versão reduzida é a que fica guardada.
    const fresh = await Promise.all(good.map(async (f): Promise<Item> => ({ hash: await hashOf(f), file: await compact(f), ...(sharedId !== undefined && { shared: sharedId }) })))
    setItems((x) => [...x, ...fresh])
    if (first) {
      // Só preenche o que a pessoa ainda não mexeu, inclusive durante a leitura.
      const open = (field: Touched) => !touched.current.has(field)
      try {
        const p = parseReceiptText((await extractText(good[0]!)).text)
        if (open('valor') && p.amountCents.value) setAmount(decimal(p.amountCents.value))
        if (open('data') && p.date.value) change({ date: p.date.value })
        if (open('forma') && p.kind === 'pix') change({ method: 'pix' })
        if (open('pessoa') && p.counterparty.value) setParty(p.counterparty.value)
        const doubts: string[] = []
        if (open('valor') && !p.amountCents.confident) doubts.push('valor')
        if (open('data') && !p.date.confident) doubts.push('data')
        if (open('pessoa') && !p.counterparty.confident) doubts.push('pessoa')
        setUnsure(doubts)
      } catch (error) {
        setUnsure((['valor', 'data', 'pessoa'] as const).filter(open))
        setNotice(messageFor(error))
      }
    }
    setReading(false)
  }
  /** Recebidos que ainda não estão em um rascunho. Cada um vira um registro. */
  const received = async () => {
    const taken = new Set((await repo.drafts()).flatMap((d) => d.fields.shared as number[]))
    return (await readShared(repo.vault)).filter((i) => !taken.has(i.id))
  }
  useEffect(() => {
    if (!query.get('recebido')) return
    let alive = true
    void received().then(([item]) => {
      if (!alive || !item) return
      setWaiting(item.id)
      void add([item.file], item.id)
    }).catch(() => setNotice('Não consegui abrir o arquivo recebido. Compartilhe de novo.'))
    return () => { alive = false }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const finish = async (sharedIds: number[]) => {
    finished.current = true
    await clearShared(sharedIds)
    await repo.dropDraft(e.id)
  }

  const cents = parseMoney(amount)
  const amountError = !cents ? 'Informe um valor maior que zero, como 25,90.' : ''
  const duplicate = findDuplicate(repo.entries(), { id: e.id, amountCents: cents, date: e.date, party: e.party })
    ?? items.map(({ hash }) => findDuplicate(repo.entries(), { id: e.id, amountCents: null, date: '', party: '', hash })).find(Boolean)
  const isFuel = e.kind === 'gasto' && e.category === 'combustivel'
  const bills = e.kind === 'gasto' ? pendingBills(vehicles, repo.entries().filter((x) => x.id !== e.id), today(), repo.fixed()).filter((b) => b.category === e.category && (!e.vehicleId || !b.vehicleId || b.vehicleId === e.vehicleId)) : []
  const bill = billChoice === null ? nearestBill(bills, e.date || today(), { party: e.party, amountCents: cents ?? 0 }) : bills.find((b) => b.id === billChoice)

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setTried(true)
    if (!cents || !e.date) return document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
    setBusy(true)
    try {
      const added = []
      for (const { file, hash } of items) added.push({ ...(await repo.addFile(file, file.name)), hash })
      const { fuel: _f, work: _w, billId: _b, ...base } = e
      // A lista atual, não a de quando a tela abriu: a sincronização pode ter trazido outro comprovante.
      const current = repo.entries().find((x) => x.id === e.id)?.attachments ?? e.attachments
      const settled = bill?.id ?? (billChoice && billChoice === old?.billId && e.category === old.category ? billChoice : undefined)
      const record: Entry = {
        ...base, amountCents: cents, party: e.party.trim(), reference: e.reference.trim(), note: e.note.trim(), attachments: [...current.filter((a) => !dropped.includes(a.id)), ...added],
        ...(settled && { billId: settled }), ...(bill?.vehicleId && { vehicleId: bill.vehicleId }),
        ...(isFuel && num(liters) && { fuel: { liters: num(liters)!, full, type: fuelType, ...(num(odometer) && { odometer: num(odometer)! }) } }),
        ...(e.kind === 'ganho' && (num(hours) || num(km)) && { work: { ...(num(hours) && { minutes: Math.round(num(hours)! * 60) }), ...(num(km) && { km: num(km)! }) } }),
      }
      const extra: AppRecord[] = []
      const party = normalize(record.party)
      if (record.kind === 'gasto' && party && guessCategory(party, repo.merchants()) !== record.category)
        extra.push({ id: `merchant:${party}`, type: 'merchant', updatedAt: 0, party, category: record.category })
      await repo.save(record, ...extra)
      await finish(items.flatMap((i) => i.shared ?? []))
      const next = query.get('recebido') ? (await received().catch(() => [])).filter((i) => i.id !== waiting) : []
      toast(next.length ? 'Registro salvo. Confira o próximo.' : old ? 'Alterações salvas.' : 'Registro salvo.')
      go(next.length ? `/novo?recebido=${next[0]!.id}` : `/registro/${record.id}`)
    } catch {
      setNotice('Não consegui salvar. Verifique o espaço livre no aparelho e tente de novo.')
      setBusy(false)
    }
  }
  const doubt = (field: string) => (unsure.includes(field) ? 'Confira: não tenho certeza da leitura.' : undefined)
  const leave = old ? `/registro/${old.id}` : '/'

  return (
    <Page title={old ? 'Editar registro' : asked ? 'Registrar pagamento' : 'Novo registro'}>
      <form className="entry-form" onSubmit={save} onChange={() => setDirty(true)}>
        <section className="capture" aria-busy={reading}>
          {items.map(({ file: f }, i) => <figure key={i}><FileView file={f} name={f.name} /><button type="button" className="link" onClick={() => { setDirty(true); setItems(items.filter((_, n) => n !== i)) }}>Remover {f.name}</button></figure>)}
          {e.attachments.filter((a) => !dropped.includes(a.id)).map((a) => <p key={a.id} className="attached"><Icon name="file" /> {a.name} <button type="button" className="link" onClick={() => { setDirty(true); setDropped([...dropped, a.id]) }}>Remover</button></p>)}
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
          <Field label="Valor" error={tried && amountError} hint={doubt('valor')}>{(p) => <input {...p} className="amount" inputMode="decimal" placeholder="0,00" value={amount} onChange={(ev) => { touched.current.add('valor'); setAmount(ev.target.value) }} />}</Field>
          <Field label={e.kind === 'ganho' ? 'De quem' : 'Para quem'} hint={doubt('pessoa')}>{(p) => <input {...p} value={e.party} onChange={(ev) => { touched.current.add('pessoa'); setParty(ev.target.value) }} list="pessoas" autoComplete="off" />}</Field>
          <datalist id="pessoas">{[...new Set(repo.entries().map((x) => x.party).filter(Boolean))].slice(0, 200).map((p) => <option key={p} value={p} />)}</datalist>
          <Field label="Referência">{(p) => <input {...p} value={e.reference} placeholder="O que foi esse pagamento?" onChange={(ev) => change({ reference: ev.target.value })} />}</Field>
          <div className="grid">
            <Field label="Data" hint={doubt('data')} error={tried && !e.date && 'Informe a data.'}>{(p) => <input {...p} type="date" required value={e.date} onChange={(ev) => { touched.current.add('data'); change({ date: ev.target.value }) }} />}</Field>
            <Field label="Forma">{(p) => <select {...p} value={e.method} onChange={(ev) => { touched.current.add('forma'); change({ method: ev.target.value as Entry['method'] }) }}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
          </div>
          {e.kind !== 'transferencia' && <Field label="Categoria">{({ id: fid }) => <CategorySelect id={fid} kind={e.kind as 'gasto' | 'ganho'} value={e.category} onChange={(category) => { touched.current.add('categoria'); change({ category }) }} />}</Field>}
          <Choice legend="Área" value={e.area} options={[['trabalho', 'Trabalho'], ['pessoal', 'Pessoal']]} onChange={(area) => change({ area })} />
          {bills.length > 0 && <Field label="Este pagamento encerra">{(p) => <select {...p} value={bill?.id ?? ''} onChange={(ev) => setBillChoice(ev.target.value)}>
            {bills.map((b) => <option key={b.id} value={b.id}>{b.label}, vencimento {formatDate(b.due)}</option>)}<option value="">Nenhuma conta</option>
          </select>}</Field>}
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
            {dirty || waiting !== null ? <Confirm className="" trigger="Cancelar" title={old ? 'Descartar as alterações?' : 'Descartar este registro?'} text={old ? 'O registro continua como estava antes.' : 'O comprovante e os dados preenchidos não serão guardados.'} action="Descartar" onConfirm={async () => { await finish([...items.flatMap((i) => i.shared ?? []), ...(waiting !== null ? [waiting] : [])]); go(leave) }} />
              : <a className="button" href={`#${leave}`}>Cancelar</a>}
            <button className="primary" disabled={busy || reading}>{busy ? 'Salvando...' : 'Salvar'}</button>
          </div>
        </section>
      </form>
    </Page>
  )
}
