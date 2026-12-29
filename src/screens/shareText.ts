export type ShareResult = 'shared' | 'cancelled' | 'copied' | 'failed'

/** Opens the phone's share sheet with some text, or copies it where there isn't one. */
export async function shareText(text: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (error) {
      // The second name means a share sheet is already open, as after a double tap.
      const names = ['AbortError', 'InvalidStateError']
      if (error instanceof DOMException && names.includes(error.name)) return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    // Also when the browser has no clipboard at all.
    return 'failed'
  }
}
