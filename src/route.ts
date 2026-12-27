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

let moves = 0

export function go(route: string) {
  moves += 1
  location.hash = `#/${route}`
}

export function redirect(route: string) {
  location.replace(`#/${route}`)
}

/** Closes a screen: back to where it was opened from, or Home if it was opened directly. */
export function leave() {
  if (moves > 0) history.back()
  else redirect('home')
}
