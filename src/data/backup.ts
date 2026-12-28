import type { Group } from '../domain/groups'
import type { AppData } from '../domain/types'
import { validateGroups } from './groupStorage'
import { isRecord, validateData } from './storage'

export interface Backup {
  data: AppData
  /** Missing from version 1 files, which were made without groups. */
  groups?: Group[]
}

export type BackupResult =
  | ({ ok: true } & Backup)
  | { ok: false; reason: 'not-trace' | 'newer-version' }

export function backupText(data: AppData, groups: Group[] = []): string {
  // Marked version 2 so earlier versions of Trace refuse the file instead of dropping the groups.
  const content = groups.length > 0 ? { ...data, version: 2, groups } : data
  return JSON.stringify({ app: 'trace', data: content }, null, 2)
}

export function makeBackup(data: AppData, today: string, groups: Group[] = []): File {
  return new File([backupText(data, groups)], `trace-backup-${today}.json`, {
    type: 'application/json',
  })
}

export function readBackup(text: string): BackupResult {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-trace' }
  }
  if (!isRecord(file) || file.app !== 'trace' || !isRecord(file.data)) {
    return { ok: false, reason: 'not-trace' }
  }
  const { version, groups } = file.data
  const hasGroups = version === 2 && groups !== undefined
  if (typeof version === 'number' && version > 1 && !hasGroups) {
    return { ok: false, reason: 'newer-version' }
  }
  const data = validateData({ ...file.data, version: hasGroups ? 1 : version })
  if (!data) return { ok: false, reason: 'not-trace' }
  if (!hasGroups) return { ok: true, data }
  const valid = validateGroups({ version: 1, groups })
  return valid ? { ok: true, data, groups: valid.groups } : { ok: false, reason: 'not-trace' }
}

/** Hands a file to the phone's share sheet when it takes files, otherwise downloads it. */
export async function deliverFile(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
