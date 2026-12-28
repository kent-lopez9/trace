import { StartFresh } from '../components/StartFresh'
import { deliverFile } from '../data/backup'

interface Props {
  raw: string
  onStartFresh: () => boolean
}

/** Shown when saved data can't be read. Nothing is erased until the person confirms. */
export function Recovery({ raw, onStartFresh }: Props) {
  return (
    <main className="app screen">
      <h1 className="title">Trace can't read your saved data</h1>
      <p className="tip">Nothing has been erased. Download a copy before you start fresh.</p>
      <StartFresh
        warning="This erases the saved data on this phone. It can't be undone."
        onDownload={() =>
          void deliverFile(new File([raw], 'trace-unreadable-data.txt', { type: 'text/plain' }))
        }
        onStartFresh={onStartFresh}
      />
    </main>
  )
}
