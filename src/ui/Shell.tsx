import { connectByRedirect, useApp, useRepo } from './context'
import { Icon, type IconName, type useRoute } from './common'
import { messageFor } from './messages'
import { Home } from './Home'
import { Search } from './Search'
import { EntryForm } from './EntryForm'
import { EntryDetail } from './EntryDetail'
import { Reports } from './Reports'
import { Work } from './Work'
import { VehicleForm } from './VehicleForm'
import { FixedCostForm, NeedsPage, RoutineForm } from './Needs'
import { Admin, More, ReviewPage } from './More'
import { Legal } from './Legal'

export function Shell({ route }: { route: ReturnType<typeof useRoute> }) {
  const { demo, leave, status } = useApp()
  const repo = useRepo()
  const drives = repo.profile()?.drives ?? true
  const tabs: (readonly [string, string, IconName])[] = [
    ['', 'Início', 'home'], ['relatorios', 'Relatórios', 'chart'], ['novo', 'Adicionar', 'plus'],
    drives ? ['trabalho', 'Trabalho', 'car'] : ['buscar', 'Buscar', 'search'], ['mais', 'Mais', 'menu'],
  ]
  const id = decodeURIComponent(route.id)
  const pages: Record<string, () => React.ReactNode> = {
    '': () => <Home received={route.query.get('recebido')} />,
    buscar: () => <Search />,
    novo: () => <EntryForm key={route.key} query={route.query} />,
    editar: () => <EntryForm key={route.key} id={id} query={route.query} />,
    registro: () => <EntryDetail key={id} id={id} />,
    relatorios: () => <Reports />,
    trabalho: () => <Work />,
    carro: () => <VehicleForm key={id} id={id} />,
    quanto: () => <NeedsPage />,
    rotina: () => <RoutineForm />,
    'conta-fixa': () => <FixedCostForm key={id} id={id} />,
    mais: () => <More />,
    avaliar: () => <ReviewPage />,
    painel: () => <Admin />,
    privacidade: () => <Legal kind="privacidade" back="#/mais" />,
    termos: () => <Legal kind="termos" back="#/mais" />,
  }
  return (
    <div className="shell">
      <nav className="tabs" aria-label="Principal">
        <p className="brand"><img src="/icone.svg" alt="" width="30" height="30" /> Contaprova</p>
        {tabs.map(([path, label, icon]) => (
          <a key={path} href={`#/${path}`} className={path === 'novo' ? 'add' : undefined} aria-current={route.name === path ? 'page' : undefined}><Icon name={icon} /><span>{label}</span></a>
        ))}
      </nav>
      <div className="content">
        {demo && <p className="banner">Demonstração com dados inventados. Nada fica salvo. <button className="link" onClick={leave}>Sair da demonstração</button></p>}
        {!demo && !!status.error && <p className="banner" role="alert">{messageFor(status.error)}{(status.error as { code?: string }).code === 'popup-blocked' && <> <button className="link" onClick={connectByRedirect}>Conectar sem abrir janela</button></>}</p>}
        {(pages[route.name] ?? pages['']!)()}
      </div>
    </div>
  )
}
