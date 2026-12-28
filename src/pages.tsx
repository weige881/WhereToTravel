import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Compass,
  Feather,
  Heart,
  Landmark,
  Leaf,
  LogIn,
  Map,
  MapPin,
  Menu,
  MessageCircle,
  NotebookTabs,
  Plus,
  Search,
  SendHorizontal,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Square,
  TrainFront,
  Trash2,
  UserRound,
  Users,
  Utensils,
  Wind,
  Waves,
  X
} from 'lucide-react'
import { useApp } from './context'
import {
  FIRST,
  URL_APP,
  asset,
  categoryNames,
  dateBJ,
  dayText,
  errorText,
  fmt,
  lengthOf,
  picture,
  titleOf,
  type Journey,
  type Place
} from './model'
import { api } from './transport'
import { JourneyMap } from './map'

export function Bird({ size = 36 }: { size?: number }) {
  return <img className="bird" src={asset('/favicon.svg')} alt="" width={size} height={size} />
}
export function Brand() {
  const { go } = useApp()
  return (
    <button className="brand" aria-label="行遇首页" onClick={() => go('home')}>
      <Bird size={42} />
      <b>行遇</b>
      <span>Where to Travel</span>
    </button>
  )
}
export function Header() {
  const { data, page, go, open, turns, begin, waiting } = useApp()
  const chat = page === 'chat'
  return (
    <header className="topbar">
      <div className="nav-inner">
        <div className="brand-group">
          <Brand />
          <span className="brand-border"></span>
          <button className="region" title="北京城市漫游" onClick={() => open('about', undefined, 'beijing')}>
            <MapPin size={16} />
            北京
          </button>
        </div>
        <nav className="main-nav" aria-label="主导航">
          <button
            className={page === 'home' || chat ? 'active' : ''}
            onClick={() => go(turns.length || waiting ? 'chat' : 'home')}
          >
            <MessageCircle />
            和小遇聊聊
          </button>
          <button className={page === 'discover' ? 'active' : ''} onClick={() => go('discover')}>
            <Compass />
            探索北京
          </button>
          <button className={page === 'trips' ? 'active' : ''} onClick={() => go('trips')}>
            <NotebookTabs />
            我的旅行
          </button>
        </nav>
        <div className="nav-right">
          {chat ? (
            <button className="quiet-link new-chat" onClick={begin}>
              <Plus />
              新对话
            </button>
          ) : (
            <button className="quiet-link studio-link" onClick={() => open('studio')}>
              <Landmark />
              文旅合作
            </button>
          )}
          {data.user ? (
            <button className="account-btn" onClick={() => open('prefs')}>
              <span className="monogram">{data.user.name[0]}</span>
              <span>{data.user.name}</span>
              <ChevronDown />
            </button>
          ) : (
            <button className="login" onClick={() => open('login')}>
              <UserRound />
              登录
            </button>
          )}
          <button className="icon menu-btn" onClick={() => open('more')} aria-label="打开菜单">
            <Menu />
          </button>
        </div>
      </div>
    </header>
  )
}
export function Footer() {
  const { data, open } = useApp()
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <div>
          <Bird size={22} />
          <b>行遇</b>
          <span>北京 · Where to Travel</span>
        </div>
        <nav>
          {data.offline && (
            <a href={URL_APP} target="_blank" rel="noreferrer">
              打开本机完整版 <ArrowUpRight size={14} />
            </a>
          )}
          <button onClick={() => open('study')}>对话实验室</button>
          <button onClick={() => open('studio')}>文旅工作台</button>
          <button onClick={() => open('prefs')}>旅行偏好</button>
          <button onClick={() => open('about')}>关于与来源</button>
        </nav>
      </div>
    </footer>
  )
}
const prompts = [
  { icon: Wind, label: '今天好累', text: '我今天好累' },
  { icon: Waves, label: '去水边吹吹风', text: '想去水边吹吹风' },
  { icon: Utensils, label: '找点烟火气', text: '想找点烟火气' },
  { icon: Users, label: '陪爸妈走走', text: '想陪爸妈走走' }
]
export function ModelSwitch() {
  const { data, provider, open } = useApp()
  const name = data.info.providers.find((p) => p.id === provider)?.name
  return (
    <button className="model-switch" title="选择对话方式" onClick={() => open('model')} type="button">
      {name ? <Sparkles /> : <Feather />}
      <span>{data.offline ? '离线体验' : name ? name + ' AI' : '本地对话'}</span>
      <ChevronDown />
    </button>
  )
}
export function Composer({ hero = false }: { hero?: boolean }) {
  const { draft, write, send, waiting, cancel, open, turn, filters, setFilters, turns, go } = useApp()
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, hero ? 78 : 126) + 'px'
  }, [draft, hero])
  const submit = () => {
    if (!draft.trim()) {
      input.current?.focus()
      return
    }
    void send(draft, undefined, undefined, hero)
  }
  return (
    <div
      className={'composer' + (hero ? ' hero-composer' : '')}
      onClick={(e) => {
        if (e.target === e.currentTarget) input.current?.focus()
      }}
    >
      <textarea
        aria-label="旅行想法"
        ref={input}
        rows={1}
        maxLength={900}
        placeholder={
          hero
            ? '有点累，想找个地方透透气…'
            : turn?.state.mode === 'listen'
              ? '慢慢说，我在听…'
              : '接着聊，也可以随时改变主意…'
        }
        value={draft}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => {
          if (!e.nativeEvent.isComposing && e.key === 'Enter' && !e.shiftKey && !waiting) {
            e.preventDefault()
            submit()
          }
        }}
      />
      <div className="composer-bottom">
        <div className="input-tools">
          {hero ? (
            <>
              <button
                type="button"
                className={'input-tool ' + (filters.origin ? 'set' : '')}
                onClick={() => open('pick', undefined, 'origin')}
              >
                <MapPin />
                {filters.origin || '出发地'}
                <ChevronDown />
              </button>
              <button
                type="button"
                className={'input-tool ' + (filters.date ? 'set' : '')}
                onClick={() => open('pick', undefined, 'date')}
              >
                <CalendarDays />
                {dayText(filters.date)}
                <ChevronDown />
              </button>
              {(filters.date || filters.origin) && (
                <button className="icon reset-input" aria-label="清空出发条件" onClick={() => setFilters({})}>
                  <X />
                </button>
              )}
            </>
          ) : (
            <button className="input-tool" onClick={() => open('check')}>
              <SlidersHorizontal />
              调整偏好
            </button>
          )}
        </div>
        <div className="submit-tools">
          {draft.length > 750 && <span className="count">{draft.length}/900</span>}
          <ModelSwitch />
          {waiting ? (
            <button className="send" type="button" aria-label="停止生成" onClick={cancel}>
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button className="send" type="button" aria-label="发送" onClick={submit}>
              <ArrowUp strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
export function Fav({ p }: { p: Place }) {
  const { data, fav } = useApp()
  const yes = data.profile.favorites.includes(p.id)
  return (
    <button
      className={'heart' + (yes ? ' liked' : '')}
      onClick={() => fav(p.id)}
      aria-label={(yes ? '取消收藏' : '收藏') + p.name}
      aria-pressed={yes}
    >
      <Heart fill={yes ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Destination({ p }: { p: Place }) {
  const { data, open } = useApp()
  return (
    <article className="destination">
      <button className="dest-open" onClick={() => open('spot', p.id)} aria-label={'看看' + p.name}>
        <div className="dest-img">
          <img alt={p.view} src={picture(p.id)} loading="lazy" decoding="async" />
          <span className="loc">
            <MapPin />
            {data.areas[p.area]}
          </span>
        </div>
        <div className="dest-caption">
          <h3>{titleOf(p)}</h3>
          <span>{p.title}</span>
        </div>
      </button>
      <Fav p={p} />
    </article>
  )
}
export function Home() {
  const { data, spot, send, go, turns, open, waiting } = useApp()
  const rail = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  const move = (dir: number) => {
    const el = rail.current
    if (!el) return
    const unit =
      el.querySelector('article')!.getBoundingClientRect().width + parseFloat(getComputedStyle(el).gap)
    const last = el.scrollWidth - el.clientWidth
    const x =
      dir === 1 && el.scrollLeft >= last - 5
        ? 0
        : dir === -1 && el.scrollLeft < 5
          ? last
          : el.scrollLeft + dir * unit * (innerWidth < 710 ? 1 : innerWidth < 1050 ? 3 : 4)
    el.scrollTo({ left: x, behavior: 'smooth' })
  }
  return (
    <main>
      <section className="hero" aria-labelledby="hero-title">
        <picture>
          <source media="(max-width: 690px)" srcSet={asset('/shore.webp')} />
          <img className="hero-paint" src={asset('/lake.webp')} alt="" fetchPriority="high" />
        </picture>
        <div className="hero-inner">
          <h1 id="hero-title">
            今天，想怎么过<span>？</span>
          </h1>
          <p>
            我是小遇，你的北京旅行搭子。<span>还没想好去哪儿，就从心情聊起。</span>
          </p>
          <Composer hero />
          <div className="quick">
            {prompts.map(({ icon: Icon, label, text }) => (
              <button key={label} onClick={() => void send(text, undefined, undefined, true)}>
                <Icon />
                {label}
              </button>
            ))}
          </div>
          {(turns.length > 0 || waiting) && (
            <button className="resume" onClick={() => go('chat')}>
              <MessageCircle size={15} />
              回到刚才的对话 <ArrowRight size={15} />
            </button>
          )}
        </div>
        <button className="painting-caption" onClick={() => open('about', undefined, 'art')}>
          <MapPin size={14} />
          颐和园 · 昆明湖
        </button>
      </section>
      <section className="inspire wrap">
        <div className="section-top">
          <div>
            <h2>北京的好时光</h2>
            <p>不一定要去景点，风景也可以在身边。</p>
          </div>
          <div className="rail-ctrl">
            <button className="discover-link" onClick={() => go('discover')}>
              探索全部 <ArrowRight />
            </button>
            <span />
            <button className="icon outlined" aria-label="上一组" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <button className="icon outlined" aria-label="下一组" onClick={() => move(1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
        <div
          className="dest-rail"
          ref={rail}
          onScroll={(e) => {
            const t = e.currentTarget
            setPage(t.scrollLeft / Math.max(1, t.scrollWidth - t.clientWidth))
          }}
        >
          {FIRST.slice(0, 12).map((id) => (
            <Destination p={spot(id)} key={id} />
          ))}
        </div>
        <div className="slider-indicator">
          <i style={{ left: page * 66.67 + '%' }} />
        </div>
        {data.offline && (
          <p className="offline-tip">
            你正在体验离线版。
            <button onClick={() => open('model')}>
              如何使用北邮 AI？
              <ArrowUpRight size={14} />
            </button>
          </p>
        )}
      </section>
    </main>
  )
}

export function Discover() {
  const { data, city, filter, explore, spot, open, send } = useApp()
  const [area, setArea] = useState('all')
  const [word, search] = useState('')
  const [map, show] = useState(false)
  const [active, setActive] = useState('')
  const found = FIRST.map(spot).filter(
    (p) =>
      (filter === 'all' || p.tags.includes(filter)) &&
      (area === 'all' || area === p.area) &&
      [
        p.name,
        p.title,
        p.station,
        data.areas[p.area],
        p.tip,
        ...p.aliases,
        ...p.tags.map((t) => data.tags[t])
      ]
        .join(' ')
        .includes(word.trim())
  )
  const id = found.some((p) => p.id === active) ? active : found[0]?.id
  return (
    <main className="wrap library">
      <div className="page-top">
        <div>
          <h1>探索北京</h1>
          <p>给今天留一点时间，去一个喜欢的地方。</p>
        </div>
        <div className="search">
          <Search size={18} />
          <input
            value={word}
            aria-label="搜索地点"
            placeholder="公园、河流、地铁站…"
            onChange={(e) => search(e.target.value)}
            maxLength={40}
          />
          {word && (
            <button className="icon" aria-label="清空搜索" onClick={() => search('')}>
              <X size={16} />
            </button>
          )}
        </div>
      </div>
      <div className="filters">
        {Object.entries(categoryNames).map(([k, name]) => (
          <button key={k} className={filter === k ? 'current' : ''} onClick={() => explore(k)}>
            {name}
          </button>
        ))}
      </div>
      <div className="result-strip">
        <div>
          <select value={area} aria-label="按地区筛选" onChange={(e) => setArea(e.target.value)}>
            <option value="all">所有区域</option>
            {Object.entries(data.areas).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
          <span>{found.length} 个去处</span>
        </div>
        <button className={'secondary small ' + (map ? 'sel' : '')} onClick={() => show(!map)}>
          <Map />
          {map ? '切回照片' : '地图浏览'}
        </button>
      </div>
      {found.length ? (
        map ? (
          <div className="explore-map">
            <div className="tiny-results">
              {found.map((p) => (
                <button className={p.id === id ? 'picked' : ''} key={p.id} onClick={() => setActive(p.id)}>
                  <img alt="" src={picture(p.id)} />
                  <span>
                    <b>{p.name}</b>
                    <small>{p.title}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </div>
            <div className="map-frame">
              <JourneyMap
                city={city}
                ids={found.map((p) => p.id)}
                point={active && id}
                select={setActive}
                route={false}
              />
              <button className="map-more primary" onClick={() => open('spot', id)}>
                看看{spot(id).name}
                <ArrowUpRight />
              </button>
            </div>
          </div>
        ) : (
          <div className="dest-grid">
            {found.map((p) => (
              <Destination p={p} key={p.id} />
            ))}
          </div>
        )
      ) : (
        <div className="blank">
          <Wind />
          <h3>这次没找到合适的地方</h3>
          <p>换个关键词，或者把想法交给小遇。</p>
          <button
            className="secondary"
            onClick={() => {
              search('')
              setArea('all')
              explore('all')
            }}
          >
            清空条件
          </button>
        </div>
      )}
      <div className="endnote">
        <Bird size={38} />
        <span>
          <b>还是不知道去哪儿？</b>
          <small>告诉小遇你想怎么度过今天。</small>
        </span>
        <button
          className="primary"
          onClick={() => void send('今天还没想好去哪儿', undefined, undefined, true)}
        >
          陪我挑一挑
          <ArrowRight />
        </button>
      </div>
    </main>
  )
}
export function Trips() {
  const { data, spot, open, go, restore, journeys, toast, activeTripTab, setTripTab, turn } = useApp()
  const [confirm, ask] = useState('')
  const onFav = activeTripTab === 'favorites'
  const list = data.profile.favorites.map(spot).filter(Boolean)
  const remove = async (id: string) => {
    try {
      journeys(await api<Journey[]>('trips/remove', { id }))
      ask('')
      toast('已移除行程')
    } catch (e) {
      toast(errorText(e))
    }
  }
  return (
    <main className="wrap library">
      <div className="page-top">
        <div>
          <h1>我的旅行</h1>
          <p>
            {data.user ? '下次想出门时，从喜欢的地方开始。' : '访客收藏只在本页保留，登录后可以保存行程。'}
          </p>
        </div>
        <button className="secondary" onClick={() => open('prefs')}>
          <SlidersHorizontal />
          旅行偏好
        </button>
      </div>
      <div className="tab-bar">
        <button className={onFav ? 'current' : ''} onClick={() => setTripTab('favorites')}>
          我的收藏 <span>{list.length}</span>
        </button>
        <button className={onFav ? '' : 'current'} onClick={() => setTripTab('journeys')}>
          已存行程 <span>{data.journeys.length}</span>
        </button>
      </div>
      {onFav && list.length ? (
        <div className="dest-grid">
          {list.map((p) => (
            <Destination p={p} key={p.id} />
          ))}
        </div>
      ) : !onFav && data.journeys.length ? (
        <div className="saved-list">
          {data.journeys.map((j) => (
            <article key={j.id}>
              <img src={picture(j.state.order[0])} alt="" />
              <div>
                <small>
                  {j.state.trip.date || '日期待定'} · {j.state.order.length} 站
                </small>
                <h3>{j.state.order.map((id) => spot(id).name).join(' → ')}</h3>
                <span>
                  {j.state.trip.origin ? '从' + j.state.trip.origin + '出发' : '北京慢行'}
                  {j.state.trip.duration ? ' · ' + lengthOf(j.state.trip.duration) : ''}
                </span>
              </div>
              {confirm === j.id ? (
                <div className="row">
                  <button className="quiet-link" onClick={() => ask('')}>
                    取消
                  </button>
                  <button className="secondary" onClick={() => void remove(j.id)}>
                    确定删除
                  </button>
                </div>
              ) : (
                <div className="row">
                  <button className="primary small" onClick={() => restore(j)}>
                    查看行程 <ArrowUpRight />
                  </button>
                  <button className="icon" aria-label="删除行程" onClick={() => ask(j.id)}>
                    <Trash2 />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="blank">
          {onFav ? <Heart /> : <Map />}
          <h3>{onFav ? '把想去的地方留在这里' : data.user ? '还没有保存的行程' : '登录后带走这趟旅行'}</h3>
          <p>
            {onFav
              ? '在照片右上角点一下爱心，就能随时回来翻看。'
              : data.user
                ? '和小遇排好路线，点「保存行程」就能留在这里。'
                : '不用保存整段聊天，也能在下次打开上回的路线。'}
          </p>
          {onFav ? (
            <button className="primary" onClick={() => go('discover')}>
              去探索北京 <ArrowRight />
            </button>
          ) : data.user ? (
            <button className="primary" onClick={() => go(turn ? 'chat' : 'home')}>
              和小遇聊聊 <ArrowRight />
            </button>
          ) : (
            <button className="primary" onClick={() => open('login')}>
              <LogIn />
              登录或注册
            </button>
          )}
        </div>
      )}
    </main>
  )
}
