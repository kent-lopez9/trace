import type { MouseEvent, PointerEvent } from 'react'

const QUICK_MS = 400
const NEAR_PX = 24

/** The whole thing a tap works on. A label counts as one with its tick box. */
const controlOf = (target: Element) => target.closest('label') ?? target.closest('button, a, input') ?? target

function isUnder(element: Element, x: number, y: number): boolean {
  const { left, right, top, bottom } = element.getBoundingClientRect()
  return x >= left && x <= right && y >= top && y <= bottom
}

/** True when a tap moved its own button, leaving something else under the finger. */
function movedAway(before: { target: Element; x: number; y: number }, target: Element): boolean {
  const first = controlOf(before.target)
  const control = controlOf(target)
  // Neighbours such as keypad keys move together, and fast typing on them is meant.
  if (first === control || first.parentElement === control.parentElement) return false
  return !isUnder(first, before.x, before.y)
}

// Shared by every screen, because the first tap can close the screen it was on: Save leaves the
// Add button under the finger.
let touch = false
let last: { target: Element; dialog: Element | null; x: number; y: number; at: number } | null = null

/**
 * Ignores the second tap of a double tap when the first one changed what is under the finger, such
 * as by closing a form, opening a dialog or adding a row above the button. Otherwise it would open a
 * form, tick a person, type a digit or remove someone unseen. Spread it on a screen's outer element.
 */
export const ignoreDoubleTaps = {
  onPointerDownCapture: (event: PointerEvent) => {
    touch = event.pointerType === 'touch'
  },
  onClickCapture: (event: MouseEvent) => {
    const target = event.target as Element
    const before = last
    const now = {
      target,
      dialog: target.closest('dialog'),
      x: event.clientX,
      y: event.clientY,
      // When the tap happened: a busy phone can handle it much later.
      at: event.timeStamp,
    }
    // Not every phone counts taps, so any quick touch is taken as a second one.
    const second =
      before !== null &&
      (event.detail > 1 || (touch && event.detail > 0)) &&
      now.at - before.at < QUICK_MS &&
      Math.hypot(now.x - before.x, now.y - before.y) < NEAR_PX
    if (second && (!before.target.isConnected || before.dialog !== now.dialog || movedAway(before, target))) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    last = now
  },
}
