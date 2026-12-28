import type { GroupsResult } from './data/groupStorage'

export const SAVE_FAILED = "Trace couldn't save this. Free up space on your phone, then try again."

/** Why groups can't be opened, and what to do about it. */
export const GROUPS_PROBLEMS: Record<Exclude<GroupsResult['state'], 'ok'>, { title: string; text: string }> = {
  unreadable: {
    title: "Trace can't read your groups",
    text: 'Nothing has been erased, and your personal expenses are safe. Download a copy before you start fresh.',
  },
  newer: {
    title: 'Your groups are from a newer version of Trace',
    text: 'Close Trace fully, then open it again. Nothing has been erased, and your personal expenses are safe.',
  },
  blocked: {
    title: "Trace can't open your groups right now",
    text: 'Your phone or browser is blocking them. Close Trace fully, then open it again. Your personal expenses are safe.',
  },
}
