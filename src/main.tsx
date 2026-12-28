import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, RefreshCw } from 'lucide-react'
import { api } from './transport'
import { Context, type AppValue, type Page, type Panel } from './context'
import {
  asset,
  errorText,
  type Action,
  type AgentReply,
  type Account,
  type Bootstrap,
  type Journey,
  type Plan,
  type Profile,
  type ResponseBody,
  type State,
  type Trip,
  type Turn
} from './model'
import { Header, Footer, Home, Discover, Trips } from './pages'
import { Conversation } from './conversation'
import { Overlays } from './overlays'
import { postcard } from './export'
import './base.css'
import './pages.css'
import './conversation.css'
import './rail.css'
import './map.css'
import './panels.css'
import './responsive.css'

function App({ initial }: { initial: Bootstrap }) {
  const [data, update] = useState(initial)
  const [page, setPage] = useState<Page>('home')
  const [stack, layers] = useState<Panel[]>([])
  const panel = stack.at(-1) || null
  const [turns, setTurns] = useState<Turn[]>([])
  const [draft, write] = useState(''),
    [pending, setPending] = useState(''),
    [waiting, setWaiting] = useState(false)
  const [selected, select] = useState('')
  const [msg, tip] = useState(''),
    timer = useRef(0)
  const [provider, model] = useState(initial.info.defaultProvider)
  const confirmed = useRef('local'),
    resume = useRef<((id: string) => void) | null>(null)
  const [filters, setFilters] = useState<Partial<Trip>>({})
  const [filter, choose] = useState('all'),
    [activeTripTab, setTripTab] = useState('favorites')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false),
    req = useRef<AbortController | null>(null)
  const turn = turns.at(-1)
  const city = { id: 'jing', name: '北京', places: data.places, map: data.map, wide: data.wide }
  const spot = (id: string) => data.places.find((p) => p.id === id)!
  const plan =
    turn?.state.order?.length && turn.state.mode !== 'listen'
      ? turns.findLast((t) => t.plan?.ok)?.plan
      : undefined
  const toast = useCallback((s: string) => {
    tip(s)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tip(''), 3200)
  }, [])
  const open: AppValue['open'] = (kind, id, tab, turnId) =>
    layers((prev) => [...prev, { kind, id, tab, turn: turnId }])
  const close = () => {
    if (panel?.kind === 'choice') resume.current = null
    layers((p) => p.slice(0, -1))
  }
  const cancel = () => {
    req.current?.abort()
    req.current = null
    setWaiting(false)
    setPending('')
  }
  const profile = (p: Profile) => update((d) => ({ ...d, profile: p }))
  const account = (a: Account) => update((d) => ({ ...d, ...a }))
  const journeys = (list: Journey[]) => update((d) => ({ ...d, journeys: list }))
  const patchTurn = (id: string, v: Partial<Turn>) =>
    setTurns((a) => a.map((t) => (t.id === id ? { ...t, ...v } : t)))
  const discard = (city?: string, token?: string) => {
    void api('consent/discard', { city, token }).catch(() => {})
  }
  const go = (v: Page) => {
    layers([])
    setPage(v === 'chat' && !turns.length && !waiting ? 'home' : v)
    window.scrollTo(0, 0)
  }
  const explore = (id: string) => {
    choose(id)
    go('discover')
  }
  const begin = () => {
    cancel()
    if (turn?.consent?.token && !turn.reply) discard(undefined, turn.consent.token)
    setTurns([])
    select('')
    write('')
    setFilters({})
    go('home')
  }
  const prefs: AppValue['prefs'] = async (action, key, value) => {
    if (!data.user) {
      if ((action === 'favorite' || action === 'block') && key) {
        const k = action === 'favorite' ? 'favorites' : 'blocked'
        update((d) => {
          const p = d.profile
          return {
            ...d,
            profile: { ...p, [k]: p[k].includes(key) ? p[k].filter((x) => x !== key) : [...p[k], key] }
          }
        })
        if (action === 'block') discard(key)
        return
      }
      open('login')
      return
    }
    const p = await api<Profile>('preferences', { action, key, value })
    profile(p)
  }
  const fav = (id: string) => {
    const has = data.profile.favorites.includes(id)
    void prefs('favorite', id)
      .then(() =>
        toast(has ? '已从收藏中移除' : data.user ? '已收藏到我的旅行' : '已收藏到本页，关掉页面后不保留')
      )
      .catch((e) => toast(errorText(e)))
  }
  const blocked = data.profile.blocked
  const mute = (area: string) =>
    void prefs('block', area)
      .then(() => {
        if (!blocked.includes(area)) {
          setTurns((a) =>
            a.map((t) =>
              t.consent?.city === area && !t.reply ? { ...t, consent: { ...t.consent, disabled: true } } : t
            )
          )
          toast('已关闭' + data.areas[area] + '的文旅转接')
        } else toast('已恢复该区的文旅咨询入口')
      })
      .catch((e) => toast(errorText(e)))
  async function submit(
    input: string,
    action: Action | undefined,
    snapshot: State | undefined,
    reset: boolean,
    id: string
  ) {
    if (req.current || lock.current) return
    const controller = new AbortController()
    req.current = controller
    layers([])
    write('')
    setWaiting(true)
    setPending(input)
    setPage('chat')
    if (reset) setTurns([])
    const previous = reset ? undefined : turn
    // Follow a map/list selection for "这里" without modifying a saved turn.
    const point =
      previous &&
      selected &&
      previous.state.focus !== selected &&
      (previous.state.order.includes(selected) || previous.state.recommendations.includes(selected))
        ? spot(selected)
        : undefined
    const state = snapshot ||
      (point && previous
        ? {
            ...previous.state,
            focus: point.id,
            city: point.area,
            fact: undefined,
            pendingFact: undefined,
            pendingTopic: undefined
          }
        : previous?.state) || { trip: filters }
    const startedAt = Date.now()
    if (turn?.consent?.token && !turn.reply) {
      discard(undefined, turn.consent.token)
      patchTurn(turn.id, { consent: { ...turn.consent, validUntil: 0 } })
    }
    try {
      const r = await api<ResponseBody>(
        'chat',
        {
          text: action ? '' : input,
          state,
          action,
          disabled: blocked,
          provider: action ? 'local' : id,
          cloudConfirmed: confirmed.current === id
        },
        controller.signal
      )
      if (req.current !== controller) return
      if (r.consent?.token) r.consent.validUntil = startedAt + (r.consent.validForMs || 300000)
      const item = { ...r, id: crypto.randomUUID(), input }
      setTurns((a) => [...a, item])
      if (r.profile) profile(r.profile)
      select(r.state.focus || r.state.order?.[0] || '')
      if (r.kind === 'constraint' && previous?.plan) toast('上一次的安排已保留')
    } catch (e) {
      if (controller.signal.aborted) return
      if (!previous) setPage('home')
      if (!action) write(input)
      toast(errorText(e))
    } finally {
      if (req.current === controller) {
        req.current = null
        setWaiting(false)
        setPending('')
      }
    }
  }
  const send: AppValue['send'] = async (text, action, state, reset = false) => {
    const v = text.trim()
    if ((!v && !action) || req.current || lock.current) return
    if (v.length > 900) {
      toast('这一条可以写到 900 字，长一点的故事分两次说也可以。')
      return
    }
    if (!action && provider !== 'local' && confirmed.current !== provider) {
      resume.current = (id) => void submit(v, action, state, reset, id)
      open('choice')
      return
    }
    await submit(v, action, state, reset, provider)
  }
  const useModel = (id: string) => {
    const run = resume.current
    resume.current = null
    model(id)
    confirmed.current = id
    layers([])
    if (run) run(id)
    else
      toast(
        id === 'local'
          ? '已切换到本地对话'
          : '已启用' + data.info.providers.find((m) => m.id === id)?.name + ' AI'
      )
  }
  const undo = () => {
    if (waiting) return cancel()
    if (turns.length <= 1) {
      begin()
      return
    }
    if (turn?.consent?.token) discard(undefined, turn.consent.token)
    const a = turns.slice(0, -1)
    setTurns(a)
    select(a.at(-1)?.state.focus || '')
    layers([])
    toast('已回到上一轮，账户里的修改会保留')
  }
  const restore = (j: Journey) => void send('接着上次的行程', { type: 'restore' }, j.state, true)
  const save = () => {
    if (!turn || !plan) return
    if (!data.user) {
      open('login', undefined, 'save')
      return
    }
    void api<Journey[]>('trips/save', { state: { ...turn.state, effective: turn.effective } })
      .then((list) => {
        journeys(list)
        setTripTab('journeys')
        toast('已保存到「我的旅行」')
      })
      .catch((e) => toast(errorText(e)))
  }
  const confirm: AppValue['confirm'] = async (t, yes) => {
    if (!t.consent?.token || turn?.id !== t.id || t.reply || lock.current || waiting) return
    if ((t.consent.validUntil ?? 0) <= Date.now()) {
      patchTurn(t.id, { consent: { ...t.consent, validUntil: 0 } })
      return
    }
    lock.current = true
    setBusy(true)
    try {
      const reply = await api<AgentReply>('consent', { token: t.consent.token, approve: yes })
      patchTurn(t.id, { reply, ...(!yes ? { state: { ...t.state, decline: true } } : {}) })
    } catch (e) {
      patchTurn(t.id, {
        reply: { cancelled: true, demo: false, name: '', city: '', answer: errorText(e), ms: 0 }
      })
      toast(errorText(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const logout = () => {
    void api<Account>('logout', {})
      .then((a) => {
        account(a)
        confirmed.current = 'local'
        model(initial.info.defaultProvider)
        setTripTab('favorites')
        begin()
        toast('已退出，当前对话已清空')
      })
      .catch((e) => toast(errorText(e)))
  }
  const download = () => {
    if (plan)
      void postcard(plan, data, turn?.effective)
        .then(() => toast('行程长图已生成'))
        .catch((e) => toast(errorText(e)))
  }
  const app: AppValue = {
    data,
    city,
    spot,
    page,
    go,
    turns,
    turn,
    plan,
    pending,
    waiting,
    provider,
    useModel,
    send,
    cancel,
    begin,
    undo,
    restore,
    draft,
    write,
    filters,
    setFilters,
    panel,
    open,
    close,
    selected,
    select,
    toast,
    fav,
    prefs,
    profile,
    account,
    logout,
    save,
    journeys,
    confirm,
    patchTurn,
    explore,
    filter,
    download,
    mute,
    blocked,
    busy,
    activeTripTab,
    setTripTab
  }
  return (
    <Context.Provider value={app}>
      <div className={'app ' + page} key={page}>
        <Header />
        {page === 'home' ? (
          <Home />
        ) : page === 'chat' ? (
          <Conversation />
        ) : page === 'discover' ? (
          <Discover />
        ) : (
          <Trips />
        )}
        {page !== 'chat' && <Footer />}
      </div>
      {panel && <Overlays key={panel.kind + stack.length} />}
      {msg && (
        <div className="toast" role="status">
          <Check size={17} />
          {msg}
        </div>
      )}
    </Context.Provider>
  )
}
function Entry() {
  const [boot, set] = useState<Bootstrap>()
  const [error, fail] = useState('')
  useEffect(() => {
    void api<Bootstrap>('bootstrap')
      .then(set)
      .catch((e) => fail(errorText(e)))
  }, [])
  if (boot) return <App initial={boot} />
  return (
    <div className="splash">
      <img src={asset('/favicon.svg')} alt="行遇" />
      {error ? (
        <>
          <p>{error}</p>
          <button className="primary" onClick={() => location.reload()}>
            <RefreshCw />
            重新连接
          </button>
        </>
      ) : (
        <span>行遇</span>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Entry />)
