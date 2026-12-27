import { useState } from 'react'
import type { Area, Entry, EntryKind } from '../domain/model'
import { search } from '../domain/search'
import { mergeToPdf, shareFiles, summaryOf } from '../share/output'
import { useApp, useRepo } from './context'
import { CategorySelect, Empty, EntryRow, Page } from './common'

const STEP = 60
export function Search() {
  const { store, toast } = useApp()
  const repo = useRepo()
  const [text, setText] = useState('')
  const [kind, setKind] = useState<EntryKind | ''>('')
  const [area, setArea] = useState<Area | ''>('')
  const [category, setCategory] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [limit, setLimit] = useState(STEP)
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [busy, setBusy] = useState(false)
  const all = repo.entries()
  const found = search(all, { text, category, from, to, ...(kind && { kind }), ...(area && { area }) })
  const filters = [kind, area, category, from, to].filter(Boolean).length
  const chosen = found.filter((e) => picked?.has(e.id))
  const toggle = (e: Entry) => setPicked((s) => {
    const next = new Set(s)
    if (!next.delete(e.id)) next.add(e.id)
    return next
  })
  const shareAll = async () => {
    setBusy(true)
    try {
      const files: Blob[] = []
      let missing = 0
      for (const a of chosen.flatMap((e) => e.attachments)) {
        const f = await repo.readFile(a, store)
        if (f) files.push(f)
        else missing++
      }
      if (!files.length) return toast(missing ? 'Os comprovantes estão no Drive. Sincronize e tente de novo.' : 'Os registros escolhidos não têm comprovante.')
      const result = await shareFiles([await mergeToPdf(files, 'comprovantes.pdf')], chosen.map(summaryOf).join('\n\n'))
      if (missing) toast(`${missing} comprovante(s) ficaram de fora porque ainda estão no Drive.`)
      else if (result === 'downloaded') toast('PDF baixado.')
      if (result !== 'cancelled') setPicked(null)
    } catch {
      toast('Não consegui juntar esses comprovantes. Compartilhe um por vez.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Page title="Buscar">
      <input type="search" aria-label="Buscar" placeholder="Nome, referência, valor ou mês" value={text} onChange={(e) => { setText(e.target.value); setLimit(STEP) }} />
      <details className="filters" open={filters > 0 || undefined}>
        <summary>Filtros{filters ? ` (${filters})` : ''}</summary>
        <div className="grid">
          <select aria-label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as EntryKind | '')}><option value="">Todos os tipos</option><option value="gasto">Gastos</option><option value="ganho">Ganhos</option><option value="transferencia">Transferências</option></select>
          <select aria-label="Área" value={area} onChange={(e) => setArea(e.target.value as Area | '')}><option value="">Trabalho e pessoal</option><option value="trabalho">Trabalho</option><option value="pessoal">Pessoal</option></select>
          <CategorySelect aria-label="Categoria" all="Todas as categorias" value={category} onChange={setCategory} />
          <label>De <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>Até <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          {filters > 0 && <button onClick={() => { setKind(''); setArea(''); setCategory(''); setFrom(''); setTo('') }}>Limpar filtros</button>}
        </div>
      </details>
      <div className="list-head">
        <p role="status">{found.length} {found.length === 1 ? 'registro' : 'registros'}</p>
        {found.length > 0 && <button className="link" onClick={() => setPicked(picked ? null : new Set())}>{picked ? 'Cancelar seleção' : 'Selecionar vários'}</button>}
      </div>
      {picked && <div className="selection"><button className="primary" disabled={!chosen.length || busy} onClick={shareAll}>{busy ? 'Juntando...' : `Compartilhar ${chosen.length} em um PDF`}</button></div>}
      {found.length ? <ul className="list">{found.slice(0, limit).map((e) => <EntryRow key={e.id} entry={e} {...(picked && { selected: picked.has(e.id), onSelect: () => toggle(e) })} />)}</ul>
        : <Empty title={all.length ? 'Nada encontrado' : 'Ainda não há registros'}><p>{all.length ? 'Tente menos palavras ou limpe os filtros.' : 'Seus comprovantes aparecem aqui assim que você guardar o primeiro.'}</p></Empty>}
      {found.length > limit && <button onClick={() => setLimit(limit + STEP)}>Mostrar mais</button>}
    </Page>
  )
}
