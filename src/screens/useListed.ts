import { useState } from 'react'
import type { Member } from '../domain/groups'

/**
 * Who a dialog lists: everyone in the group, and those who left but are part of what it is about.
 * Someone chosen here who then leaves in another tab stays listed, so nobody is counted unseen.
 */
export function useListed(members: Member[], involved: string[], chosen: string[]): Member[] {
  const [seen, setSeen] = useState(chosen)
  const added = chosen.filter((id) => !seen.includes(id))
  if (added.length > 0) setSeen([...seen, ...added])
  return members.filter(
    (m) => !m.left || involved.includes(m.id) || seen.includes(m.id) || chosen.includes(m.id),
  )
}
