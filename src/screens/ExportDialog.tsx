import { useState } from 'react'
import { Dialog } from '../components/Dialog'
import { deliverFile } from '../data/backup'
import { useTrace } from '../data/DataProvider'
import { useGroups, useSpending } from '../data/GroupsProvider'
import { makeSpreadsheet, type ExportRange } from '../data/spreadsheet'

const NOTHING = {
  month: 'You have no expenses this month.',
  all: 'You have no expenses yet.',
}

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const { today } = useTrace()
  const { state } = useGroups()
  const spending = useSpending()
  const [error, setError] = useState('')

  const save = (range: ExportRange) => {
    const file = makeSpreadsheet(spending, today, range)
    if (!file) {
      setError(NOTHING[range])
      return
    }
    void deliverFile(file)
    onClose()
  }

  return (
    <Dialog title="Export to spreadsheet" onClose={onClose}>
      <p>Save your expenses as a file for Excel or Google Sheets. Group expenses count only your share.</p>
      <p>
        This file can't be restored into Trace. To keep your data safe, use Back up. Anyone you send it to can
        read your expenses and notes.
      </p>
      {state !== 'ok' && (
        <p>Trace can't open your groups, so this file leaves out your group shares.</p>
      )}
      <p className="error" role="alert">
        {error}
      </p>
      <button type="button" className="button" onClick={() => save('month')}>
        This month
      </button>
      <button type="button" className="button" onClick={() => save('all')}>
        Everything
      </button>
      <button type="button" className="button quiet" onClick={onClose}>
        Cancel
      </button>
    </Dialog>
  )
}
