import { ArrowRight, ChevronDown, ExternalLink, Footprints, TrainFront } from 'lucide-react'
import type { RailJourney } from './model'
import { sources } from '../data/rail.json'

function km(n: number) {
  return n < 1 ? Math.max(50, Math.round(n * 20) * 50) + ' 米' : n.toFixed(1) + ' 公里'
}
function Access({ start, rail }: { start?: boolean; rail: RailJourney }) {
  const gap = start ? rail.firstKm : rail.lastKm
  if (!gap) return null
  return (
    <p className="rail-walk">
      <Footprints />
      <span>
        {start ? '起点至车站' : '出站至目的地'}直线约 {km(gap)} ·{' '}
        {gap > 2 ? '需另查接驳' : '步行约 ' + (start ? rail.access : rail.exit) + ' 分钟'}
      </span>
    </p>
  )
}
export function RailCard({
  rail,
  compact = false,
  reverse = false
}: {
  rail: RailJourney
  compact?: boolean
  reverse?: boolean
}) {
  return (
    <section
      className={'rail-card' + (compact ? ' rail-compact' : '')}
      aria-label={reverse ? '回程乘车参考' : '乘车参考'}
    >
      <header>
        <div>
          <TrainFront />
          <b>{reverse ? '回程参考' : '乘车参考'}</b>
        </div>
        <span>
          {rail.stops} 站 · {rail.changes ? rail.changes + ' 次换乘' : '直达'}
          {rail.minutes ? ' · 约 ' + rail.minutes + ' 分钟' : ''}
        </span>
      </header>
      <Access rail={rail} start />
      <ol>
        {rail.segments.map((leg, i) => (
          <li key={leg.line + leg.from} style={{ '--track': leg.color } as React.CSSProperties}>
            <div className="rail-main">
              <strong>{leg.from}</strong>
              <ArrowRight />
              <strong>{leg.to}</strong>
            </div>
            <div className="rail-meta">
              <b>{leg.line}</b>
              <span>{leg.direction}</span>
              {leg.via.length === 1 ? (
                <span>1 站</span>
              ) : (
                <details>
                  <summary>
                    {leg.via.length} 站 <ChevronDown />
                  </summary>
                  <p>{leg.via.join(' → ')}</p>
                </details>
              )}
            </div>
            {i > 0 && rail.outside.includes(leg.from) && (
              <p className="rail-alert">{leg.from}可能要出站换乘，留意车站指引和计费。</p>
            )}
          </li>
        ))}
      </ol>
      <Access rail={rail} />
      <details className="rail-sources">
        <summary>
          静态线路 · 估时与出处 <ChevronDown />
        </summary>
        <p>
          {rail.checked}{' '}
          整理，不含实时停运、末班车和临时跳站。方向按全程车标注，区间车请核对终点。站点和场所按参考点估算，具体出入口以导航为准。
        </p>
        <p>
          车上约 {rail.inTrain} 分钟，候车和进出站共留 {rail.boarding} 分钟
          {rail.changes ? '，换乘留 ' + rail.transfer + ' 分钟' : ''}。
          {rail.needsConnection ? '接驳较远，没有估算全程。' : '加上两端步行，按 5 分钟向上取整。'}
        </p>
        <p>
          相邻两站的双向首班车时间差相近时取较长值，供估时参考。
          {rail.defaults
            ? '本段有 ' +
              rail.defaults +
              ' 个区间缺少一致记录，按普通线路每站 3 分钟、西郊线每站 5 分钟估算。'
            : ''}
        </p>
        <div>
          {sources.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noreferrer noopener">
              {s.label}
              <ExternalLink />
            </a>
          ))}
        </div>
      </details>
    </section>
  )
}
