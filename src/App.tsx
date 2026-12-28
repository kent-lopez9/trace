import { useEffect, useState } from 'react'
import { NavBar, type Tab } from './components/NavBar'
import { Toast } from './components/Toast'
import { SAVE_FAILED } from './copy'
import { DataProvider, useTrace } from './data/DataProvider'
import { GroupsProvider } from './data/GroupsProvider'
import type { Expense } from './domain/types'
import { go, leave, redirect, useRoute } from './route'
import { ExpenseForm } from './screens/ExpenseForm'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { Insights, type InsightsView } from './screens/Insights'
import { Settings } from './screens/Settings'
import { Welcome } from './screens/Welcome'
import { useTheme } from './theme'

const TABS: readonly string[] = ['home', 'history', 'insights', 'settings']
const TOAST_MS = 6000

function Shell() {
  const { data, deleteExpense, restoreExpense } = useTrace()
  const route = useRoute()
  // Kept here so a month stays put while one of its expenses is edited.
  const [historyMonth, setHistoryMonth] = useState<string | null>(null)
  const [insights, setInsights] = useState<InsightsView>({ kind: 'month', anchor: null })
  const [deleted, setDeleted] = useState<Expense | null>(null)
  const [undoFailed, setUndoFailed] = useState(false)

  useTheme(data.theme, !data.onboarded)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  useEffect(() => {
    if (!deleted) return
    const timer = setTimeout(() => setDeleted(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [deleted, undoFailed])

  const editing = route.startsWith('edit/')
    ? data.expenses.find((e) => e.id === route.slice('edit/'.length))
    : undefined
  const missing = route.startsWith('edit/') && !editing
  useEffect(() => {
    if (missing) redirect('history')
  }, [missing])

  if (!data.onboarded) return <Welcome />
  if (route === 'add') return <ExpenseForm onClose={leave} />
  if (editing) {
    return (
      <ExpenseForm
        key={editing.id}
        expense={editing}
        onClose={leave}
        onDelete={() => {
          if (!deleteExpense(editing.id)) return false
          setUndoFailed(false)
          setDeleted(editing)
          return true
        }}
      />
    )
  }

  const undo = () => {
    if (deleted && restoreExpense(deleted)) setDeleted(null)
    else setUndoFailed(true)
  }
  const tab = (missing ? 'history' : TABS.includes(route) ? route : 'home') as Tab
  return (
    <div className="app">
      <main className="screen">
        {tab === 'home' && <Home />}
        {tab === 'history' && <History month={historyMonth} onMonth={setHistoryMonth} />}
        {tab === 'insights' && <Insights view={insights} onView={setInsights} />}
        {tab === 'settings' && <Settings />}
      </main>
      <div aria-live="polite">
        {deleted && (
          <Toast
            message={undoFailed ? SAVE_FAILED : 'Expense deleted'}
            actionLabel="Undo"
            onAction={undo}
          />
        )}
      </div>
      <NavBar tab={tab} onTab={go} onAdd={() => go('add')} />
    </div>
  )
}

export function App() {
  return (
    <DataProvider>
      <GroupsProvider>
        <Shell />
      </GroupsProvider>
    </DataProvider>
  )
}
