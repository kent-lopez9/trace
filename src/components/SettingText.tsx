import { Icon, type IconName } from './Icon'

/** What a `setting` button holds: an icon, what it changes, and how that is now. */
export function SettingText({ icon, label, detail }: { icon: IconName; label: string; detail?: string }) {
  return (
    <>
      <span className="badge">
        <Icon name={icon} />
      </span>
      <span>
        {label}
        {detail && <span className="muted">{detail}</span>}
      </span>
      <Icon name="next" />
    </>
  )
}
