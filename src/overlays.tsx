import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  CloudSun,
  Compass,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Feather,
  FlaskConical,
  Heart,
  History,
  Info,
  Landmark,
  Leaf,
  LogIn,
  LogOut,
  Map,
  MapPin,
  MessageCircle,
  Minus,
  NotebookTabs,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrainFront,
  Trash2,
  UserRound,
  X
} from 'lucide-react'
import { useApp, type Sheet } from './context'
import { api } from './transport'
import {
  asset,
  dateBJ,
  dayText,
  errorText,
  fmt,
  FIRST,
  gaode,
  lengthOf,
  picture,
  sortedSources,
  SOURCE,
  STRATEGIES,
  titleOf,
  TOPICS,
  URL_APP,
  type Account,
  type Dict,
  type Journey,
  type Place,
  type Plan,
  type Profile,
  type Source,
  type Trip,
  type Turn,
  type Weather
} from './model'
import { Bird, Fav } from './pages'
import { TripBoard } from './conversation'
import { calendar } from './export'
import { Studio } from './studio'
import { EvidenceSummary } from './proof'
const Study = lazy(() => import('./study').then(({ Study }) => ({ default: Study })))
const captions: Record<Sheet, string> = {
  login: '我的行遇',
  prefs: '旅行偏好',
  choice: '选择对话方式',
  model: '对话方式',
  spot: '地点手记',
  map: '地图与行程',
  check: '这次想怎么过',
  sources: '资料与口碑',
  score: '聊得怎么样？',
  studio: '文旅工作台',
  study: '对话实验室',
  details: '本轮对话',
  about: '关于行遇',
  calendar: '带走行程',
  weather: '天气预报',
  more: '行遇',
  stop: '调整这一站',
  pick: '选择',
  history: '旅行记录'
}
export function Overlays() {
  const { panel, close, spot, turn, turns, plan } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const { kind, id, tab } = panel!
  const p = id && spot(id)
  const current = turns.find((v) => v.id === panel?.turn) || turn
  const title =
    kind === 'pick'
      ? tab === 'date'
        ? '什么时候出发'
        : tab === 'add'
          ? '给行程加一站'
          : '从哪里出发'
      : kind === 'map'
        ? !plan
          ? '去处与地图'
          : '行程与地图'
        : captions[kind]
  useLayoutEffect(() => {
    const dlg = ref.current!,
      y = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dlg.showModal()
    return () => {
      dlg.close()
      document.body.style.overflow = y
    }
  }, [])
  return (
    <dialog
      className={'sheet sheet-' + kind}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet-inner">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon sheet-close" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="sheet-body">
          {kind === 'more' ? (
            <MenuPanel />
          ) : kind === 'login' ? (
            <Login />
          ) : kind === 'prefs' ? (
            <Preferences />
          ) : kind === 'choice' || kind === 'model' ? (
            <Models />
          ) : kind === 'spot' && p ? (
            <Spot p={p} />
          ) : kind === 'map' ? (
            <TripBoard big showList={tab === 'plan'} />
          ) : kind === 'check' ? (
            <CheckPanel />
          ) : kind === 'sources' && p ? (
            <Sources p={p} />
          ) : kind === 'score' && current ? (
            <Score v={current} />
          ) : kind === 'studio' ? (
            <Studio />
          ) : kind === 'study' ? (
            <Suspense
              fallback={
                <p className="intro" role="status">
                  正在加载对话对照…
                </p>
              }
            >
              <Study />
            </Suspense>
          ) : kind === 'details' && current ? (
            <Details v={current} />
          ) : kind === 'calendar' ? (
            <Export />
          ) : kind === 'weather' && p ? (
            <Forecast p={p} />
          ) : kind === 'stop' && p ? (
            <EditStop p={p} />
          ) : kind === 'pick' ? (
            <Picker />
          ) : (
            <About />
          )}
        </div>
      </div>
    </dialog>
  )
}
function MenuPanel() {
  const { data, go, open, turns, begin } = useApp()
  return (
    <div className="menu-list">
      <button onClick={() => go(turns.length ? 'chat' : 'home')}>
        <MessageCircle />
        和小遇聊聊
        <ChevronRight />
      </button>
      <button onClick={() => go('discover')}>
        <Compass />
        探索北京
        <ChevronRight />
      </button>
      <button onClick={() => go('trips')}>
        <Heart />
        我的旅行
        <ChevronRight />
      </button>
      <button onClick={() => open('prefs')}>
        <SlidersHorizontal />
        旅行偏好
        <ChevronRight />
      </button>
      <button onClick={() => open('model')}>
        <Sparkles />
        对话方式
        <ChevronRight />
      </button>
      <button onClick={() => open('study')}>
        <FlaskConical />
        对话实验室
        <ChevronRight />
      </button>
      <button onClick={() => open('studio')}>
        <Landmark />
        文旅工作台
        <ChevronRight />
      </button>
      <button onClick={() => open('about')}>
        <Info />
        关于与来源
        <ChevronRight />
      </button>
      {!data.user && (
        <button onClick={() => open('login')}>
          <UserRound />
          登录或注册
          <ChevronRight />
        </button>
      )}
      {!!turns.length && (
        <button onClick={begin}>
          <Plus />
          新对话
          <ChevronRight />
        </button>
      )}
    </div>
  )
}
export function FullVersion({ message }: { message: string }) {
  return (
    <div className="fullversion">
      <div className="big-avatar">
        <Bird size={50} />
      </div>
      <h3>在本机完整版继续</h3>
      <p>{message}</p>
      <p>
        先双击项目里的 <b>start.cmd</b> 启动服务，再打开下方链接。离线页的聊天不会转过去。
      </p>
      <a className="primary" href={URL_APP} target="_blank" rel="noreferrer">
        打开本机完整版 <ArrowUpRight />
      </a>
    </div>
  )
}
function Models() {
  const { data, provider, useModel, panel } = useApp()
  if (data.offline) return <FullVersion message="离线页只运行北京本地对话策略，不能调用北邮模型。" />
  const choice = panel?.kind === 'choice'
  return (
    <div className="form-stack">
      <p className="intro">
        {choice ? '发送前，选一种你觉得舒服的聊天方式。这一页只需选一次。' : '切换后，从下一条消息开始生效。'}
      </p>
      {data.info.providers.map((m) => (
        <button
          className={'option-box ' + (provider === m.id ? 'chosen' : '')}
          key={m.id}
          onClick={() => useModel(m.id)}
        >
          <Sparkles />
          <span>
            <b>
              {choice ? '使用' : '切换到'}
              {m.name} AI
            </b>
            <small>
              {m.model}
              {m.effort ? ' · ' + m.effort : ''}
            </small>
            <p>
              将这句话、上一轮总结的偏好和候选去处发送给{m.name}
              模型。项目会先遮挡常见敏感信息，服务方按自身规则处理数据。
            </p>
          </span>
          <ArrowRight />
        </button>
      ))}
      <button
        className={'option-box ' + (provider === 'local' ? 'chosen' : '')}
        onClick={() => useModel('local')}
      >
        <Feather />
        <span>
          <b>仅用本地对话</b>
          <p>由本机识别常见心情和地点。不调用模型，不消耗额度，复杂表达可能听不懂。</p>
        </span>
        <ArrowRight />
      </button>
      {!data.info.providers.length && (
        <div className="info-note">
          <Info />
          本机暂未配置模型，运行项目附带的校内密钥导入脚本，重启后即可使用。
        </div>
      )}
      <small className="row">
        <ShieldCheck size={17} />
        地点与行程由本机计算。文旅转接每次另行确认。
      </small>
    </div>
  )
}
function Login() {
  const { data, account, close, toast, panel, turn, journeys, plan } = useApp()
  const [register, mode] = useState(false),
    [name, setName] = useState(''),
    [pw, password] = useState(''),
    [show, see] = useState(false),
    [error, setError] = useState(''),
    [busy, loading] = useState(false)
  const [copy, setCopy] = useState(false)
  if (data.offline) return <FullVersion message="账号、偏好保存和文旅接入需要本机服务。离线体验无需登录。" />
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError('')
    loading(true)
    try {
      const a = await api<Account>(register ? 'register' : 'login', { name, password: pw })
      account(a)
      if (copy)
        for (const key of data.profile.favorites.filter((x) => !a.profile.favorites.includes(x))) {
          a.profile = await api<Profile>('preferences', { action: 'favorite', key })
          account({ ...a })
        }
      if (panel?.tab === 'save' && turn && plan) {
        journeys(await api<Journey[]>('trips/save', { state: { ...turn.state, effective: turn.effective } }))
        toast('已登录并保存行程')
      } else toast((register ? '欢迎来到行遇，' : '欢迎回来，') + a.user?.name)
      close()
    } catch (err) {
      setError(errorText(err))
    } finally {
      loading(false)
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      <div className="login-top">
        <Bird size={52} />
        <h3>{register ? '在行遇留个位置' : '欢迎回来'}</h3>
        <p>用本机账号收藏喜欢的去处，随时接着上次的行程。</p>
      </div>
      <label className="field">
        昵称
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="2–20 个字，请勿填写真实姓名或电话"
          autoComplete="username"
          required
          minLength={2}
          maxLength={20}
        />
      </label>
      <label className="field">
        密码
        <div className="password-box">
          <input
            type={show ? 'text' : 'password'}
            value={pw}
            onChange={(e) => password(e.target.value)}
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={8}
            maxLength={100}
            required
            placeholder="至少 8 位"
          />
          <button
            className="icon"
            type="button"
            aria-label={show ? '隐藏密码' : '显示密码'}
            onClick={() => see(!show)}
          >
            {show ? <EyeOff /> : <Eye />}
          </button>
        </div>
      </label>
      {data.profile.favorites.length > 0 && (
        <label className="checkline">
          <input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} />
          把这页的 {data.profile.favorites.length} 个收藏加到账号
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="primary">
        {busy ? '稍等片刻…' : register ? '注册并登录' : '登录'}
        <ArrowRight />
      </button>
      <button
        className="link"
        type="button"
        onClick={() => {
          mode(!register)
          setError('')
        }}
      >
        {register ? '已有账号，去登录' : '还没有账号？注册一个'}
      </button>
    </form>
  )
}

function Picker() {
  const { data, panel, spot, plan, send, filters, setFilters, close } = useApp()
  const tab = panel?.tab
  const [query, search] = useState(''),
    [date, choose] = useState(filters.date || '')
  const setOrigin = (v?: string) => {
    setFilters({ ...filters, origin: v })
    close()
  }
  const setDate = (v?: string) => {
    setFilters({ ...filters, date: v })
    close()
  }
  if (tab === 'date')
    return (
      <div className="form-stack">
        <p className="intro">日期可以先留空。选好后，小遇会留意周一可能闭馆的去处。</p>
        <div className="date-options">
          {[0, 1, 2].map((n) => (
            <button
              className={date === dateBJ(n) ? 'sel secondary' : 'secondary'}
              key={n}
              onClick={() => setDate(dateBJ(n))}
            >
              {['今天', '明天', '后天'][n]}
              <small>{dateBJ(n).slice(5).replace('-', ' / ')}</small>
            </button>
          ))}
        </div>
        <label className="field">
          自己挑一天
          <input type="date" value={date} min={dateBJ()} onChange={(e) => choose(e.target.value)} />
        </label>
        <div className="spread">
          <button className="link" onClick={() => setDate()}>
            暂时不定
          </button>
          <button className="primary" disabled={date < dateBJ()} onClick={() => setDate(date)}>
            确定
          </button>
        </div>
      </div>
    )
  const add = tab === 'add'
  const stops = FIRST.map(spot).filter(
    (p) =>
      !plan?.order.includes(p.id) &&
      [p.name, p.station, data.areas[p.area], ...p.aliases].some((s) => s.includes(query))
  )
  const origins = Object.keys(data.origins).filter((s) =>
    !query
      ? !data.originTips.includes(s)
      : s.includes(query.replace(/地铁站$/, '')) ||
        s + '站' === query ||
        (s.startsWith('北邮') && query.includes('北京邮电大学'))
  )
  return (
    <div className="picker">
      <p className="intro">
        {add
          ? '我会重新检查时间和预算，排不下就保留原行程。'
          : '一个地铁站或校区就够了。只估算大致路程，不读取定位。'}
      </p>
      <div className="search">
        <Search size={18} />
        <input
          aria-label={add ? '查找可加入的地点' : '查找出发地'}
          autoFocus
          value={query}
          placeholder={add ? '输入地点名或区名' : '搜索地铁站、北邮、清华…'}
          onChange={(e) => search(e.target.value.trim())}
        />
      </div>
      {add ? (
        <div className="tiny-results">
          {stops.map((p) => (
            <button
              key={p.id}
              onClick={() =>
                void send('再加一站，' + p.name, { type: 'edit', edit: { type: 'append', id: p.id } })
              }
            >
              <img src={picture(p.id)} alt="" />
              <span>
                <b>{p.name}</b>
                <small>
                  {data.areas[p.area]} · 至少 {p.min} 分钟
                </small>
              </span>
              <Plus />
            </button>
          ))}
        </div>
      ) : (
        <>
          {!query && (
            <>
              <button className="link" onClick={() => setOrigin()}>
                不指定出发地
              </button>
              <h4>常用地点</h4>
              <div className="select-pills">
                {data.originTips.map((v) => (
                  <button
                    className={v === filters.origin ? 'chosen' : ''}
                    key={v}
                    onClick={() => setOrigin(v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </>
          )}
          <h4>{query ? '搜索结果' : '其他出发地'}</h4>
          <div className="origin-list">
            {origins.map((v) => (
              <button key={v} onClick={() => setOrigin(v)}>
                <MapPin size={15} />
                {v}
                {v === filters.origin && <Check size={14} />}
              </button>
            ))}
          </div>
        </>
      )}
      {!(add ? stops : origins).length && <p className="intro">暂时没有找到。可以换个附近的地铁站试试。</p>}
    </div>
  )
}
function Spot({ p }: { p: Place }) {
  const { data, turn, plan, send, open, waiting } = useApp()
  const [area, city] = [p.area, data.areas[p.area]]
  const proof = p.sources.find((s) => s.provider !== 'official')
  return (
    <div className="spot-panel">
      <figure className="spot-cover">
        <img alt={p.view} src={picture(p.id)} />
        <Fav p={p} />
        <figcaption>{p.view}</figcaption>
      </figure>
      <div className="spot-content">
        <h2>{titleOf(p)}</h2>
        <div className="rec-sub">
          <span>
            <MapPin />
            {city}
          </span>
          <span>
            <Clock3 />
            {p.min}–{p.stay} 分钟
          </span>
          <span>
            <TrainFront />
            参考站 · {p.station}
          </span>
        </div>
        <div className="actions">
          {p.tags
            .filter((t) => data.tags[t] && !['mon', 'stairs'].includes(t))
            .slice(0, 5)
            .map((t) => (
              <span className="tag" key={t}>
                {data.tags[t]}
              </span>
            ))}
        </div>
        <h3>{p.title}</h3>
        <p>{p.tip}</p>
        <h4>可以这样走</h4>
        <p>{p.how}</p>
        <div className="hint-row">
          <Info />
          {p.risk}
        </div>
        <div className="spot-stats">
          <span>
            建议到访
            <b>
              {fmt(p.start)} – {fmt(p.end)}
            </b>
          </span>
          <span>
            门票预留<b>{p.cost ? '约 ' + p.cost + ' 元' : '按免门票安排'}</b>
          </span>
        </div>
        <small>这里是规划建议。实际票价、预约和开放时间请以当日公告为准。</small>
        <div className="spot-links">
          <button onClick={() => open('sources', p.id)}>
            <BookOpen />
            资料、口碑与图片来源 <ChevronRight />
          </button>
          <a href={gaode(p)} target="_blank" rel="noreferrer">
            <MapPin />
            在高德地图搜索 <ArrowUpRight />
          </a>
          <button onClick={() => open('weather', p.id)}>
            <CloudSun />
            看天气 <ChevronRight />
          </button>
          <button
            disabled={waiting}
            onClick={() =>
              void send('想问问' + city + '文旅，' + p.name + '的开放安排', {
                type: 'consult',
                id: p.id,
                topic: 'hours'
              })
            }
          >
            <Landmark />
            咨询{city}文旅 <ChevronRight />
          </button>
        </div>
        <small>
          照片由{' '}
          <a href={p.photo.source} target="_blank" rel="noreferrer">
            {p.photo.artist || 'Wikimedia Commons'}
          </a>{' '}
          提供 · {p.photo.license}
        </small>
      </div>
      <div className="sticky-actions">
        <button
          className="secondary"
          onClick={() =>
            void send(
              '看看' + p.name,
              plan ? { type: 'ask', question: 'map', id: p.id } : { type: 'choose', id: p.id }
            )
          }
        >
          <Map />
          看地图
        </button>
        {plan && !plan.order.includes(p.id) ? (
          <button
            className="primary"
            onClick={() => void send('加上' + p.name, { type: 'edit', edit: { type: 'append', id: p.id } })}
          >
            <Plus />
            加进行程
          </button>
        ) : (
          <button
            className="primary"
            onClick={() => void send('就去' + p.name, { type: 'plan', id: p.id, only: true })}
          >
            就去这里
            <ArrowRight />
          </button>
        )}
      </div>
    </div>
  )
}
function Sources({ p }: { p: Place }) {
  const { data, open, send, waiting, turn } = useApp()
  const topic = (turn?.subject === p.id && turn.helpTopic) || 'hours'
  const [result, update] = useState<{ links: Source[]; fetched: string } | null>(null)
  const [error, fail] = useState(''),
    [busy, pending] = useState(false)
  const current = sortedSources(p, data.profile.weights)
  const search = async () => {
    pending(true)
    fail('')
    try {
      update(await api('latest', { city: p.area, place: p.id, topic }))
    } catch (e) {
      fail(errorText(e))
    } finally {
      pending(false)
    }
  }
  return (
    <div className="form-stack proof-panel">
      <div>
        <h3>{p.name}</h3>
        <p className="intro">{p.sources[0].note}</p>
      </div>
      <div className="hint-row">
        <Info />
        {p.risk}
      </div>
      <p className="caption">
        资料整理于 {data.checkedOn}。游客摘记不能代表实时客流。按你的信源偏好排序，保留不同意见。
      </p>
      <EvidenceSummary place={p} />
      {current.map((r, i) => (
        <a key={r.url + i} className="evidence" href={r.url} target="_blank" rel="noreferrer">
          <div className="spread">
            <span className={'tag ' + (r.provider !== 'official' ? 'viewpoint' : '')}>
              {SOURCE[r.provider]} · {r.relation}
            </span>
            <ArrowUpRight size={17} />
          </div>
          <b>{r.label}</b>
          <p>{r.note}</p>
          <small>{new URL(r.url).hostname}</small>
        </a>
      ))}
      <h4>实景照片</h4>
      <div className="license">
        <img src={picture(p.id)} alt={p.view} />
        <div>
          <a href={p.photo.source} target="_blank" rel="noreferrer">
            {p.photo.title} ↗
          </a>
          <small>
            {p.photo.artist} ·{' '}
            {p.photo.terms ? (
              <a href={p.photo.terms} target="_blank" rel="noreferrer">
                {p.photo.license}
              </a>
            ) : (
              p.photo.license
            )}
          </small>
          <small>Wikimedia Commons · 转码并适配画幅</small>
        </div>
      </div>
      <div className="actions">
        <button className="secondary small" onClick={() => open('prefs', undefined, 'weights')}>
          调整信源偏好
        </button>
        {!data.profile.blocked.includes(p.area) && !turn?.state.decline && (
          <button
            className="secondary small"
            disabled={waiting}
            onClick={() =>
              void send('想问问当地文旅，' + p.name + '的' + TOPICS[topic], {
                type: 'consult',
                id: p.id,
                topic
              })
            }
          >
            <Landmark />
            咨询文旅 · {TOPICS[topic]}
          </button>
        )}
      </div>
      {data.info.webSearch && data.user && (
        <>
          <button className="soft" onClick={search} disabled={busy}>
            <RefreshCw />
            {busy ? '正在查找…' : '用智谱搜索核对近期政府公告'}
          </button>
          <small>只提交地区、去处名称和「{TOPICS[topic]}」。按部署者配置计费。</small>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {result && (
        <>
          <small>{new Date(result.fetched).toLocaleString()} · 本次检索</small>
          {result.links.length ? (
            result.links.map((r) => (
              <a className="evidence" key={r.url} href={r.url} target="_blank" rel="noreferrer">
                <b>{r.label}</b>
                <p>{r.note}</p>
              </a>
            ))
          ) : (
            <p>本次没有检索到可用公告。</p>
          )}
        </>
      )}
    </div>
  )
}

function CheckPanel() {
  const { data, send, turn, waiting } = useApp()
  const [t, set] = useState<Trip>(turn?.effective || { goals: [], avoid: [] })
  const [error, fail] = useState('')
  const change = (patch: Partial<Trip>) => {
    fail('')
    set((old) => ({ ...old, ...patch }))
  }
  const setKey = (k: string, v: unknown) => {
    const patch: Partial<Trip> = { [k]: v }
    if (k === 'park' && v) patch.noParks = false
    if (k === 'noParks' && v) patch.park = false
    if (v && ['walkOnly', 'fewChanges', 'directRail', 'noRail'].includes(k)) {
      for (const key of ['walkOnly', 'fewChanges', 'directRail', 'noRail'] as const) patch[key] = key === k
    }
    if (k === 'walkOnly' && v) patch.near = true
    if (k === 'rain' && v) {
      patch.outside = false
      patch.goals = t.goals.filter((g) => g !== 'outdoor')
      patch.avoid = t.avoid.filter((g) => g !== 'indoor')
    }
    if (k === 'crowd' && v) {
      patch.goals = t.goals.filter((g) => g !== 'lively')
      patch.avoid = t.avoid.filter((g) => g !== 'quiet')
      if (t.need === 'energy') patch.need = undefined
    }
    if (k === 'free' && !v && t.budget === 0) patch.budget = undefined
    if (k === 'budget' && t.budget === 0 && !v) patch.free = false
    if (k === 'end' || k === 'date') patch.departureAt = undefined
    if (k === 'departureAt' && !v) patch.end = undefined
    if (k === 'party' && v === 'solo') patch.people = 1
    if (k === 'party' && v !== 'solo' && t.party === 'solo') patch.people = undefined
    change(patch)
  }
  const visible =
    turn?.check.items.filter((x) => {
      if (x.key === 'goals' || x.key === 'avoid') return t[x.key].includes(x.raw)
      const k = x.key as keyof Trip
      return t[k] !== undefined && t[k] === turn.effective[k]
    }) || []
  const toggle = (key: string) => {
    const yes = t.goals.includes(key)
    let gs = t.goals.filter((g) => g !== key)
    if (!yes) gs.push(key)
    const patch: Partial<Trip> = { goals: gs, avoid: t.avoid.filter((g) => g !== key) }
    if (['water', 'riverbank', 'lakeside'].includes(key)) {
      if (yes) patch.goals = gs.filter((g) => !['water', 'riverbank', 'lakeside'].includes(g))
      else patch.avoid = t.avoid.filter((g) => g !== 'water')
    }
    if (key === 'sit' && yes) {
      patch.short = false
      if (t.need === 'rest') patch.need = undefined
    }
    if (key === 'walk' && !yes) patch.short = false
    if (key === 'walk' && yes && t.need === 'move') patch.need = undefined
    if (key === 'quiet' || key === 'lively') {
      patch.goals = gs.filter((g) => g !== (key === 'quiet' ? 'lively' : 'quiet'))
      patch.crowd = key === 'quiet' && !yes
      patch.need = !yes ? (key === 'quiet' ? 'unwind' : 'energy') : undefined
    }
    if (key === 'indoor' || key === 'outdoor') {
      patch.goals = gs.filter((g) => g !== (key === 'indoor' ? 'outdoor' : 'indoor'))
      patch.avoid = t.avoid.filter((g) => g !== 'indoor' && g !== 'outdoor')
      patch.outside = key === 'outdoor' && !yes
      if (patch.outside) patch.rain = false
    }
    change(patch)
  }
  const save = () => {
    for (const [key, name, min, max] of [
      ['duration', '可用时间', 5, 900],
      ['budget', '每人预算', 0, 99000],
      ['radius', '直线半径', 0.001, 100],
      ['travelLimit', '单程时间', 1, 180],
      ['people', '同行人数', 1, 50]
    ] as const) {
      const n = t[key]
      if (key === 'radius') {
        if (
          n != null &&
          (!Number.isFinite(n) || n < min || n > max || Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6)
        ) {
          fail('半径可填 0.001 到 100 公里，最多三位小数。')
          return
        }
        continue
      }
      if (n !== undefined && (!Number.isInteger(n) || n < min || n > max)) {
        fail(name + '请填 ' + min + ' 至 ' + max + ' 之间的整数。')
        return
      }
    }
    if (t.date && t.date < dateBJ()) {
      fail('出发日期已过，请选择今天或之后的日期。')
      return
    }
    if (t.party === 'solo' && t.people && t.people > 1) {
      fail('同行人数超过一人，请调整同行人或人数。')
      return
    }
    if (t.goals.length > 8) {
      fail('先挑最在意的八种体验就好。')
      return
    }
    if (t.start != null && t.end != null && t.start >= t.end) {
      fail('结束时间要晚于出发时间。')
      return
    }
    void send('按这些想法再看看', { type: 'set', patch: t })
  }
  const drop = (k: string, raw: string) => {
    if (k === 'goals') toggle(raw)
    else if (k === 'avoid') change({ avoid: t.avoid.filter((v) => v !== raw) })
    else setKey(k, undefined)
  }
  return (
    <div className="form-stack">
      <p className="intro">只影响这次对话。灰色小字标出了小遇的推测和账户偏好，点 × 可以去掉。</p>
      {!!visible.length && (
        <div className="listen-tags">
          {visible.map((x) => (
            <button key={x.key + x.raw} onClick={() => drop(x.key, x.raw)}>
              {x.kind !== '明确' && <small>{x.kind}</small>}
              {x.value}
              <X />
            </button>
          ))}
        </div>
      )}
      {turn?.check.missing && <small>现在还想了解「{turn.check.missing}」，不填也可以。</small>}
      <label className="field">
        更想怎样度过
        <select value={t.need || ''} onChange={(e) => change({ need: e.target.value || undefined })}>
          <option value="">先不确定</option>
          {Object.entries(data.needs).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <div>
        <h4>喜欢的体验</h4>
        <div className="select-pills">
          {Object.entries(data.goals)
            .filter(([k]) => !['riverbank', 'lakeside'].includes(k))
            .map(([k, v]) => (
              <button
                className={t.goals.includes(k) ? 'chosen' : ''}
                aria-pressed={t.goals.includes(k)}
                onClick={() => toggle(k)}
                key={k}
              >
                {v}
              </button>
            ))}
        </div>
      </div>
      <div className="fields">
        <label className="field">
          出发地
          <select value={t.origin || ''} onChange={(e) => change({ origin: e.target.value || undefined })}>
            <option value="">先不填</option>
            {Object.keys(data.origins).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          想去的区域
          <select value={t.area || ''} onChange={(e) => change({ area: e.target.value || undefined })}>
            <option value="">不限区域</option>
            {Object.entries(data.areas).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {(['party', 'pace'] as const).map((k, i) => (
          <label className="field" key={k}>
            {i ? '节奏' : '同行人'}
            <select value={t[k] || ''} onChange={(e) => setKey(k, e.target.value || undefined)}>
              <option value="">先不指定</option>
              {Object.entries(i ? data.paces : data.parties).map(([a, b]) => (
                <option value={a} key={a}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="field">
          哪一天
          <input
            type="date"
            min={dateBJ()}
            value={t.date || ''}
            onChange={(e) => setKey('date', e.target.value)}
          />
        </label>
        <label className="field">
          可用时间（分钟）
          <input
            type="number"
            placeholder="先不定"
            value={t.duration ?? ''}
            min={5}
            max={900}
            onChange={(e) => change({ duration: e.target.value ? +e.target.value : undefined })}
          />
        </label>
        {(['start', 'end'] as const).map((k, i) => (
          <label className="field" key={k}>
            {i ? '最晚结束' : '几点出发'}
            <input
              type="time"
              value={t[k] != null ? fmt(t[k]) : ''}
              onChange={(e) =>
                setKey(
                  k,
                  e.target.value
                    ? Number(e.target.value.slice(0, 2)) * 60 + Number(e.target.value.slice(3))
                    : undefined
                )
              }
            />
          </label>
        ))}
        <label className="field">
          每人预算（元）
          <input
            type="number"
            min={0}
            max={99000}
            placeholder="先不定"
            value={t.budget ?? ''}
            onChange={(e) =>
              change({ budget: e.target.value ? +e.target.value : undefined, free: e.target.value === '0' })
            }
          />
        </label>
      </div>
      <details>
        <summary>路程与同行人数（选填）</summary>
        <div className="fields">
          <label className="field">
            直线半径（公里）
            <input
              type="number"
              min={0.001}
              step={0.001}
              max={100}
              placeholder="不限"
              value={t.radius ?? ''}
              onChange={(e) => change({ radius: e.target.value ? +e.target.value : undefined })}
            />
          </label>
          <label className="field">
            单程上限（分钟）
            <input
              type="number"
              min={1}
              max={180}
              placeholder="不限"
              value={t.travelLimit ?? ''}
              onChange={(e) => change({ travelLimit: e.target.value ? +e.target.value : undefined })}
            />
          </label>
          <label className="field">
            同行人数（含自己）
            <input
              type="number"
              min={1}
              max={50}
              placeholder="先不定"
              value={t.people ?? ''}
              onChange={(e) => change({ people: e.target.value ? +e.target.value : undefined })}
            />
          </label>
        </div>
        <small>距离和单程时间需要出发地才能估算。</small>
      </details>
      <div>
        <h4>额外考虑</h4>
        <div className="select-pills">
          {Object.entries(data.flags)
            .filter(([k]) => k !== 'outside')
            .map(([k, v]) => (
              <button
                key={k}
                className={t[k as keyof Trip] ? 'chosen' : ''}
                aria-pressed={!!t[k as keyof Trip]}
                onClick={() => setKey(k, !t[k as keyof Trip])}
              >
                {v}
              </button>
            ))}
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="sticky-actions">
        <button
          className="link"
          onClick={() => {
            set({ goals: [], avoid: [] })
            fail('')
          }}
        >
          清空条件
        </button>
        <button className="primary" disabled={waiting} onClick={save}>
          按这些想法看看 <ArrowRight />
        </button>
      </div>
    </div>
  )
}
function EditStop({ p }: { p: Place }) {
  const { plan, send, spot } = useApp()
  const [minutes, time] = useState(plan?.rows.find((r) => r.id === p.id)?.minutes || p.stay)
  const [to, pick] = useState('')
  const edit = (e: Record<string, unknown>, text: string) =>
    void send(text, { type: 'edit', edit: { id: p.id, ...e } })
  return (
    <div className="form-stack">
      <h3>{p.name}</h3>
      <label className="field">
        停留时间（分钟）
        <input type="number" min={p.min} max={360} value={minutes} onChange={(e) => time(+e.target.value)} />
        <small>建议至少 {p.min} 分钟，最多预留 6 小时。</small>
      </label>
      <button
        className="primary"
        disabled={minutes < p.min || minutes > 360}
        onClick={() => edit({ type: 'duration', minutes }, p.name + '停留 ' + minutes + ' 分钟')}
      >
        改停留时间
      </button>
      <label className="field">
        换一个去处
        <select value={to} onChange={(e) => pick(e.target.value)}>
          <option value="">从北京地点里选一处</option>
          {FIRST.filter((k) => !plan?.order.includes(k)).map((k) => (
            <option key={k} value={k}>
              {spot(k).name}
            </option>
          ))}
        </select>
      </label>
      <button
        className="secondary"
        disabled={!to}
        onClick={() => edit({ type: 'replace', old: p.id, id: to }, '把' + p.name + '换成' + spot(to).name)}
      >
        替换这一站
      </button>
      {plan && plan.order.length > 1 && (
        <button className="quiet-link" onClick={() => edit({ type: 'remove' }, '去掉' + p.name)}>
          <Trash2 />
          去掉这一站
        </button>
      )}
    </div>
  )
}

function Forecast({ p }: { p: Place }) {
  const { turn, data, send } = useApp()
  const [date, choose] = useState(
    (turn?.effective.date || '') >= dateBJ() && turn!.effective.date! <= dateBJ(6)
      ? turn!.effective.date!
      : dateBJ()
  )
  const [weather, set] = useState<Weather | null>(null),
    [busy, loading] = useState(false),
    [error, fail] = useState('')
  const check = async () => {
    loading(true)
    fail('')
    try {
      set(await api<Weather>('weather', { city: p.area, place: p.id, date }))
    } catch (e) {
      fail(errorText(e))
    } finally {
      loading(false)
    }
  }
  return (
    <div className="form-stack">
      <h3>{p.name}</h3>
      {data.offline ? (
        <p className="intro">离线时不能获取实时预报。你仍然可以先试试室内备选。</p>
      ) : (
        <>
          <p className="intro">
            查看未来 7 天内的一天。只向 Open-Meteo 查询地点附近的预报，不使用你的实际位置。
          </p>
          <label className="field">
            日期
            <input
              type="date"
              min={dateBJ()}
              max={dateBJ(6)}
              value={date}
              onChange={(e) => {
                choose(e.target.value)
                set(null)
              }}
            />
          </label>
          <button className="primary" disabled={busy || date < dateBJ() || date > dateBJ(6)} onClick={check}>
            <CloudSun />
            {busy ? '正在查天气…' : '获取天气'}
          </button>
          {weather && (
            <div className="inset">
              <h3>
                {weather.label} · {weather.low}° – {weather.high}°C
              </h3>
              <p>
                {weather.day} · 最高降水概率 {weather.rain}%
              </p>
              <small>
                {new Date(weather.fetched).toLocaleString()} ·{' '}
                <a href={weather.url} target="_blank" rel="noreferrer">
                  Open-Meteo ↗
                </a>
              </small>
            </div>
          )}
          {error && <p className="error">{error}</p>}
        </>
      )}
      <button className="secondary" onClick={() => void send('如果下雨，换成室内的去处吧')}>
        先看看雨天方案
        <ArrowRight />
      </button>
    </div>
  )
}
function Export() {
  const { data, download, turn, plan, send, toast } = useApp()
  const [date, choose] = useState(turn?.effective.date || dateBJ()),
    [busy, working] = useState(false),
    [error, fail] = useState('')
  const ics = async () => {
    if (!turn || !plan) return
    working(true)
    fail('')
    try {
      const test = await api<Plan>('preview', {
        state: { ...turn.state, effective: { ...turn.effective, date } }
      })
      if (!test.ok) {
        fail(test.error || '这一天需要调整路线。')
        return
      }
      calendar(test, data, date)
      toast('日历文件已生成，可导入手机日历')
    } catch (e) {
      fail(errorText(e))
    } finally {
      working(false)
    }
  }
  if (!plan) return <p>先安排一次出行。</p>
  return (
    <div className="form-stack">
      <h3>北京 · {plan.order.length} 站</h3>
      <p className="intro">长图可以留在手机上，出门后不用再打开网页。日历会按北京时间逐站提醒。</p>
      <button className="secondary" onClick={download}>
        <Download />
        下载行程长图 PNG
      </button>
      <label className="field">
        出行日期
        <input
          type="date"
          min={dateBJ()}
          value={date}
          onChange={(e) => {
            choose(e.target.value)
            fail('')
          }}
        />
      </label>
      <button className="primary" onClick={ics} disabled={busy || date < dateBJ()}>
        <CalendarDays />
        导出日历 ICS
      </button>
      {error && <p className="error">{error}</p>}
      <small>使用本机的规划时段，交通和停留时间均为估算。</small>
    </div>
  )
}
function Score({ v }: { v: Turn }) {
  const { data, profile, patchTurn, toast, close } = useApp()
  const [process, flow] = useState(0),
    [result, fit] = useState(0),
    [source, rank] = useState(''),
    [busy, loading] = useState(false),
    [error, fail] = useState('')
  const submit = async () => {
    if (busy) return
    loading(true)
    try {
      if (v.ballot && data.user)
        profile(await api<Profile>('feedback', { token: v.ballot, process, result, source }))
      patchTurn(v.id, { rated: 4 * process * result })
      toast(data.user && v.ballot ? '已用于你的下一次对话' : '本次评分只留在当前页面')
      close()
    } catch (e) {
      fail(errorText(e))
    } finally {
      loading(false)
    }
  }
  if (v.rated)
    return (
      <div className="form-stack">
        <h3>本轮得分 {v.rated} / 100</h3>
        <p className="intro">同一轮只计一次，过程与结果各 5 星，相乘后换算为百分制。</p>
      </div>
    )
  return (
    <div className="form-stack">
      <p className="intro">你觉得聊起来轻松吗？最后有没有帮到你？这两件事同样重要。</p>
      {[process, result].map((value, i) => (
        <div className="stars" key={i}>
          <h4>{i ? '推荐适合我' : '提问自然、不费劲'}</h4>
          <div className="row">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                aria-label={(i ? '结果' : '过程') + n + '星'}
                aria-pressed={value === n}
                onClick={() => (i ? fit(n) : flow(n))}
              >
                <Star fill={value >= n ? '#e4a644' : 'none'} color={value >= n ? '#d29631' : '#9badac'} />
              </button>
            ))}
            <small>
              {value ? ['', '很不满意', '有点失望', '一般', '满意', '非常满意'][value] : '点星评分'}
            </small>
          </div>
        </div>
      ))}
      {data.user && v.ballot && (
        <label className="field">
          哪类信息影响了你的判断？（可选）
          <select value={source} onChange={(e) => rank(e.target.value)}>
            <option value="">不指定</option>
            {Object.entries(SOURCE)
              .filter(([k]) =>
                data.places.find((p) => p.id === v.state.focus)?.sources.some((s) => s.provider === k)
              )
              .map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
          </select>
        </label>
      )}
      <small>
        {v.ballot && data.user
          ? '只保存星级、策略和可选的信源类型，调整你下一次对话的优先级。'
          : '没有账户评分凭证，仅在本页显示分数，不写入数据库。'}
      </small>
      {error && <p className="error">{error}</p>}
      <button disabled={!process || !result || busy} className="primary" onClick={submit}>
        完成评价{process * result > 0 ? ' · ' + 4 * process * result + ' 分' : ''}
      </button>
    </div>
  )
}
function Details({ v }: { v: Turn }) {
  const { data, open } = useApp()
  const m = v.meta
  return (
    <div className="form-stack">
      <h3>{m.provider === 'local' ? '本地对话' : m.model}</h3>
      <p className="intro">
        {m.reason || '模型帮助理解这一轮的意思。地点筛选、时长、票费预留和行程变更由本机负责。'}
      </p>
      <div className="inset">
        {m.tool && <p>调用工具 · {m.tool}</p>}
        <p>提问策略 · {STRATEGIES[v.state.strategy]}</p>
        {m.ms && <p>网关耗时 · {(m.ms / 1000).toFixed(2)} 秒</p>}
        {m.tokens && <p>本轮用量 · {m.tokens} tokens</p>}
        <p>{m.usedVoice ? '使用了模型组织的回应。' : '本轮采用本地核对过的措辞。'}</p>
      </div>
      <button className="secondary" onClick={() => open('study')}>
        <FlaskConical />
        了解策略是怎么选的
      </button>
    </div>
  )
}

function Preferences() {
  const { panel, data, prefs, logout, blocked, mute, toast, open } = useApp()
  const p = data.profile
  const [tab, set] = useState(panel?.tab || 'likes'),
    [key, pick] = useState(''),
    [replace, correct] = useState(''),
    [clear, ask] = useState(false)
  const act = (action: string, k?: string, v?: string | boolean) =>
    void prefs(action, k, v)
      .then(() => {
        pick('')
        correct('')
        ask(false)
        toast('已更新旅行偏好')
      })
      .catch((e) => toast(errorText(e)))
  const show = (list: string[], kind: string) =>
    list.length ? (
      list.map((k) => (
        <div className="pref-row" key={k}>
          <b>{data.memories[k]}</b>
          {kind === 'pending' ? (
            <>
              <button onClick={() => act('confirm', k)}>确认</button>
              <button onClick={() => act('reject', k)}>不再提</button>
            </>
          ) : kind === 'confirmed' ? (
            <>
              <button
                onClick={() => {
                  correct(k)
                  pick('')
                }}
              >
                纠正
              </button>
              <button onClick={() => act('revoke', k)}>撤回</button>
              <button onClick={() => act('delete', k)}>删除</button>
            </>
          ) : (
            <button onClick={() => act('unmute', k)}>允许再提</button>
          )}
        </div>
      ))
    ) : (
      <p className="empty-pref">
        {kind === 'confirmed'
          ? '还没有长期偏好。'
          : kind === 'pending'
            ? '暂时没有需要确认的内容。'
            : '还没有拒绝过的偏好。'}
      </p>
    )
  return (
    <div className="prefs">
      <div className="spread">
        <div className="row">
          <div className="monogram">{data.user?.name[0] || '旅'}</div>
          <b>{data.user?.name || '临时访客'}</b>
        </div>
        {data.user ? (
          <button className="quiet-link" onClick={logout}>
            <LogOut />
            退出登录
          </button>
        ) : (
          <button className="link" onClick={() => open('login')}>
            登录或注册
            <ArrowRight size={15} />
          </button>
        )}
      </div>
      <div className="tab-bar">
        {[
          ['likes', '我的喜好'],
          ['weights', '信源与评分'],
          ['areas', '文旅转接']
        ].map(([k, n]) => (
          <button className={tab === k ? 'current' : ''} key={k} onClick={() => set(k)}>
            {n}
          </button>
        ))}
      </div>
      {tab === 'likes' && (
        <div className="form-stack">
          {!data.user ? (
            <>
              <p className="intro">
                你现在说的内容只用来安排这一次。登录后可选择保存偏好。原始对话不会写入账号。
              </p>
              <button className="secondary" onClick={() => open('login')}>
                管理长期偏好
              </button>
            </>
          ) : (
            <>
              <div className="inset spread">
                <div>
                  <b>自动整理偏好</b>
                  <p>开启后仅提出待确认的标签。关闭时清空待确认项，拒绝的偏好不再自动提出。</p>
                </div>
                <button
                  className={'switch ' + (p.auto ? 'on' : '')}
                  role="switch"
                  aria-checked={p.auto}
                  aria-label="自动整理偏好"
                  onClick={() => act('auto', undefined, !p.auto)}
                >
                  <span />
                </button>
              </div>
              <section>
                <h4>已确认 · 下次生效</h4>
                {show(p.confirmed, 'confirmed')}
              </section>
              <div className="row">
                <label className="field inline">
                  <select aria-label="选择偏好" value={key} onChange={(e) => pick(e.target.value)}>
                    <option value="">
                      {replace ? '把「' + data.memories[replace] + '」改成…' : '添加一条偏好'}
                    </option>
                    {Object.entries(data.memories)
                      .filter(([k]) => !p.confirmed.includes(k))
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  className="secondary"
                  disabled={!key}
                  onClick={() => (replace ? act('correct', replace, key) : act('confirm', key))}
                >
                  {replace ? '纠正' : '记住'}
                </button>
                {replace && (
                  <button className="quiet-link" onClick={() => correct('')}>
                    取消
                  </button>
                )}
              </div>
              <section>
                <h4>待确认 · 暂不使用</h4>
                {show(p.pending, 'pending')}
              </section>
              <section>
                <h4>不再提起</h4>
                {show(p.rejected, 'rejected')}
              </section>
              <small>也可以直接说「记住我喜欢水边」。长串号码、病史和证件等敏感原文不会写进长期偏好。</small>
              {clear ? (
                <div className="inset">
                  <p>清除偏好、拒绝记录、个人评分和信源权重。收藏、行程和地区开关会保留。</p>
                  <div className="actions">
                    <button className="secondary small" onClick={() => ask(false)}>
                      取消
                    </button>
                    <button className="soft small" onClick={() => act('clear')}>
                      确认清空
                    </button>
                  </div>
                </div>
              ) : (
                <button className="quiet-link" onClick={() => ask(true)}>
                  <Trash2 />
                  清空偏好与评分
                </button>
              )}
            </>
          )}
        </div>
      )}
      {tab === 'weights' && (
        <div className="form-stack">
          <p className="intro">
            优先查看更信任的资料。单独偏爱某一平台会增加 0.30
            权重，你的每次评价也会小幅改变排序。其他来源和分歧仍会保留。
          </p>
          {Object.entries(SOURCE).map(([k, n]) => (
            <div className="weight" key={k}>
              <div className="spread">
                <b>{n}</b>
                <span>× {p.weights[k].toFixed(2)}</span>
                <button
                  className={p.preferred.includes(k) ? 'soft small' : 'secondary small'}
                  onClick={() => act('source', k)}
                >
                  {p.preferred.includes(k) ? '已优先' : '优先看'}
                </button>
              </div>
              <div>
                <i style={{ width: (p.weights[k] / 1.7) * 100 + '%' }} />
              </div>
            </div>
          ))}
          <div className="inset">
            <h4>下次对话 · {STRATEGIES[p.nextStrategy]}</h4>
            {Object.entries(p.stats).map(([k, v]) => (
              <div className="spread" key={k}>
                <p>{STRATEGIES[k]}</p>
                <small>{v.n ? v.n + ' 次 · 平均 ' + (v.sum / v.n).toFixed(1) + ' 分' : '暂无评价'}</small>
              </div>
            ))}
          </div>
          <p className="caption">
            单次得分 = 过程星级 × 结果星级 × 4。系统只在已筛过的两种方式之间调整，不会自动修改规则。
            {!data.user && '访客不保存投票或权重。'}
          </p>
          <button className="link" onClick={() => open('study')}>
            看策略对照与真实测试
            <ArrowRight size={15} />
          </button>
        </div>
      )}
      {tab === 'areas' && (
        <div className="form-stack">
          <p className="intro">
            每次咨询先显示即将发出的问题。关闭一个区后，之前未使用的确认也会作废。
            {!data.user && '访客设置只在本页有效。'}
          </p>
          {Object.entries(data.areas).map(([k, n]) => (
            <div className="pref-row" key={k}>
              <b>{n}</b>
              <small>{blocked.includes(k) ? '已关闭' : '每次询问'}</small>
              <button
                className={'switch ' + (blocked.includes(k) ? '' : 'on')}
                role="switch"
                aria-checked={!blocked.includes(k)}
                aria-label={n + '文旅转接'}
                onClick={() => mute(k)}
              >
                <span />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
function About() {
  const { data, open, go } = useApp()
  return (
    <div className="form-stack">
      <div className="about-paint">
        <img src={asset('/lake.webp')} alt="昆明湖插画" />
      </div>
      <h3>行遇 · Where to Travel</h3>
      <p className="intro">
        先听听你为什么想出门，再一起找个去处。当前收录北京海淀、西城、东城、朝阳和昌平的 {data.places.length}{' '}
        处地点，也包括小河、图书馆和散步的街巷。
      </p>
      <p className="intro">
        游客聊天仅停留在当前页面。开启在线模型会将本轮消息和必要上下文交给所选服务。文旅机构每次转接都需要单独同意，模拟服务有明确标记。
      </p>
      <p className="intro">
        首页与聊天页为生成式昆明湖插画。地点都是带出处的实景照片，画面季节可能不同。建议时段、费用和直线距离用于估算，地图连线只表示先后次序。
      </p>
      <p className="caption">
        地图来自{' '}
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>
        、
        <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
          © OpenMapTiles
        </a>{' '}
        和{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
        。实景来自 Wikimedia Commons，可在每个地点的详情中查看作者与许可。
      </p>
      <div className="actions">
        <button className="secondary" onClick={() => open('study')}>
          <FlaskConical />
          对话实验室
        </button>
        <button className="primary" onClick={() => go('discover')}>
          探索北京
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}
