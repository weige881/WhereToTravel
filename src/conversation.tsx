import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  CloudSun,
  Coffee,
  Download,
  Expand,
  ExternalLink,
  Footprints,
  GripVertical,
  Heart,
  Info,
  Landmark,
  Leaf,
  Map,
  MapPin,
  MessageCircleMore,
  MoreHorizontal,
  Navigation,
  NotebookTabs,
  PanelRight,
  PenLine,
  Plus,
  RefreshCw,
  Route,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  TrainFront,
  Trash2,
  Undo2,
  UsersRound,
  Wind,
  X
} from 'lucide-react'
import { useApp } from './context'
import {
  asset,
  errorText,
  fmt,
  lengthOf,
  picture,
  titleOf,
  TOPICS,
  type Place,
  type Plan,
  type Turn,
  type Row
} from './model'
import { Bird, Composer, Fav } from './pages'
import { JourneyMap } from './map'
import { VisitorScores } from './proof'
import { RailCard } from './rail'

function MetaLine({ v }: { v: Turn }) {
  const { data, open } = useApp()
  const local = v.meta?.provider === 'local'
  const model = data.info.providers.find((p) => p.id === v.meta?.provider)
  return (
    <div className="voice">
      <b>小遇</b>
      {!local ? (
        <button onClick={() => open('details', undefined, undefined, v.id)}>
          <Sparkles />
          {model?.name || '北邮'} AI
        </button>
      ) : v.meta?.reason ? (
        <button onClick={() => open('details', undefined, undefined, v.id)}>
          <Info />
          本地接手
        </button>
      ) : null}
    </div>
  )
}
export function ConsultCard({ v, latest }: { v: Turn; latest: boolean }) {
  const { data, blocked, open, confirm, mute, busy, send } = useApp()
  const c = v.consent!
  const [ended, setEnded] = useState(false)
  useEffect(() => {
    if (!latest || c.disabled || v.reply || !c.validUntil) return
    const timer = window.setTimeout(() => setEnded(true), Math.max(0, c.validUntil - Date.now()))
    return () => window.clearTimeout(timer)
  }, [latest, c.validUntil, c.disabled, v.reply])
  if (v.reply?.cancelled)
    return <div className="note-plain">{v.reply.answer || '没有发送。你可以继续和小遇聊。'}</div>
  if (v.reply)
    return (
      <div className="agency-card replied">
        <div className="spread">
          <b>
            <Landmark />
            {v.reply.name}
          </b>
          <span className="tag">{v.reply.demo ? '模拟回复' : '机构回复'}</span>
        </div>
        <p>{v.reply.answer}</p>
        <small>以下行程仍由行遇负责。</small>
      </div>
    )
  if (!latest) return <div className="note-plain">没有发送。当次确认已结束。</div>
  if (c.disabled || blocked.includes(c.city))
    return (
      <div className="agency-card">
        <b>
          <Landmark />
          {data.areas[c.city]}文旅转接已关闭
        </b>
        <p>
          没有向外发送问题。{blocked.includes(c.city) ? '可在旅行偏好里恢复。' : '下次咨询仍需单独同意。'}
        </p>
        <button className="link" onClick={() => open('prefs', undefined, 'areas')}>
          管理地区 <ArrowRight size={14} />
        </button>
      </div>
    )
  if (ended || (c.validUntil ?? 0) <= Date.now())
    return (
      <div className="note-plain">
        没有发送。当次确认已结束。
        {v.subject && (
          <button
            className="link"
            onClick={() =>
              void send('重新核对要问的问题', { type: 'consult', id: v.subject, topic: c.topic })
            }
          >
            重新预览
          </button>
        )}
      </div>
    )
  return (
    <div className="agency-card">
      <div className="spread">
        <b>
          <Landmark />
          {c.name}
        </b>
        <span className="tag">{c.demo ? '模拟服务' : '机构服务'}</span>
      </div>
      <p>{c.question}</p>
      <small>
        {c.demo ? '演示转接，全程在本机完成。' : '同意后仅发送上方问题和地区、主题，不附带身份和历史。'}
        本次确认 5 分钟内有效。
      </small>
      <div className="actions">
        <button className="primary small" disabled={busy} onClick={() => confirm(v, true)}>
          {busy ? '等待回复…' : '同意这一次'}
        </button>
        <button className="secondary small" disabled={busy} onClick={() => confirm(v, false)}>
          先不问
        </button>
        <button className="quiet-link" disabled={busy} onClick={() => mute(c.city)}>
          关闭该区
        </button>
      </div>
    </div>
  )
}
function RecommendCard({ p, v, live }: { p: Place; v: Turn; live: boolean }) {
  const { data, open, send } = useApp()
  const other = v.state.recommendations[1]
  const mins = Math.min(
    v.effective.duration || p.stay,
    v.effective.short || v.effective.tired ? Math.max(p.min, 30) : p.stay
  )
  return (
    <div className="recblock">
      <div className="rec">
        <button className="rec-visual" onClick={() => open('spot', p.id)}>
          <img alt={p.view} src={picture(p.id)} />
        </button>
        <div className="rec-body">
          <div className="rec-sub">
            <span>
              <MapPin />
              {data.areas[p.area]}
            </span>
            <span>
              <Clock3 />
              {mins} 分钟左右
            </span>
          </div>
          <button className="rec-name" onClick={() => open('spot', p.id)}>
            {titleOf(p)}
            <ChevronRight size={18} />
          </button>
          <p>{v.leadOnly ? p.title : p.how}</p>
        </div>
        <Fav p={p} />
      </div>
      {live && (
        <>
          <div className="rec-actions">
            <button
              className="primary small"
              onClick={() => void send('就去这里，帮我安排一下', { type: 'plan', id: p.id, only: true })}
            >
              就去这里
              <ArrowRight />
            </button>
            <button
              className="secondary small"
              onClick={() => void send('串成一条路线', { type: 'plan', id: p.id })}
            >
              <Route />
              排条路线
            </button>
            <button className="quiet-link" onClick={() => open('sources', p.id)}>
              <BookOpen />
              依据
            </button>
          </div>
          {other && (
            <button
              className="other-option"
              onClick={() =>
                void send('也想看看' + data.places.find((x) => x.id === other)!.name, {
                  type: 'choose',
                  id: other
                })
              }
            >
              <RefreshCw />
              换种感觉，看看{data.places.find((x) => x.id === other)!.name}
              <ChevronRight />
            </button>
          )}
        </>
      )}
    </div>
  )
}
export function Rate({ v }: { v: Turn }) {
  const { open } = useApp()
  return (
    <button className="rate-inline" onClick={() => open('score', undefined, undefined, v.id)}>
      <Star size={14} fill={v.rated ? 'currentColor' : 'none'} />
      {v.rated ? '已评价 · ' + v.rated + ' 分' : '这次合心意吗？'}
    </button>
  )
}
function Message({ v, latest }: { v: Turn; latest: boolean }) {
  const { spot, data, send, open, waiting, profile, prefs, toast } = useApp()
  const p = v.subject && spot(v.subject)
  const isRec = p && v.kind === 'recommend'
  const pending = v.memory?.changed?.filter((x) => data.profile.pending.includes(x)) || []
  const canRate =
    v.state.mode !== 'listen' &&
    ['plan', 'recommend', 'answer'].includes(v.kind) &&
    v.state.focus &&
    !v.consent
  return (
    <article className={'turn turn-' + v.kind}>
      {v.input && (
        <div className="mine">
          <span>{v.input}</span>
        </div>
      )}
      <div className="from-ai">
        <div className="avatar">
          <Bird size={28} />
        </div>
        <div className="words">
          <MetaLine v={v} />
          <p className="said">{v.body}</p>
          {v.meta?.reason && <div className="note-plain">{v.meta.reason}</div>}
          {isRec && <RecommendCard p={p} v={v} live={latest && !v.previewOnly} />}
          {p && v.kind === 'photo' && (
            <figure className="quiet-photo">
              <div>
                <img src={picture(p.id)} alt={p.view} />
                <span>{p.view}</span>
                {latest && v.gallery && v.gallery.total > 1 && (
                  <div className="gallery-controls" role="group" aria-label="浏览这一组实景照片">
                    <button
                      type="button"
                      aria-label="上一张照片"
                      disabled={waiting || v.gallery.index <= 1}
                      onClick={() => void send('上一张照片')}
                    >
                      <ArrowLeft size={17} aria-hidden="true" />
                    </button>
                    <output aria-label="当前照片">
                      {v.gallery.index} / {v.gallery.total}
                    </output>
                    <button
                      type="button"
                      aria-label="下一张照片"
                      disabled={waiting || v.gallery.index >= v.gallery.total}
                      onClick={() => void send('下一张照片')}
                    >
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
              <figcaption>
                <a href={p.photo.source} target="_blank" rel="noreferrer noopener">
                  {p.photo.artist || 'Wikimedia Commons'}
                  <ArrowUpRight size={13} />
                </a>
                <span>
                  {p.photo.terms ? (
                    <a href={p.photo.terms} target="_blank" rel="noreferrer noopener">
                      {p.photo.license}
                    </a>
                  ) : (
                    p.photo.license
                  )}{' '}
                  · 非实时
                </span>
              </figcaption>
            </figure>
          )}
          {v.rail && <RailCard rail={v.rail} reverse={v.reverse} />}
          {v.consent && <ConsultCard v={v} latest={latest} />}
          {v.plan && (
            <div className="route-mini">
              <div className="spread">
                <b>
                  <Route />
                  北京 · {v.plan.order.length} 站
                </b>
                <small>
                  {fmt(v.plan.start)} – {fmt(v.plan.end)}
                </small>
              </div>
              <div className="mini-names">
                {v.plan.order.map((id, index) => (
                  <button key={id} onClick={() => open('spot', id)}>
                    <i>{index + 1}</i>
                    {spot(id).name}
                  </button>
                ))}
              </div>
              {latest && (
                <div className="actions">
                  <button className="primary small" onClick={() => open('map', undefined, 'plan')}>
                    <Map />
                    查看与调整行程
                  </button>
                  <button className="secondary small" onClick={() => open('calendar')}>
                    <Download />
                    导出
                  </button>
                </div>
              )}
            </div>
          )}
          {p && (v.fact === 'scores' || v.fact === 'reviews') && <VisitorScores place={p} inline />}
          {latest && v.fact && p && (
            <div className="inline-fact">
              {v.fact === 'weather' ? (
                <button className="soft small" onClick={() => open('weather', p.id)}>
                  <CloudSun />
                  查天气
                </button>
              ) : (
                <button className="soft small" onClick={() => open('sources', p.id)}>
                  <BookOpen />
                  查看出处
                </button>
              )}
              {v.helpTopic && !data.profile.blocked.includes(p.area) && (
                <button
                  className="soft small"
                  onClick={() =>
                    void send('想问问当地文旅，' + p.name + '的' + TOPICS[v.helpTopic!], {
                      type: 'consult',
                      id: p.id,
                      topic: v.helpTopic
                    })
                  }
                >
                  <Landmark />
                  咨询文旅
                </button>
              )}
              {v.fact === 'map' && (
                <button className="soft small" onClick={() => open('map')}>
                  <Expand />
                  展开地图
                </button>
              )}
              {(v.fact === 'transit' || v.fact === 'walkTime' || v.fact === 'map') && (
                <button className="soft small" onClick={() => open('spot', p.id)}>
                  <Navigation />
                  查看地点
                </button>
              )}
            </div>
          )}
          {latest && v.fact === 'weather' && !p && (
            <button className="soft small" onClick={() => open('weather', 'bamboo')}>
              <CloudSun />
              北京天气
            </button>
          )}
          {latest && !waiting && v.choices?.length > 0 && (
            <div className="answers">
              {v.choices.map((choice, n) => {
                const isListen = choice === '只想聊聊' || choice === '就安静待会儿'
                return (
                  <button
                    className={isListen ? 'listen-choice' : ''}
                    key={choice}
                    onClick={() =>
                      void send(
                        choice,
                        isListen
                          ? { type: 'listen' }
                          : choice === '想出去透透气' && v.state.mode === 'listen'
                            ? { type: 'resume' }
                            : undefined
                      )
                    }
                  >
                    {choice}
                  </button>
                )
              })}
              {v.kind === 'ask' && !v.choices.some((x) => /选吧|来定|不说|都行|都可以|你定/.test(x)) && (
                <button className="skip" onClick={() => void send('你来选吧', { type: 'skip' })}>
                  你来选吧
                </button>
              )}
            </div>
          )}
          {data.user && pending.length > 0 && (
            <div className="memory-hint">
              <Bookmark size={14} />
              可以记住「{data.memories[pending[0]]}」吗？
              <button
                onClick={() =>
                  void prefs('confirm', pending[0])
                    .then(() => toast('已记住'))
                    .catch((e) => toast(errorText(e)))
                }
              >
                记住
              </button>
              <button onClick={() => void prefs('reject', pending[0]).catch((e) => toast(errorText(e)))}>
                不再提
              </button>
            </div>
          )}
          {latest && canRate && <Rate v={v} />}
        </div>
      </div>
    </article>
  )
}

export function Checklist({ large = false }: { large?: boolean }) {
  const { turn, send, waiting, open } = useApp()
  const items = turn?.check.items || []
  return (
    <div className={'understanding ' + (large ? 'large' : '')}>
      <div className="spread">
        <b>
          <Leaf />
          我听到的
        </b>
        <button className="quiet-link" onClick={() => open('check')}>
          <PenLine size={15} />
          调整
        </button>
      </div>
      {items.length ? (
        <div className="listen-tags">
          {items.map((x, i) => (
            <button
              disabled={waiting}
              key={x.key + x.raw}
              title={'移除「' + x.value + '」'}
              onClick={() => void send('去掉「' + x.value + '」', { type: 'clear', key: x.key, raw: x.raw })}
            >
              {x.kind !== '明确' && <small>{x.kind}</small>}
              {x.value}
              <X size={12} />
            </button>
          ))}
        </div>
      ) : (
        <p>暂时还没有偏好，想到一点就说一点。</p>
      )}
      {turn?.check.missing && turn.state.mode !== 'listen' && (
        <p className="next-slot">还想了解 · {turn.check.missing}</p>
      )}
    </div>
  )
}
export function StopList({ plan }: { plan: Plan }) {
  const { send, selected, select, open, spot, waiting, save, download, data } = useApp()
  const [drag, dragging] = useState(''),
    [dragOver, over] = useState('')
  const move = (id: string, index: number) => {
    if (index !== plan.order.indexOf(id) && index >= 0 && index < plan.order.length)
      void send('把' + spot(id).name + '移到第 ' + (index + 1) + ' 站', {
        type: 'edit',
        edit: { type: 'move', id, index }
      })
    dragging('')
    over('')
  }
  return (
    <div className="stops">
      <div className="spread route-summary">
        <h3>北京 · {plan.order.length} 站</h3>
        <span>
          {fmt(plan.start)} – {fmt(plan.end)} · {lengthOf(plan.total)}
        </span>
      </div>
      <p className="route-note">
        {plan.order.length > 1
          ? '在列表里拖动或点箭头调序，地图连线仅示意顺序。'
          : '这里只留一处，可以随时加站。'}
      </p>
      <div className="timeline">
        {plan.rows.map((r, key) => {
          if (r.kind === 'transfer' && r.rail)
            return (
              <details className="plan-train" key={key + '-' + r.rail.from + '-' + r.rail.to}>
                <summary className="ride">
                  <span>{fmt(r.start)}</span>
                  <TrainFront />
                  <small>
                    {r.label.startsWith('回到') ? '返程 · ' : ''}
                    {r.mode}约 {r.minutes} 分钟 · {r.rail.changes ? '换乘 ' + r.rail.changes + ' 次' : '直达'}
                  </small>
                  <ChevronDown />
                </summary>
                <RailCard rail={r.rail} reverse={r.label.startsWith('回到')} compact />
              </details>
            )
          if (r.kind !== 'stop')
            return (
              <div className="ride" key={key}>
                <span>{fmt(r.start)}</span>
                {r.kind === 'transfer' ? r.mode === '步行' ? <Footprints /> : <TrainFront /> : <Coffee />}
                <small>
                  {r.kind === 'transfer'
                    ? (r.label.startsWith('回到') ? r.label + ' · ' : '') +
                      r.mode +
                      '预留 ' +
                      r.minutes +
                      ' 分钟'
                    : r.label + ' · ' + r.minutes + ' 分钟'}
                </small>
              </div>
            )
          const p = spot(r.id!),
            index = plan.order.indexOf(p.id)
          return (
            <div
              data-stop={p.id}
              className={
                'place-row ' + (selected === p.id ? 'active ' : '') + (dragOver === p.id ? 'target' : '')
              }
              key={p.id}
              draggable={!waiting && plan.order.length > 1}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', p.id)
                dragging(p.id)
              }}
              onDragOver={(e) => {
                if (drag) {
                  e.preventDefault()
                  over(p.id)
                }
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (drag) move(drag, index)
              }}
              onDragEnd={() => {
                dragging('')
                over('')
              }}
            >
              <div className="stop-time">
                {fmt(r.start)}
                <span>{fmt(r.end)}</span>
              </div>
              <button className="stop-name" onClick={() => select(p.id)} title={'定位' + p.name}>
                <i>{index + 1}</i>
                <span>
                  <b>{p.name}</b>
                  <small>
                    {r.minutes} 分钟 · {p.cost ? '预留 ' + p.cost + ' 元' : '不预留门票费'}
                  </small>
                </span>
              </button>
              <div className="stop-tools">
                {plan.order.length > 1 && (
                  <>
                    <button
                      className="icon"
                      aria-label={'上移' + p.name}
                      onClick={() => move(p.id, index - 1)}
                      disabled={index === 0 || waiting}
                    >
                      <ArrowUp />
                    </button>
                    <button
                      className="icon"
                      aria-label={'下移' + p.name}
                      onClick={() => move(p.id, index + 1)}
                      disabled={index === plan.order.length - 1 || waiting}
                    >
                      <ArrowDown />
                    </button>
                  </>
                )}
                <button className="icon" aria-label={'调整' + p.name} onClick={() => open('stop', p.id)}>
                  <MoreHorizontal />
                </button>
              </div>
              {(selected === p.id || plan.order.length === 1) && (
                <div className="stop-details">
                  <p>{p.how}</p>
                  <button className="link" onClick={() => open('spot', p.id)}>
                    查看地点与提醒 <ArrowUpRight size={14} />
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <button className="add-stop" onClick={() => open('pick', undefined, 'add')}>
        <Plus />
        加一站
      </button>
      <div className="cost">
        <b>人均预留约 {plan.cost + plan.ride + plan.meal} 元</b>
        <small>
          门票 {plan.cost} · 交通 {plan.ride} · 正餐 {plan.meal}
        </small>
      </div>
      <p className="route-note">按直线距离和建议停留时间估算。未列出的接驳、返程和自选消费另计。</p>
      {plan.warnings.map((x) => (
        <div className="info-note" key={x}>
          <Info />
          {x}
        </div>
      ))}
      <div className="actions plan-actions">
        <button className="primary small" onClick={save}>
          <Bookmark />
          保存行程
        </button>
        <button className="secondary small" onClick={download}>
          <Download />
          长图
        </button>
        <button className="secondary small" onClick={() => open('calendar')}>
          <CalendarDays />
          日历
        </button>
      </div>
    </div>
  )
}
export function PlaceSummary({ p }: { p: Place }) {
  const { turn, open, data, send, spot, waiting, select } = useApp()
  const list = turn?.state.recommendations || []
  const isOther = list.length > 1 && list[0] !== p.id
  const proof = p.sources.filter((s) => s.provider !== 'official')
  return (
    <div className="place-summary">
      {list.length > 1 && (
        <div className="choose-spot">
          {list.map((id, n) => (
            <button key={id} className={id === p.id ? 'current' : ''} onClick={() => select(id)}>
              <i>{n + 1}</i>
              {spot(id).name.split('·')[0]}
            </button>
          ))}
        </div>
      )}
      <div className="spread place-head">
        <div>
          <h3>{titleOf(p)}</h3>
          <div className="rec-sub">
            <span>
              <MapPin />
              {data.areas[p.area]}
            </span>
            <span>
              <TrainFront />
              参考站 · {p.station}
            </span>
          </div>
        </div>
        <button className="icon outlined" aria-label="地点详情" onClick={() => open('spot', p.id)}>
          <ArrowUpRight />
        </button>
      </div>
      {turn?.subject === p.id && !!turn.matches?.length && (
        <div className="actions">
          {turn.matches.map((m) => (
            <span className="tag" key={m}>
              {m}
            </span>
          ))}
        </div>
      )}
      <p>{isOther || turn?.leadOnly ? p.tip : p.how}</p>
      <div className="hint-row">
        <Info />
        <span>{p.risk}</span>
      </div>
      <div className="proof-row">
        <button onClick={() => open('sources', p.id)}>
          <BookOpen />
          资料与口碑 · {p.sources.length} 条<ChevronRight />
        </button>
        <button onClick={() => open('weather', p.id)}>
          <CloudSun />
          天气
        </button>
      </div>
      {data.profile.blocked.includes(p.area) ? (
        <button className="link agency-disabled" onClick={() => open('prefs', undefined, 'areas')}>
          <Landmark size={16} />
          {data.areas[p.area]}文旅转接已关闭 · 管理
        </button>
      ) : (
        <details className="agency-entry" key={p.id}>
          <summary className="spread">
            <b>
              <Landmark />
              {data.areas[p.area]}文旅咨询
            </b>
            <span>
              <small>每次询问前确认</small>
              <ChevronDown size={16} />
            </span>
          </summary>
          <div className="actions">
            {Object.entries(TOPICS).map(([k, label]) => (
              <button
                disabled={waiting}
                key={k}
                onClick={() =>
                  void send('问问' + data.areas[p.area] + '文旅，' + p.name + '的' + label, {
                    type: 'consult',
                    id: p.id,
                    topic: k
                  })
                }
              >
                {label}
              </button>
            ))}
          </div>
        </details>
      )}
      {isOther && (
        <button
          className="primary small"
          onClick={() => void send('换成' + p.name, { type: 'choose', id: p.id })}
        >
          改选这里
          <Check />
        </button>
      )}
    </div>
  )
}
export function TripBoard({ big = false, showList = false }: { big?: boolean; showList?: boolean }) {
  const { turn, plan, selected, select, city, open, spot, send, waiting } = useApp()
  const ids = plan?.order || turn?.state.recommendations || []
  const id = selected || turn?.state.focus || ids[0]
  const target = id && spot(id)
  const peeking = !!plan && id && !ids.includes(id)
  const firstView = !!target && turn?.state.mode !== 'listen'
  const tab = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (big && showList && tab.current) tab.current.scrollIntoView({ block: 'nearest' })
  }, [big, showList])
  const locate = (key: string) => {
    select(key)
    if (plan)
      requestAnimationFrame(() => {
        const panel = tab.current
        const row = panel?.querySelector<HTMLElement>('[data-stop="' + key + '"]')
        if (!panel || !row) return
        const offset = row.getBoundingClientRect().top - panel.getBoundingClientRect().top
        if (offset < 0 || offset + row.offsetHeight > panel.clientHeight)
          panel.scrollTo({
            top: Math.max(0, panel.scrollTop + offset - 14),
            behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth'
          })
      })
  }
  useEffect(() => {
    if (tab.current) tab.current.scrollTop = 0
  }, [plan?.order.join('.'), turn?.id])
  if (!firstView)
    return (
      <div className="tranquil" style={{ backgroundImage: 'url("' + asset('/shore.webp') + '")' }}>
        {turn?.state.mode === 'listen' ? (
          <div className="pause-line">
            <Wind />
            <span>今天，不赶路。</span>
          </div>
        ) : turn ? (
          <Checklist large />
        ) : (
          <div />
        )}
      </div>
    )
  return (
    <div className={'board ' + (big ? 'big' : '')}>
      <div className="map-space">
        <JourneyMap
          city={city}
          ids={ids.length ? ids : [id]}
          point={id}
          route={!!plan}
          select={locate}
          expand={big ? undefined : () => open('map')}
          full={big}
        />
        {!plan && ids.length === 1 && (
          <button className="map-image" onClick={() => open('spot', id)} aria-label="查看实景">
            <img alt={target.view} src={picture(id)} />
          </button>
        )}
      </div>
      <div className="board-content" ref={tab}>
        {peeking && (
          <section className="trip-peek" aria-label="临时查看">
            <button className="peek-place" onClick={() => open('spot', id)}>
              <img src={picture(id)} alt="" />
              <span>
                <b>
                  {target.name}
                  <ChevronRight size={15} />
                </b>
                <small>临时查看 · 尚未加入行程</small>
              </span>
            </button>
            <div className="actions">
              <button type="button" className="secondary small" onClick={() => locate(ids[0])}>
                <Undo2 />
                回到路线
              </button>
              <button
                type="button"
                className="primary small"
                disabled={waiting}
                onClick={() =>
                  void send('把' + target.name + '加进行程', { type: 'edit', edit: { type: 'append', id } })
                }
              >
                <Plus />
                加入行程
              </button>
            </div>
          </section>
        )}
        {plan ? <StopList plan={plan} /> : <PlaceSummary p={target} />}
      </div>
    </div>
  )
}

export function Conversation() {
  const { turns, turn, pending, waiting, open, plan, undo, begin, go, data, provider, spot, selected } =
    useApp()
  const stream = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = stream.current
    if (!el) return
    const scroll = () => {
      const last = el.lastElementChild as HTMLElement | null
      const top = last ? last.offsetTop - 8 : el.scrollHeight
      el.scrollTo({
        top: Math.min(top, el.scrollHeight - el.clientHeight),
        behavior: turns.length > 1 ? 'smooth' : 'auto'
      })
    }
    const id = requestAnimationFrame(scroll)
    return () => cancelAnimationFrame(id)
  }, [turn?.id, turn?.reply, waiting])
  const hasSpot = turn?.state.focus && turn.state.mode !== 'listen'
  return (
    <main className="chat-layout">
      <section className="chat-column" aria-label="和小遇聊聊">
        <div className="chat-toolbar">
          <button className="back icon" aria-label="回首页" onClick={() => go('home')}>
            <ArrowLeft />
          </button>
          <div>
            <h2>{turn?.state.mode === 'listen' ? '慢慢聊' : '和小遇聊聊'}</h2>
            <span>
              {data.offline
                ? '离线体验'
                : data.user
                  ? data.profile.auto
                    ? '仅按设置提取旅行偏好'
                    : '对话内容不留存'
                  : '访客对话不留存'}
            </span>
          </div>
          <div className="tools-right">
            {turns.length > 1 && (
              <button
                className="icon"
                title="回到上一轮"
                disabled={waiting}
                aria-label="回到上一轮"
                onClick={undo}
              >
                <Undo2 />
              </button>
            )}
            <button className="check-button" onClick={() => open('check')}>
              <Leaf />
              我的想法 <span>{turn?.check.items.length || 0}</span>
            </button>
          </div>
        </div>
        <div className="stream" ref={stream} aria-live="polite" aria-busy={waiting}>
          {turns.map((v, i) => (
            <Message key={v.id} v={v} latest={i === turns.length - 1 && !waiting} />
          ))}
          {waiting && (
            <article className="sending">
              {pending && (
                <div className="mine">
                  <span>{pending}</span>
                </div>
              )}
              <div className="from-ai">
                <div className="avatar">
                  <Bird size={28} />
                </div>
                <div className="typing" role="status" aria-label="小遇正在思考">
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            </article>
          )}
        </div>
        <div className="write-zone">
          {hasSpot && (
            <button className="mobile-board" onClick={() => open('map')}>
              <Map size={16} />
              {plan && selected && !plan.order.includes(selected)
                ? '临时查看 · ' + titleOf(spot(selected)) + '与原路线'
                : plan
                  ? '查看 ' + plan.order.length + ' 站行程与地图'
                  : spot(selected || turn!.state.focus!).name + ' · 看地图与文旅咨询'}
              <ChevronRight size={15} />
            </button>
          )}
          <Composer />
          <p>开放安排和路况可能变化，请以出发时的官方信息为准。</p>
        </div>
      </section>
      <aside className="context-board" aria-label="旅行手记">
        <TripBoard />
      </aside>
    </main>
  )
}
