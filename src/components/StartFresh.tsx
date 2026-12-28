import { useState } from 'react'
import { SAVE_FAILED } from '../copy'

interface Props {
  /** What erasing removes and what it leaves. */
  warning: string
  onDownload: () => void
  /** Returns false when it could not be saved. */
  onStartFresh: () => boolean
}

/** For data Trace can't read. Nothing is erased until the person confirms. */
export function StartFresh({ warning, onDownload, onStartFresh }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <div className="dialog-body section">
      <button type="button" className="button" onClick={onDownload}>
        Download the unreadable data
      </button>
      {confirming && (
        <>
          <p className="error" role="alert">
            {failed ? SAVE_FAILED : warning}
          </p>
          <button type="button" className="button danger" onClick={() => setFailed(!onStartFresh())}>
            Erase and start fresh
          </button>
        </>
      )}
      {/* One button with two names, so the keyboard keeps its place. */}
      <button
        type="button"
        className="button quiet"
        onClick={() => {
          setFailed(false)
          setConfirming(!confirming)
        }}
      >
        {confirming ? 'Cancel' : 'Start fresh'}
      </button>
    </div>
  )
}
