import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { CATEGORIES, categoryName } from '../domain/categories'
import type { Entry } from '../domain/model'
import { formatMoney } from '../domain/money'
import { formatDate } from '../domain/periods'

const PATHS = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', chart: 'M5 20V10m7 10V4m7 16v-7', plus: 'M12 5v14M5 12h14', car: 'M4 16v-4l2-6h12l2 6v4zm0 0v3m16-3v3M4 12h16',
  menu: 'M4 7h16M4 12h16M4 17h16', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm5-2 4 4', share: 'M12 15V4m0 0L8 8m4-4 4 4M5 13v7h14v-7',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', sync: 'M5 12a7 7 0 0 1 12-5l2 2m0-5v5h-5M19 12a7 7 0 0 1-12 5l-2-2m0 5v-5h5', camera: 'M4 8h4l2-3h4l2 3h4v11H4zm8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  file: 'M7 3h7l4 4v14H7zm7 0v4h4', lock: 'M6 11h12v9H6zm3 0V8a3 3 0 0 1 6 0v3', close: 'M6 6l12 12M18 6 6 18',
}
export type IconName = keyof typeof PATHS
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>

export const Field = ({ label, hint, error, children }: { label: string; hint?: string; error?: string | false; children: (id: { id: string; 'aria-describedby': string; 'aria-invalid': boolean }) => ReactNode }) => {
  const id = useId()
  return (
    <div className="field" data-hint={hint ? '' : undefined}>
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-describedby': `${id}-d`, 'aria-invalid': !!error })}
      <p id={`${id}-d`} className={error ? 'error' : 'hint'}>{error || hint}</p>
    </div>
  )
}
export function Choice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: readonly (readonly [T, string])[]; onChange(v: T): void }) {
  const name = useId()
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {options.map(([v, label]) => (
        <label key={v}><input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} /><span>{label}</span></label>
      ))}
    </fieldset>
  )
}
export const CategorySelect = ({ kind, value, onChange, all, ...rest }: { kind?: 'gasto' | 'ganho'; value: string; onChange(v: string): void; all?: string; id?: string; 'aria-label'?: string }) => (
  <select {...rest} value={value} onChange={(e) => onChange(e.target.value)}>
    {all && <option value="">{all}</option>}
    {CATEGORIES.filter((c) => !kind || c.kind === kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
  </select>
)
export const Money = ({ cents, sign }: { cents: number; sign?: boolean }) => <span className="money">{sign && cents > 0 ? '+ ' : ''}{formatMoney(cents)}</span>

const subtitle = (e: Entry) => {
  if (e.kind === 'transferencia') return 'Transferência entre contas'
  const name = categoryName(e.category)
  return e.party === name ? 'Ganho do dia' : name
}
export const EntryRow = ({ entry: e, selected, onSelect }: { entry: Entry; selected?: boolean; onSelect?(): void }) => {
  const body = (
    <>
      <span className="row-main"><strong>{e.party || categoryName(e.category)}</strong><small>{e.reference || subtitle(e)}</small></span>
      <span className="row-side"><Money cents={e.kind === 'gasto' ? -e.amountCents : e.amountCents} sign={e.kind === 'ganho'} /><small>{formatDate(e.date).slice(0, 5)}{e.attachments.length ? ', com comprovante' : ''}</small></span>
    </>
  )
  return (
    <li className="entry" data-area={e.area}>
      {onSelect
        ? <label><input type="checkbox" checked={!!selected} onChange={onSelect} />{body}</label>
        : <a href={`#/registro/${e.id}`}>{body}</a>}
    </li>
  )
}
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h3>{title}</h3>{children}</div>
export const Page = ({ title, back, action, children }: { title: string; back?: string; action?: ReactNode; children: ReactNode }) => {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = `${title}, Contaprova`
    ref.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [title])
  return (
    <main className="page">
      <header className="page-head">
        {back && <a className="round" href={back} aria-label="Voltar"><Icon name="back" /></a>}
        <h1 ref={ref} tabIndex={-1}>{title}</h1>
        {action}
      </header>
      {children}
    </main>
  )
}
/** Pergunta antes de apagar algo. O foco volta para o botão ao fechar. */
export function Confirm({ trigger, title, text, action, onConfirm, className = 'danger' }: { trigger: string; title: string; text: string; action: string; onConfirm(): Promise<void> | void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const id = useId()
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>{trigger}</button>
      <dialog ref={ref} aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        <p>{text}</p>
        <div className="actions">
          <button type="button" autoFocus onClick={() => ref.current?.close()}>Cancelar</button>
          <button type="button" className="danger" disabled={busy} onClick={async () => {
            setBusy(true)
            try { await onConfirm() } finally { setBusy(false); ref.current?.close() }
          }}>{action}</button>
        </div>
      </dialog>
    </>
  )
}
export function useRoute() {
  const read = () => {
    const [path = '', query = ''] = location.hash.replace(/^#/, '').split('?')
    const [, name = '', id = ''] = path.split('/')
    return { name, id, query: new URLSearchParams(query), key: location.hash }
  }
  const [route, set] = useState(read)
  useEffect(() => {
    const on = () => set(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
export const go = (path: string) => { location.hash = path }
