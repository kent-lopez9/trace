export const MAX_CENTAVOS = 999_999_999

/** Turns typed pesos into whole centavos, or null when it isn't a usable amount. */
export function parsePesos(text: string, max = MAX_CENTAVOS): number | null {
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(text.replaceAll(/[₱,\s]/g, ''))
  if (!match) return null
  const centavos = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return centavos > 0 && centavos <= max ? centavos : null
}

export function formatPesos(centavos: number): string {
  const digits = centavos % 100 === 0 ? 0 : 2
  const number = (centavos / 100).toLocaleString('en-PH', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return `₱${number}`
}
