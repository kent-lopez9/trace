import { useEffect, useState } from 'react'
import { NavBar, type Tab } from './components/NavBar'
import { Toast } from './components/Toast'
import { SAVE_FAILED } from './copy'
import { DataProvider, useTrace } from './data/DataProvider'
import { GroupsProvider, useGroups } from './data/GroupsProvider'
import type { GroupExpense } from './domain/groups'
import { go, groupPlace, leave, redirect, useRoute } from './route'
import { ExpenseForm } from './screens/ExpenseForm'
import { GroupExpenseForm } from './screens/GroupExpenseForm'
import { GroupPage } from './screens/GroupPage'
import { Groups } from './screens/Groups'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { Insights, type InsightsView } from './screens/Insights'
import { NewGroup } from './screens/NewGroup'
import { Settings } from './screens/Settings'
import { Welcome } from './screens/Welcome'
import { useTheme } from './theme'

const SCREENS: readonly string[] = ['home', 'history', 'insights', 'settings']
const TOAST_MS = 6000

/**
 * The last value seen at this address. A form stays open with it when another tab deletes what it
 * is about, so nothing typed is lost.
 */
function useKept<T>(route: string, value: T | undefined): T | undefined {
  const [kept, setKept] = useState({ route, value })
  if (kept.route !== route || (value !== undefined && value !== kept.value)) {
    setKept({ route, value })
    return value
  }
  return kept.value
}

function Shell() {
  const { data, deleteExpense, restoreExpense } = useTrace()
  const { state: groupsState, groups, changeGroup } = useGroups()
  const route = useRoute()
  // Kept here so a month stays put while one of its expenses is edited.
  const [historyMonth, setHistoryMonth] = useState<string | null>(null)
  const [insights, setInsights] = useState<InsightsView>({ kind: 'month', anchor: null })
  // The Undo message for the last expense deleted, holding how to bring it back.
  const [deleted, setDeleted] = useState<{ restore: () => boolean } | null>(null)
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

  const place = groupPlace(route)
  const group = place && 'groupId' in place ? groups.find((g) => g.id === place.groupId) : undefined
  const formGroup = useKept(route, group)
  const formExpense = useKept(
    route,
    place?.page === 'edit' ? group?.expenses.find((e) => e.id === place.expenseId) : undefined,
  )
  const lost =
    place !== null &&
    {
      list: false,
      new: groupsState !== 'ok',
      group: !group,
      add: !formGroup,
      edit: !formGroup || !formExpense,
      unknown: true,
    }[place.page]

  useEffect(() => {
    if (missing) redirect('history')
    if (lost) redirect('groups')
  }, [missing, lost])

  const offerUndo = (restore: () => boolean) => {
    setUndoFailed(false)
    setDeleted({ restore })
  }

  const deleteFromGroup = (groupId: string, shown: GroupExpense) => {
    // Undo brings back what was stored, which another tab may have changed since the form opened.
    let removed = shown
    const done = changeGroup(groupId, (latest) => {
      removed = latest.expenses.find((e) => e.id === shown.id) ?? shown
      return { ...latest, expenses: latest.expenses.filter((e) => e.id !== shown.id) }
    })
    if (done) {
      offerUndo(() =>
        changeGroup(groupId, (latest) =>
          latest.expenses.some((e) => e.id === removed.id)
            ? latest
            : { ...latest, expenses: [...latest.expenses, removed] },
        ),
      )
    }
    return done
  }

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
          offerUndo(() => restoreExpense(editing))
          return true
        }}
      />
    )
  }
  if (place?.page === 'new' && !lost) return <NewGroup />
  if ((place?.page === 'add' || place?.page === 'edit') && formGroup && !lost) {
    return (
      <GroupExpenseForm
        key={route}
        group={formGroup}
        expense={formExpense}
        onClose={() => leave(`group/${place.groupId}`)}
        onDelete={formExpense && (() => deleteFromGroup(place.groupId, formExpense))}
      />
    )
  }

  const undo = () => {
    if (deleted?.restore()) setDeleted(null)
    else setUndoFailed(true)
  }
  const screen = missing ? 'history' : place ? 'groups' : SCREENS.includes(route) ? route : 'home'
  return (
    <div className="app">
      <main className="screen">
        {screen === 'home' && <Home />}
        {screen === 'history' && <History month={historyMonth} onMonth={setHistoryMonth} />}
        {screen === 'insights' && <Insights view={insights} onView={setInsights} />}
        {screen === 'settings' && <Settings />}
        {screen === 'groups' && (group ? <GroupPage group={group} /> : <Groups />)}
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
      <NavBar
        tab={screen === 'settings' ? null : (screen as Tab)}
        addLabel={group ? 'Add group expense' : 'Add expense'}
        onTab={go}
        onAdd={() => go(group ? `group/${group.id}/add` : 'add')}
      />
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
