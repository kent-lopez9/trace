import { expect, test } from 'vitest'
import { appData, expense } from '../test-data'
import { backupText, makeBackup, readBackup } from './backup'

const data = appData({ name: 'Alex', theme: 'dark', expenses: [expense('2026-12-28', 150)] })

test('a backup restores everything', () => {
  expect(readBackup(backupText(data))).toEqual({ ok: true, data })
})

test('the backup file is named by date', () => {
  expect(makeBackup(data, '2026-12-28').name).toBe('trace-backup-2026-12-28.json')
})

test.each(['', 'hello', '[]', '{"a":1}', 'null'])('refuses a file that is not from Trace: %s', (t) => {
  expect(readBackup(t)).toEqual({ ok: false, reason: 'not-trace' })
})

test('refuses a damaged backup', () => {
  const damaged = backupText(data).replace('15000', '-15000')
  expect(readBackup(damaged)).toEqual({ ok: false, reason: 'not-trace' })
})

test('recognises a backup from a newer version', () => {
  const newer = JSON.stringify({ app: 'trace', data: { ...data, version: 2 } })
  expect(readBackup(newer)).toEqual({ ok: false, reason: 'newer-version' })
})
