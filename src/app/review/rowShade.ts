// Style C: a capacity bar behind the row. Navy = classified, gold = unclassified.
// Alphas are lower in light mode so dark text keeps >= 4.5:1 on the tint.
const NAVY = '74, 99, 201'
const GOLD = '249, 185, 53'
const ALPHA = { light: [0.2, 0.06], dark: [0.45, 0.12] } as const

export function rowShade(
  provisionedMib: number,
  maxMib: number,
  unclassified: boolean,
  theme: 'light' | 'dark',
): string {
  const ratio = maxMib > 0 ? Math.min(Math.max(provisionedMib / maxMib, 0), 1) : 0
  const w = Number((ratio * 100).toFixed(1))
  const [a1, a2] = ALPHA[theme]
  const c = unclassified ? GOLD : NAVY
  return `linear-gradient(90deg, rgba(${c}, ${a1}) 0%, rgba(${c}, ${a2}) ${w}%, transparent ${w}%)`
}
