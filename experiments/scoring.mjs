/** Replay the exact same dialogues under different costs of asking.
 * The sliders change only the analysis. Neither the policy nor live feedback changes.
 */
const round = (x) => Number(x.toFixed(2))
export function processScore({ n, excess, duplicate, multi }, scale = 1) {
  if (!Number.isFinite(scale) || scale < 0 || scale > 2) throw new RangeError('scale must be from 0 to 2')
  return round(Math.max(0, 100 - scale * (4 * n + 16 * excess + 25 * duplicate + 20 * multi)))
}
export function sensitivity(variants, selected) {
  const rows = variants.map((v) => v.rows)
  const defaultIndex = variants.findIndex((v) => v.summary.version === selected)
  const other = selected === 'gentle' ? 'scenes' : 'gentle'
  const rivalIndex = variants.findIndex((v) => v.summary.version === other)
  const differences = rows[defaultIndex].map((r, i) => {
    const b = rows[rivalIndex][i]
    if (r.id !== b.id) throw Error('Mismatched scenario order')
    return { id: r.id, difference: round(r.total - b.total), fewer: b.n - r.n }
  })
  const scales = Array.from({ length: 41 }, (_, step) => {
    const percent = step * 5
    const scores = rows.map((group) =>
      round(
        group.reduce((sum, row) => sum + round((processScore(row, percent / 100) * row.outcome) / 100), 0) /
          group.length
      )
    )
    return { percent, scores }
  })
  const normal = scales.find((x) => x.percent === 100)
  if (!normal.scores.every((n, i) => n === variants[i].summary.total))
    throw Error('Inconsistent default cost')
  return {
    scales,
    other,
    differences: differences.filter((x) => x.difference !== 0),
    ties: differences.filter((x) => x.difference === 0).length
  }
}
