export function Logo({ size }: { size: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect className="logo-tile" width="100" height="100" rx="23" />
      <path className="logo-line" d="M24 34H76M50 34V72" />
      <path className="logo-fill" d="M24 34H50" />
    </svg>
  )
}
