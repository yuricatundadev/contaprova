import { useEffect, useState } from 'react'
import { categoryName } from '../domain/categories'
import { formatDate } from '../domain/periods'
import type { Attachment } from '../domain/model'
import { shareFiles, summaryOf } from '../share/output'
import { useApp, useRepo } from './context'
import { Confirm, Empty, go, Icon, Money, Page } from './common'
import { FileView } from './FileView'

export const METHODS = [['pix', 'Pix'], ['debito', 'Débito'], ['credito', 'Crédito'], ['dinheiro', 'Dinheiro'], ['boleto', 'Boleto'], ['transferencia', 'Transferência']] as const
const TITLE = { gasto: 'Gasto', ganho: 'Ganho', transferencia: 'Transferência' }

export function EntryDetail({ id }: { id: string }) {
  const { store, connect, toast } = useApp()
  const repo = useRepo()
  const e = repo.entries().find((x) => x.id === id)
  const [files, setFiles] = useState<{ a: Attachment; blob: Blob | null }[] | null>(null)
  const [withText, setWithText] = useState(true)
  const load = async (from = store) => {
    const out = []
    for (const a of e?.attachments ?? []) out.push({ a, blob: await repo.readFile(a, from).catch(() => null) })
    setFiles(out)
  }
  const version = e?.updatedAt
  // oxlint-disable-next-line react-hooks/exhaustive-deps, react/set-state-in-effect
  useEffect(() => { void load() }, [id, version])
  if (!e) return <Page title="Registro" back="#/buscar"><Empty title="Este registro não existe mais"><a className="button" href="#/buscar">Buscar outros</a></Empty></Page>
  const ready = (files ?? []).filter((f) => f.blob)
  const vehicle = repo.vehicles().find((v) => v.id === e.vehicleId)
  const share = async () => {
    const list = ready.map((f) => new File([f.blob!], f.a.name, { type: f.a.mime }))
    if ((await shareFiles(list, withText ? summaryOf(e) : undefined)) === 'downloaded') toast('Comprovante baixado.')
  }
  const rows: [string, React.ReactNode][] = [
    ['Data', formatDate(e.date)], ['Categoria', categoryName(e.category)], ['Área', e.area === 'trabalho' ? 'Trabalho' : 'Pessoal'],
    ['Forma', METHODS.find(([m]) => m === e.method)?.[1]], ['Referência', e.reference], ['Observação', e.note], ['Carro', vehicle?.name],
    ['Abastecimento', e.fuel && `${e.fuel.liters.toLocaleString('pt-BR')} litros de ${e.fuel.type}${e.fuel.odometer ? `, ${e.fuel.odometer.toLocaleString('pt-BR')} km` : ''}`],
    ['Jornada', e.work && [e.work.minutes && `${(e.work.minutes / 60).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} horas`, e.work.km && `${e.work.km.toLocaleString('pt-BR')} km`].filter(Boolean).join(', ')],
  ]
  return (
    <Page title={TITLE[e.kind]} back="#/buscar" action={<a className="button" href={`#/editar/${e.id}`}>Editar</a>}>
      <div className="detail">
        <article className="slip" data-area={e.area}>
          <strong>{e.party || categoryName(e.category)}</strong>
          <b><Money cents={e.amountCents} /></b>
          <dl>{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </article>
        <section className="proofs">
          {files?.map(({ a, blob }) => (blob ? <FileView key={a.id} file={blob} name={a.name} /> : (
            <p key={a.id} className="notice">Este comprovante está no seu Drive. <button className="link" onClick={async () => { try { await load(await connect()) } catch { toast('Não consegui conectar ao Google.') } }}>Buscar no Drive</button></p>
          )))}
          {!e.attachments.length && <Empty title="Sem comprovante"><a className="button" href={`#/editar/${e.id}`}>Anexar</a></Empty>}
        </section>
      </div>
      {ready.length > 0 && <div className="actions sticky">
        <button className="primary" onClick={share}><Icon name="share" /> Compartilhar comprovante</button>
        <label className="check"><input type="checkbox" checked={withText} onChange={(ev) => setWithText(ev.target.checked)} /><span>Incluir valor, data e referência</span></label>
      </div>}
      <Confirm trigger="Excluir registro" title="Excluir este registro?" text="O registro e o comprovante serão apagados deste aparelho e do seu Google Drive. Não dá para desfazer." action="Excluir"
        onConfirm={async () => { await repo.remove(e.id); toast('Registro excluído.'); go('/buscar') }} />
    </Page>
  )
}
