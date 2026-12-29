import { useEffect, useState } from 'react'

export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'Backspace']

/** The amount after pressing a key, ignoring anything that wouldn't make a valid amount. */
function typeKey(text: string, key: string): string {
  if (key === 'Backspace') return text.slice(0, -1)
  const next = key === '.' && text === '' ? '0.' : text === '0' && key !== '.' ? key : text + key
  return /^\d{1,7}(\.\d{0,2})?$/.test(next) ? next : text
}

export function showAmount(text: string): string {
  const [whole = '', decimals] = text.split('.')
  const grouped = Number(whole).toLocaleString('en-PH')
  return `₱${grouped}${decimals === undefined ? '' : `.${decimals}`}`
}

export function editableAmount(centavos: number): string {
  return centavos % 100 === 0 ? String(centavos / 100) : (centavos / 100).toFixed(2)
}

/** An amount typed on the keypad or a keyboard. Shows `saved` until a key is pressed. */
export function useAmount(saved: string) {
  const [typed, setTyped] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typingElsewhere =
        (event.target instanceof HTMLInputElement && event.target.type !== 'radio') ||
        document.querySelector('dialog[open]') !== null
      if (typingElsewhere || event.ctrlKey || event.metaKey || event.altKey) return
      if (KEYS.includes(event.key)) {
        event.preventDefault()
        setTyped((text) => typeKey(text ?? saved, event.key))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saved])

  return {
    text: typed ?? saved,
    /** False while the saved amount is untouched. */
    changed: typed !== null,
    set: setTyped as (text: string) => void,
    press: (key: string) => setTyped((text) => typeKey(text ?? saved, key)),
  }
}
