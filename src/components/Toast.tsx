interface Props {
  message: string
  actionLabel?: string
  onAction?: () => void
}

export function Toast({ message, actionLabel, onAction }: Props) {
  return (
    <div className="toast">
      <span>{message}</span>
      {actionLabel && (
        <button type="button" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  )
}
