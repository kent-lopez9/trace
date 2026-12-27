import { NavBar, type Tab } from './components/NavBar'
import { DataProvider, useTrace } from './data/DataProvider'
import { go, useRoute } from './route'
import { Home } from './screens/Home'
import { Welcome } from './screens/Welcome'

const TABS: readonly string[] = ['home', 'history', 'insights', 'settings']

function Shell() {
  const { data } = useTrace()
  const route = useRoute()
  if (!data.onboarded) return <Welcome />

  const tab = (TABS.includes(route) ? route : 'home') as Tab
  return (
    <div className="app">
      <main className="screen">{tab === 'home' && <Home />}</main>
      <NavBar tab={tab} onTab={go} onAdd={() => go('add')} />
    </div>
  )
}

export function App() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  )
}
