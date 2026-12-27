import type { AppData } from '../domain/types'
import { isRecord, validateData } from './storage'

export type BackupResult =
  | { ok: true; data: AppData }
  | { ok: false; reason: 'not-trace' | 'newer-version' }

export function backupText(data: AppData): string {
  return JSON.stringify({ app: 'trace', data }, null, 2)
}

export function makeBackup(data: AppData, today: string): File {
  return new File([backupText(data)], `trace-backup-${today}.json`, { type: 'application/json' })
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
  if (typeof file.data.version === 'number' && file.data.version > 1) {
    return { ok: false, reason: 'newer-version' }
  }
  const data = validateData(file.data)
  return data ? { ok: true, data } : { ok: false, reason: 'not-trace' }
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
