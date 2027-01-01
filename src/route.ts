import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  window.addEventListener('popstate', onChange)
  return () => {
    window.removeEventListener('hashchange', onChange)
    window.removeEventListener('popstate', onChange)
  }
}

/** The current screen, taken from the address so the phone's Back button works. */
export function useRoute(): string {
  return useSyncExternalStore(subscribe, () => location.hash.replace(/^#\/?/, '') || 'home')
}

// A step back takes a moment. Until it arrives, another one would go back two screens.
let leaving = false
window.addEventListener('popstate', () => {
  leaving = false
})

export function go(route: string) {
  const address = `#/${route}`
  if (location.hash === address) return
  // Moving elsewhere can cancel a step back, which then never arrives.
  leaving = false
  location.hash = address
  // Marks this step in the history, so closing it knows Trace has a screen to go back to.
  history.replaceState({ openedInTrace: true }, '')
}

/** Takes the place of the current screen, keeping what is behind it. */
export function redirect(route: string) {
  const { state } = history
  leaving = false
  location.replace(`#/${route}`)
  history.replaceState(state, '')
}

/** Closes a screen: back to where it was opened from, or to `parent` if it was opened directly. */
export function leave(parent = 'home') {
  if (leaving) return
  if (history.state?.openedInTrace) {
    leaving = true
    history.back()
  } else redirect(parent)
}

export type GroupPlace =
  | { page: 'list' }
  | { page: 'new' }
  | { page: 'group'; groupId: string }
  | { page: 'add'; groupId: string }
  | { page: 'edit'; groupId: string; expenseId: string }
  | { page: 'people'; groupId: string }
  | { page: 'person'; groupId: string; unitId: string }
  | { page: 'unknown' }

/** Where an address leads inside Groups, or null when it belongs to another screen. */
export function groupPlace(route: string): GroupPlace | null {
  const [head, groupId, page, id, ...rest] = route.split('/')
  if (route === 'groups') return { page: 'list' }
  if (route === 'group/new') return { page: 'new' }
  if (head !== 'group' && head !== 'groups') return null
  if (head === 'group' && groupId) {
    if (page === undefined) return { page: 'group', groupId }
    if (page === 'add' && id === undefined) return { page: 'add', groupId }
    if (page === 'people' && id === undefined) return { page: 'people', groupId }
    if (id && rest.length === 0) {
      if (page === 'edit') return { page: 'edit', groupId, expenseId: id }
      if (page === 'person') return { page: 'person', groupId, unitId: id }
    }
  }
  return { page: 'unknown' }
}
