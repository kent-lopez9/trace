import { useState } from 'react'
import { Dialog } from '../components/Dialog'
import { Icon } from '../components/Icon'
import { useTrace } from '../data/DataProvider'
import type { Group } from '../domain/groups'
import { shareMessage } from './shareMessage'
import { shareText } from './shareText'

/** Sends who owes what to people who don't have Trace. Left out while there is nothing to tell. */
export function ShareButton({ group, onCopied }: { group: Group; onCopied: () => void }) {
  const { data } = useTrace()
  /** Shown to be copied by hand when sharing and copying both failed. */
  const [text, setText] = useState<string | null>(null)
  if (group.expenses.length === 0 && group.payments.length === 0) return null

  const share = async () => {
    const message = shareMessage(group, data.name)
    const result = await shareText(message)
    if (result === 'copied') onCopied()
    if (result === 'failed') setText(message)
  }
  return (
    <>
      <button
        type="button"
        className="icon-button"
        aria-label="Share who owes what"
        onClick={() => void share()}
      >
        <Icon name="share" />
      </button>
      {text !== null && (
        <Dialog title="Copy this to share it" onClose={() => setText(null)}>
          <p>Trace couldn't open sharing or copy this for you. Select the text, then copy it.</p>
          <textarea
            className="text-input share-text"
            aria-label="Text to share"
            readOnly
            value={text}
            onFocus={(e) => e.target.select()}
          />
          <button type="button" className="button quiet" onClick={() => setText(null)}>
            Close
          </button>
        </Dialog>
      )}
    </>
  )
}
