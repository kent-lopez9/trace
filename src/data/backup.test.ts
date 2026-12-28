import { expect, test } from 'vitest'
import { appData, expense, group, payment } from '../test-data'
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

const trip = group({ payments: [payment('ben', 'me', 50)] })

test('without groups, the file is exactly what earlier versions made', () => {
  const before = JSON.stringify({ app: 'trace', data }, null, 2)
  expect(backupText(data)).toBe(before)
  expect(backupText(data, [])).toBe(before)
})

test('a backup with groups is marked version 2 and restores everything', async () => {
  const text = backupText(data, [trip])
  expect(JSON.parse(text)).toEqual({ app: 'trace', data: { ...data, version: 2, groups: [trip] } })
  expect(readBackup(text)).toEqual({ ok: true, data, groups: [trip] })
  expect(await makeBackup(data, '2026-12-28', [trip]).text()).toBe(text)
})

test('a version 1 backup says nothing about groups', () => {
  expect(readBackup(backupText(data))).not.toHaveProperty('groups')
  // Groups can't be in a version 1 file, so they aren't restored from one.
  const odd = JSON.stringify({ app: 'trace', data: { ...data, groups: [trip] } })
  expect(readBackup(odd)).not.toHaveProperty('groups')
})

test.each([
  ['damaged groups', { groups: [{ ...trip, members: [] }] }],
  ['groups that are not a list', { groups: 'lots' }],
  ['damaged expenses', { expenses: [{ id: 1 }] }],
])('refuses a version 2 backup with %s', (_, change) => {
  const file = { app: 'trace', data: { ...data, version: 2, groups: [trip], ...change } }
  expect(readBackup(JSON.stringify(file))).toEqual({ ok: false, reason: 'not-trace' })
})

test('refuses a backup newer than groups', () => {
  const newer = { app: 'trace', data: { ...data, version: 3, groups: [trip] } }
  expect(readBackup(JSON.stringify(newer))).toEqual({ ok: false, reason: 'newer-version' })
})
