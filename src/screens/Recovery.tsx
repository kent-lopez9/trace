import { useState } from 'react'
import { deliverFile } from '../data/backup'

interface Props {
  raw: string
  onStartFresh: () => void
}

/** Shown when saved data can't be read. Nothing is erased until the person confirms. */
export function Recovery({ raw, onStartFresh }: Props) {
  const [confirming, setConfirming] = useState(false)
  return (
    <main className="app screen">
      <h1 className="title">Trace can't read your saved data</h1>
      <p className="tip">Nothing has been erased. Download a copy before you start fresh.</p>
      <div className="dialog-body section">
        <button
          type="button"
          className="button"
          onClick={() => void deliverFile(new File([raw], 'trace-unreadable-data.txt', { type: 'text/plain' }))}
        >
          Download the unreadable data
        </button>
        {confirming ? (
          <>
            <p className="error">This erases the saved data on this phone. It can't be undone.</p>
            <button type="button" className="button danger" onClick={onStartFresh}>
              Erase and start fresh
            </button>
            <button type="button" className="button quiet" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="button quiet" onClick={() => setConfirming(true)}>
            Start fresh
          </button>
        )}
      </div>
    </main>
  )
}
