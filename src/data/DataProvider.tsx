import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { monthOf, toDateKey } from '../domain/dates'
import type { AppData, Expense } from '../domain/types'
import { Recovery } from '../screens/Recovery'
import { emptyData, loadData, readStored, saveData, STORAGE_KEY, type LoadResult } from './storage'

/** Every action returns false when the change could not be saved. */
interface Actions {
  saveExpense(expense: Omit<Expense, 'id' | 'createdAt'>, id?: string): boolean
  deleteExpense(id: string): boolean
  restoreExpense(expense: Expense): boolean
  /** Swaps the expenses with these ids for others. Returns those it took out, or null if not saved. */
  replaceExpenses(ids: string[], expenses: Expense[]): Expense[] | null
  setBudget(centavos: number): boolean
  updateProfile(profile: Partial<Pick<AppData, 'name' | 'theme' | 'onboarded'>>): boolean
  replaceAll(data: AppData): boolean
}

interface Trace extends Actions {
  data: AppData
  today: string
}

const TraceContext = createContext<Trace | null>(null)

export function useTrace(): Trace {
  const trace = useContext(TraceContext)
  if (!trace) throw new Error('useTrace needs a DataProvider')
  return trace
}

function useToday(): string {
  const [today, setToday] = useState(() => toDateKey(new Date()))
  useEffect(() => {
    const refresh = () => setToday(toDateKey(new Date()))
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return today
}

let askedToPersist = false

/** Asks the browser not to clear Trace's data when space runs low. */
export function askToPersist() {
  if (askedToPersist) return
  askedToPersist = true
  navigator.storage?.persist?.().catch(() => {})
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(loadData)
  // The same as `loaded`, readable by actions without waiting for a render.
  const shown = useRef(loaded)
  const today = useToday()

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return
      const stored = readStored()
      // If storage was emptied, what is on screen is the only copy left, so keep it.
      if (typeof stored === 'string') return
      shown.current = stored
      setLoaded(stored)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const actions = useMemo<Actions>(() => {
    const store = (data: AppData) => {
      if (!saveData(data)) return false
      askToPersist()
      const result: LoadResult = { ok: true, data }
      shown.current = result
      setLoaded(result)
      return true
    }
    // Starts from what is stored now, so a save made in another tab isn't lost.
    const change = (edit: (data: AppData) => AppData) => {
      const stored = readStored()
      if (stored === 'blocked') return false
      const latest = stored === 'nothing' ? shown.current : stored
      if (!latest.ok) return false
      const data = edit(latest.data)
      return data === latest.data || store(data)
    }
    return {
      saveExpense: (expense, id) =>
        change((data) => ({
          ...data,
          expenses: data.expenses.some((e) => e.id === id)
            ? data.expenses.map((e) => (e.id === id ? { ...e, ...expense } : e))
            : [...data.expenses, { ...expense, id: id ?? newId(), createdAt: Date.now() }],
        })),
      deleteExpense: (id) =>
        change((data) => ({ ...data, expenses: data.expenses.filter((e) => e.id !== id) })),
      restoreExpense: (expense) =>
        change((data) => ({
          ...data,
          expenses: [...data.expenses.filter((e) => e.id !== expense.id), expense],
        })),
      replaceExpenses: (ids, expenses) => {
        let removed: Expense[] = []
        const saved = change((data) => {
          removed = data.expenses.filter((e) => ids.includes(e.id))
          if (removed.length === 0 && expenses.length === 0) return data
          return {
            ...data,
            expenses: [...data.expenses.filter((e) => !ids.includes(e.id)), ...expenses],
          }
        })
        return saved ? removed : null
      },
      setBudget: (centavos) =>
        change((data) => ({
          ...data,
          budgets: { ...data.budgets, [monthOf(toDateKey(new Date()))]: centavos },
        })),
      updateProfile: (profile) => change((data) => ({ ...data, ...profile })),
      replaceAll: store,
    }
  }, [])

  const value = useMemo(
    () => (loaded.ok ? { data: loaded.data, today, ...actions } : null),
    [loaded, today, actions],
  )

  if (!loaded.ok) {
    return <Recovery raw={loaded.raw} onStartFresh={() => actions.replaceAll(emptyData())} />
  }
  return <TraceContext value={value}>{children}</TraceContext>
}

export function newId(): string {
  // randomUUID is missing when testing over plain http on a phone.
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}
