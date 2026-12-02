import type { LayoutProposal, Strategy } from './models'

// Port of layout_page._recommend_strategy.
export function recommendStrategy(proposals: LayoutProposal[]): Strategy {
  if (proposals.length === 0) return 'uniform'
  const cats = new Set<string>()
  for (const p of proposals)
    for (const d of p.datastores) for (const w of d.workloadTypes) cats.add(w)
  if (cats.size <= 1) return 'consolidation'
  if (proposals.some((p) => p.strategy === 'performance' && p.metrics.isolationScore > 0.5))
    return 'performance'
  return 'uniform'
}
