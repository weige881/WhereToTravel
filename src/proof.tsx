import { ArrowUpRight, Scale, MessageCircle, Info } from 'lucide-react'
import { useApp } from './context'
import type { Place, VisitorRating } from './model'

const platform = (r: VisitorRating) =>
  r.provider === 'advisor' ? 'Tripadvisor' : r.url.includes('ctrip.com/') ? '携程' : 'Trip.com'
const age = { recent: '近期快照', earlier: '较早快照', older: '历史快照' }
export function VisitorScores({ place, inline = false }: { place: Place; inline?: boolean }) {
  const { data } = useApp()
  const { scores, scope, reason, checked } = place.reviews
  const ordered = [...scores].sort(
    (a, b) => (data.profile.weights[b.provider] || 1) - (data.profile.weights[a.provider] || 1)
  )
  if (!scores.length)
    return inline ? null : (
      <div className="review-gap">
        <Info />
        <div>
          <b>评分范围</b>
          <p>{reason}</p>
        </div>
      </div>
    )
  return (
    <section aria-label="游客评分快照" className={'platform-scores' + (inline ? ' compact' : '')}>
      <div className="scores-head">
        <b>
          <MessageCircle />
          游客评分
        </b>
        <span>{scope}</span>
      </div>
      <div className="score-pair">
        {ordered.map((r) => (
          <a key={r.url} href={r.url} target="_blank" rel="noreferrer noopener">
            <div>
              <b>{platform(r)}</b>
              <ArrowUpRight />
            </div>
            <div className="score-value">
              <strong>{r.score.toFixed(1)}</strong>
              <small>/ 5</small>
              <span>{r.count.toLocaleString('zh-CN')} 条</span>
            </div>
            <small>
              {age[r.vintage]}
              {r.count < 10 ? ' · 点评较少' : ''}
            </small>
          </a>
        ))}
      </div>
      <p>
        {checked} 整理。
        {scores.length > 1 ? '平台的样本和更新时间不同，分开呈现。' : '仅收录这一个平台的分数。'}
        {!inline && '评分不代表某一段路的实时体验。'}
      </p>
      {!inline && (
        <details>
          <summary>如何读这些分数</summary>
          <p>
            各平台分别列出满分 5
            分的用户评分和点评条数。热度、榜单名次和个人评价不参与换算。按整理时可见的页面收录时间，近期为近一个月，较早为更早的页面，历史为一年以上。原页可能已更新。
          </p>
        </details>
      )}
    </section>
  )
}

export function EvidenceSummary({ place: p }: { place: Place }) {
  const split = p.sources.some((s) => s.relation === '票价说法不同')
  const voices = new Set(p.sources.filter((s) => s.provider !== 'official').map((s) => s.provider)).size
  const published = p.sources.filter((s) => s.provider === 'official').length
  return (
    <>
      {split && (
        <section className="proof-difference">
          <h4>
            <Scale />
            票价有两种说法
          </h4>
          <p>
            园林部门列为收费公园。有人提到两角，也有游记写免费。行程暂留 {p.cost} 元，实际以园方公示为准。
          </p>
          <div>
            {p.sources
              .filter((s) => s.relation.startsWith('票价') || s.label.includes('收费类型'))
              .map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer noopener">
                  {s.provider === 'official'
                    ? '园林名录'
                    : s.relation === '票价需核对'
                      ? '两角的记录'
                      : '免费的说法'}
                  <ArrowUpRight />
                </a>
              ))}
          </div>
        </section>
      )}
      <VisitorScores place={p} />
      <div className="proof-caption">
        <h4>逐条核对</h4>
        <small>
          {published} 条公开资料 · {voices} 个游客体验平台
        </small>
      </div>
    </>
  )
}
