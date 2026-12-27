import { useEffect } from 'react'
import type { Theme } from './domain/types'

const WELCOME_COLOR = '#12402f'
const BAR_COLOR = { light: '#f7f7f2', dark: '#101814' }

/** Applies the chosen appearance, following the phone while it is set to "system". */
export function useTheme(theme: Theme, onWelcome: boolean) {
  useEffect(() => {
    const phone = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = theme === 'system' ? (phone.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.theme = resolved
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', onWelcome ? WELCOME_COLOR : BAR_COLOR[resolved])
    }
    apply()
    phone.addEventListener('change', apply)
    return () => phone.removeEventListener('change', apply)
  }, [theme, onWelcome])
}
