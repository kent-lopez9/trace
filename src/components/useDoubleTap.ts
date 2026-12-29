import { useRef, type MouseEvent, type PointerEvent } from 'react'

const QUICK_MS = 400
const NEAR_PX = 24

/**
 * Ignores the second tap of a double tap when the first one changed what is under the finger, such
 * as by opening or closing a dialog. Otherwise it would tick a person or type a digit unseen.
 */
export function useDoubleTap() {
  const touch = useRef(false)
  const last = useRef<{ target: Element; dialog: Element | null; x: number; y: number; at: number }>(null)
  return {
    onPointerDownCapture: (event: PointerEvent) => {
      touch.current = event.pointerType === 'touch'
    },
    onClickCapture: (event: MouseEvent) => {
      const target = event.target as Element
      const before = last.current
      const now = {
        target,
        dialog: target.closest('dialog'),
        x: event.clientX,
        y: event.clientY,
        at: performance.now(),
      }
      // Not every phone counts taps, so any quick touch is taken as a second one.
      const second =
        before !== null &&
        (event.detail > 1 || (touch.current && event.detail > 0)) &&
        now.at - before.at < QUICK_MS &&
        Math.hypot(now.x - before.x, now.y - before.y) < NEAR_PX
      if (second && (!before.target.isConnected || before.dialog !== now.dialog)) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      last.current = now
    },
  }
}
