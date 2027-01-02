import { useState, type ChangeEvent } from 'react'
import { Dialog } from '../components/Dialog'
import { Header } from '../components/Header'
import { Segmented } from '../components/Segmented'
import { SettingText } from '../components/SettingText'
import { FEEDBACK_URL, TEST_SITE } from '../config'
import { SAVE_FAILED } from '../copy'
import { deliverFile, makeBackup, readBackup, type Backup } from '../data/backup'
import { useTrace } from '../data/DataProvider'
import { useGroups } from '../data/GroupsProvider'
import { groupsInTheWay, useRestore } from '../data/useRestore'
import { budgetFor } from '../domain/budget'
import { monthOf } from '../domain/dates'
import { formatPesos, parsePesos } from '../domain/money'
import { count } from '../format'
import { EditForm } from './EditForm'
import { ExportDialog } from './ExportDialog'

const THEMES = [
  { value: 'system', label: 'Use phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const

const RESTORE_ERRORS = {
  'not-trace': "This isn't a Trace backup file.",
  'newer-version': 'This backup is from a newer version of Trace. Close Trace fully, open it again, then try again.',
}

const RESTORE_PROBLEMS = {
  unreadable:
    "Nothing was restored. Trace can't read the groups on this phone and won't replace them. Start fresh in Groups first, then restore again.",
  newer:
    'Nothing was restored. The groups on this phone are from a newer version of Trace. Close Trace fully, open it again, then try again.',
  blocked:
    "Nothing was restored. Trace can't open the groups on this phone right now. Close Trace fully, open it again, then try again.",
  'save-failed': SAVE_FAILED,
  'only-expenses':
    "The backup's expenses were restored, but its groups were not. Free up space on your phone, then restore again.",
}

const LEFT_OUT = {
  unreadable: "Trace can't read your groups, so a backup only has your expenses.",
  newer:
    'Your groups are from a newer version of Trace, so a backup only has your expenses. Close Trace fully, then open it again.',
  blocked:
    "Trace can't open your groups right now, so a backup only has your expenses. Close Trace fully, then open it again.",
}

function contentsOf({ data, groups }: Backup): string {
  const expenses = count(data.expenses.length, 'expense')
  return groups ? `${expenses} and ${count(groups.length, 'group')}` : expenses
}

type OpenDialog = 'name' | 'budget' | 'install' | 'export' | { restore: Backup } | null

export function Settings() {
  const { data, today, setBudget, updateProfile } = useTrace()
  const { state: groupsState, groups } = useGroups()
  const restoreBackup = useRestore()
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const close = () => setDialog(null)
  const budget = budgetFor(data.budgets, monthOf(today))

  const chooseBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setError('')
    setNotice('')
    const result = readBackup(await file.text().catch(() => ''))
    // Lets the same file be chosen again.
    input.value = ''
    if (!result.ok) {
      setError(RESTORE_ERRORS[result.reason])
      return
    }
    const problem = groupsInTheWay(result)
    if (problem) setError(RESTORE_PROBLEMS[problem])
    else setDialog({ restore: result })
  }

  const restore = (backup: Backup) => {
    const problem = restoreBackup(backup)
    if (problem) setError(RESTORE_PROBLEMS[problem])
    else setNotice('Backup restored.')
    close()
  }

  return (
    <>
      <Header title="Settings" settings={false} />

      <h2 className="section">You</h2>
      <div className="panel">
        <button type="button" className="setting" onClick={() => setDialog('name')}>
          <SettingText icon="user" label="Name" detail={data.name || 'Not set'} />
        </button>
        <button type="button" className="setting" onClick={() => setDialog('budget')}>
          <SettingText
            icon="bills"
            label="Monthly budget"
            detail={budget === null ? 'Not set' : formatPesos(budget)}
          />
        </button>
      </div>

      <h2 className="section">Appearance</h2>
      <Segmented
        label="Appearance"
        options={THEMES}
        value={data.theme}
        onChange={(theme) => setError(updateProfile({ theme }) ? '' : SAVE_FAILED)}
      />

      <h2 className="section">Your data</h2>
      <div className="panel">
        <button
          type="button"
          className="setting"
          onClick={() => void deliverFile(makeBackup(data, today, groups))}
        >
          <SettingText
            icon="download"
            label="Back up"
            detail={`Save a copy of your expenses${groups.length > 0 ? ' and groups' : ''}`}
          />
        </button>
        <label className="setting file-setting">
          <SettingText icon="upload" label="Restore" detail="Bring back a saved copy" />
          <input type="file" accept=".json,application/json" onChange={chooseBackup} />
        </label>
        <button type="button" className="setting" onClick={() => setDialog('export')}>
          <SettingText
            icon="history"
            label="Export to spreadsheet"
            detail="A file for Excel or Google Sheets"
          />
        </button>
      </div>
      {groupsState !== 'ok' && <p className="muted tip">{LEFT_OUT[groupsState]}</p>}
      <p className="error" role="alert">
        {error}
      </p>
      <p className="muted tip" aria-live="polite">
        {notice || 'Your expenses are kept only on this phone.'}
      </p>

      <h2 className="section">App</h2>
      <div className="panel">
        {FEEDBACK_URL && (
          <a className="setting" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
            <SettingText icon="chat" label="Send feedback" detail="Opens a short form" />
          </a>
        )}
        <button type="button" className="setting" onClick={() => setDialog('install')}>
          <SettingText icon="phone" label="Add to home screen" detail="See the steps for your phone" />
        </button>
      </div>

      {TEST_SITE && (
        <p className="muted tip">
          This is the test version of Trace. Its expenses are separate from the real app.
        </p>
      )}

      {dialog === 'name' && (
        <Dialog title="Your name" onClose={close}>
          <EditForm
            label="Your name"
            button="Save name"
            initial={data.name}
            onSave={(text) => (updateProfile({ name: text.trim() }) ? null : SAVE_FAILED)}
            onClose={close}
          />
        </Dialog>
      )}
      {dialog === 'budget' && (
        <Dialog title="Monthly budget" onClose={close}>
          <EditForm
            label="Monthly budget in pesos"
            button="Save budget"
            initial={budget === null ? '' : formatPesos(budget).slice(1)}
            decimal
            onSave={(text) => {
              const amount = parsePesos(text)
              if (amount === null) return 'Enter an amount above zero.'
              return setBudget(amount) ? null : SAVE_FAILED
            }}
            onClose={close}
          />
        </Dialog>
      )}
      {dialog === 'export' && <ExportDialog onClose={close} />}
      {dialog === 'install' && (
        <Dialog title="Add to home screen" onClose={close}>
          <p>On iPhone, do this before you add expenses. The home screen app keeps its own data.</p>
          <p>Already added some? Back up here, then restore in the home screen app.</p>
          <div>
            <strong>iPhone, in Safari</strong>
            <ol>
              <li>Tap Share. If you don't see it, open the menu beside the address.</li>
              <li>Choose Add to Home Screen. You may need to tap View More first.</li>
              <li>Tap Add.</li>
            </ol>
          </div>
          <div>
            <strong>Android, in Chrome</strong>
            <ol>
              <li>Tap the three-dot menu.</li>
              <li>Choose Add to Home screen or Install app.</li>
              <li>Tap Install.</li>
            </ol>
          </div>
          <button type="button" className="button" onClick={close}>
            Done
          </button>
        </Dialog>
      )}
      {dialog !== null && typeof dialog === 'object' && (
        <Dialog title="Restore backup" onClose={close}>
          <p>
            {`Replace your data with this backup? It has ${contentsOf(dialog.restore)}.`}
          </p>
          {!dialog.restore.groups && groups.length > 0 && (
            <p>
              {`This backup has no groups, so your ${count(groups.length, 'group')} will stay as ${
                groups.length === 1 ? 'it is' : 'they are'
              }.`}
            </p>
          )}
          {!dialog.restore.groups && groupsState !== 'ok' && (
            <p>Trace can't open the groups on this phone. They will stay as they are.</p>
          )}
          <button type="button" className="button" onClick={() => restore(dialog.restore)}>
            Replace my data
          </button>
          <button type="button" className="button quiet" onClick={close}>
            Cancel
          </button>
        </Dialog>
      )}
    </>
  )
}
