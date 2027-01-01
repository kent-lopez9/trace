import { useEffect, useRef, useState } from 'react'
import { NavBar, type Tab } from './components/NavBar'
import { Toast } from './components/Toast'
import { useDoubleTap } from './components/useDoubleTap'
import { SAVE_FAILED } from './copy'
import { DataProvider, useTrace } from './data/DataProvider'
import { GroupsProvider, useGroups } from './data/GroupsProvider'
import { unitsOf } from './domain/balances'
import type { GroupExpense, Payment } from './domain/groups'
import { go, groupPlace, leave, redirect, useRoute } from './route'
import { EditGroup } from './screens/EditGroup'
import { ExpenseForm } from './screens/ExpenseForm'
import { GroupExpenseForm } from './screens/GroupExpenseForm'
import { GroupPage } from './screens/GroupPage'
import { Groups } from './screens/Groups'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { Insights, type InsightsView } from './screens/Insights'
import { NewGroup } from './screens/NewGroup'
import type { Notify } from './screens/PersonDialog'
import { PersonPage } from './screens/PersonPage'
import { Settings } from './screens/Settings'
import { isDeleted } from './screens/useGroupEdit'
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
  // The message about the last thing done, holding how to undo it where that is possible.
  const [notice, setNotice] = useState<{ message: string; undo?: () => boolean | string } | null>(null)
  const [undoProblem, setUndoProblem] = useState<string | null>(null)
  const doubleTap = useDoubleTap()
  const main = useRef<HTMLElement>(null)
  const focusTitle = useRef(false)

  useTheme(data.theme, !data.onboarded)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [notice, undoProblem])

  // Undo goes away with its message, and Delete with its group, so whoever used them continues from
  // the screen's title.
  useEffect(() => {
    if (!focusTitle.current) return
    focusTitle.current = false
    const title = main.current?.querySelector('h1')
    if (!title || document.activeElement !== document.body) return
    title.tabIndex = -1
    title.focus({ preventScroll: true })
  }, [notice])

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
      person: !group,
      people: !group,
      unknown: true,
    }[place.page]
  const person =
    place?.page === 'person' && group ? unitsOf(group).find((u) => u.id === place.unitId) : undefined
  // Someone who isn't there, or who now settles under another person's name.
  const personMissing = place?.page === 'person' && group !== undefined && !person

  useEffect(() => {
    if (missing) redirect('history')
    if (lost) redirect('groups')
    if (personMissing) redirect(`group/${group.id}`)
  }, [missing, lost, personMissing, group?.id])

  const notify: Notify = (message, undo) => {
    setUndoProblem(null)
    setNotice({ message, undo })
  }

  const deleteFromGroup = (groupId: string, shown: GroupExpense) => {
    // Undo brings back what was stored, which another tab may have changed since the form opened.
    let removed = shown
    const done = changeGroup(groupId, (latest) => {
      removed = latest.expenses.find((e) => e.id === shown.id) ?? shown
      return { ...latest, expenses: latest.expenses.filter((e) => e.id !== shown.id) }
    })
    if (done) {
      notify('Expense deleted', () =>
        changeGroup(groupId, (latest) =>
          latest.expenses.some((e) => e.id === removed.id)
            ? latest
            : { ...latest, expenses: [...latest.expenses, removed] },
        ),
      )
    }
    return done
  }

  const copied = () => notify('Copied. Paste it in a message.')

  const removePayment = (groupId: string, { id }: Payment) =>
    changeGroup(groupId, (latest) => ({
      ...latest,
      payments: latest.payments.filter((p) => p.id !== id),
    }))

  const paid = (groupId: string, payment: Payment) =>
    notify('Payment recorded', () => {
      // Changing a group that another tab deleted would bring it back.
      if (isDeleted(groupId)) return true
      return removePayment(groupId, payment)
    })

  const removeListed = (groupId: string, payment: Payment) => {
    const done = removePayment(groupId, payment)
    if (done) {
      notify('Payment removed', () =>
        changeGroup(groupId, (latest) =>
          latest.payments.some((p) => p.id === payment.id)
            ? latest
            : { ...latest, payments: [...latest.payments, payment] },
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
          notify('Expense deleted', () => restoreExpense(editing))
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
    const result = notice?.undo?.() ?? false
    if (result === true) {
      focusTitle.current = true
      setNotice(null)
    } else setUndoProblem(result || SAVE_FAILED)
  }
  const screen = missing ? 'history' : place ? 'groups' : SCREENS.includes(route) ? route : 'home'
  return (
    <div className="app" {...doubleTap}>
      <main className="screen" ref={main}>
        {screen === 'home' && <Home />}
        {screen === 'history' && <History month={historyMonth} onMonth={setHistoryMonth} />}
        {screen === 'insights' && <Insights view={insights} onView={setInsights} />}
        {screen === 'settings' && <Settings />}
        {screen === 'groups' && !group && <Groups />}
        {group && person && <PersonPage group={group} unit={person} onCopied={copied} />}
        {group && place?.page === 'people' && (
          <EditGroup
            key={group.id}
            group={group}
            onDone={notify}
            onDeleted={(message, undo) => {
              focusTitle.current = true
              notify(message, undo)
            }}
          />
        )}
        {group && !person && place?.page !== 'people' && (
          <GroupPage
            key={group.id}
            group={group}
            onPaid={(payment) => paid(group.id, payment)}
            onRemovePayment={(payment) => removeListed(group.id, payment)}
            onCopied={copied}
          />
        )}
      </main>
      <div aria-live="polite">
        {notice && (
          <Toast
            message={undoProblem ?? notice.message}
            actionLabel={notice.undo && 'Undo'}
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
