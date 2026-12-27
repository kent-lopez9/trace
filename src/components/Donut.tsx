import { formatPesos } from '../domain/money'
import type { CategoryId } from '../domain/types'

const RADIUS = 62
const LENGTH = 2 * Math.PI * RADIUS
const GAP = 3

/** Decorative: the category list beside it carries the same numbers as text. */
export function Donut({ parts, total }: { parts: { id: CategoryId; total: number }[]; total: number }) {
  let before = 0
  const arcs = parts.map((part) => {
    const length = (part.total / total) * LENGTH
    const arc = { id: part.id, length, offset: before }
    before += length
    return arc
  })
  const gap = parts.length > 1 ? GAP : 0
  return (
    <svg className="donut" viewBox="0 0 220 160">
      <g transform="rotate(-90 110 80)" aria-hidden="true">
        {arcs.map((arc) => (
          <circle
            key={arc.id}
            cx="110"
            cy="80"
            r={RADIUS}
            style={{ stroke: `var(--cat-${arc.id})` }}
            strokeDasharray={`${Math.max(1, arc.length - gap)} ${LENGTH}`}
            strokeDashoffset={-arc.offset}
          />
        ))}
      </g>
      <text
        x="110"
        y="84"
        className="donut-total"
        // Keeps very large totals inside the ring.
        style={{ fontSize: Math.min(21, 170 / formatPesos(total).length) }}
      >
        {formatPesos(total)}
      </text>
      <text x="110" y="102">
        spent
      </text>
    </svg>
  )
}
