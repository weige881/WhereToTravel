import snapshots from '../data/review-snapshots.json' with { type: 'json' }

export function reviewScope(id) {
  const row = snapshots.rows[id]
  return {
    checked: snapshots.checked,
    ...(row || { scores: [], reason: snapshots.unavailable[id] })
  }
}

// A preference changes ordering only. Never average across platforms,
// transfer a nearby POI's score, or remove a minority opinion.
const byWeight = (weights) => (a, b) => (weights?.[b.provider] || 1) - (weights?.[a.provider] || 1)
const providerName = (s) =>
  s.provider === 'advisor' ? 'Tripadvisor' : s.url.includes('ctrip.com/') ? '携程' : 'Trip.com'
export function reviewAnswer(p, weights, needNumbers) {
  const { scores, scope, reason } = p.reviews
  const quotes = p.sources.filter((s) => s.provider !== 'official').sort(byWeight(weights))
  const primary = quotes[0]
  const second = quotes.find((v) => v.provider !== primary?.provider) || quotes[1]
  const details = (primary?.note || '') + (second?.note || '')
  if (needNumbers) {
    if (!scores.length) return reason
    const ordered = [...scores].sort(byWeight(weights))
    const values = ordered
      .map(
        (s) =>
          providerName(s) + ' ' + s.score.toFixed(1) + ' 分（' + s.count.toLocaleString('zh-CN') + ' 条）'
      )
      .join('，')
    const caution = ordered.some((r) => r.count < 10)
      ? '点评数量少，不宜只看这个分数。'
      : scores.length > 1
        ? '两边的样本和页面时间不同，分开看更合适。'
        : '这里只核对到一个平台的评分。'
    return scope + '的网页快照按 5 分计，' + values + '。' + caution + '下方能核对原页。'
  }
  return (reason || '') + details + (scores.length ? '这是个别游客的体验。' : '')
}

export function sourceAnswer(p, weights) {
  const lead = p.sources.find((s) => s.provider === 'official')
  const dispute = p.sources.some((s) => s.relation === '票价说法不同')
  if (dispute)
    return '公开名录按收费公园列出，游客资料里同时有两角和免费的说法。预算里暂按收费留出，最终以园方公示为准。下方能核对两边的出处。'
  return (lead?.note || '') + reviewAnswer(p, weights, false) + '下方可以核对原文。'
}
