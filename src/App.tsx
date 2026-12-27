import { NavBar, type Tab } from './components/NavBar'
import { go, useRoute } from './route'

const TABS: readonly string[] = ['home', 'history', 'insights', 'settings']

export function App() {
  const route = useRoute()
  const tab = (TABS.includes(route) ? route : 'home') as Tab
  return (
    <div className="app">
      <main className="screen" />
      <NavBar tab={tab} onTab={go} onAdd={() => go('add')} />
    </div>
  )
}
