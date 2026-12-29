import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, extname, sep } from 'node:path'
import { CITIES, BY_ID, CHECKED_ON, MAP, WIDE, TAGS, PLACES, AREAS, ORIGIN_SHORTCUTS } from './catalog.mjs'
import {
  NEEDS,
  FLAGS,
  MEMORIES,
  PARTIES,
  GOALS,
  PACES,
  ORIGINS,
  cleanState,
  cleanMemory,
  cleanTrip,
  has
} from './understand.mjs'
import { createAI } from './ai.mjs'
import { createServices, TOPICS } from './services.mjs'
import { dialogue, chooseStrategy } from './dialogue.mjs'
import { planDay } from './planner.mjs'
import { ROOT, loadConfig, publicInfo } from './config.mjs'
import { openStore, check, notFound, ApiError, digest, token } from './store.mjs'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
}
function reply(res, payload, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(payload))
}
async function bodyOf(req) {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', '仅接受 JSON 请求。', 415)
  let total = 0
  const chunks = []
  for await (const buf of req) {
    total += buf.length
    check(total <= 36000, '请求内容过长。', 413)
    chunks.push(buf)
  }
  let b
  try {
    b = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch {}
  check(b && typeof b === 'object' && !Array.isArray(b))
  return b
}
function throttle() {
  const lines = new Map()
  return (k, limit) => {
    const now = Date.now()
    let v = lines.get(k)
    if (!v || now > v.until) {
      v = { until: now + 60000, n: 0 }
      lines.set(k, v)
    }
    check(++v.n <= limit, '这分钟操作有点多，稍后再试。', 429)
    if (lines.size > 5000) for (const [code, n] of lines) if (n.until < now) lines.delete(code)
  }
}
const getSession = (req) =>
  req.headers.cookie?.match(/(?:^|;\s*)xy_beijing_preview_session=([a-f0-9]{64})(?:;|$)/)?.[1] || ''
const cookie = (s) =>
  'xy_beijing_preview_session=' + s + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + (s ? 604800 : 0)
const staticRoot = resolve(ROOT, 'dist')
async function servePage(req, res, url) {
  check(req.method === 'GET' || req.method === 'HEAD', '不支持该操作。', 405)
  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
  if (
    !/^(?:index\.html|ratings\.html|favicon\.svg|lake\.webp|shore\.webp|(?:assets|images|maps|fonts)\/[A-Za-z0-9._\-/]+)$/.test(
      rel
    ) ||
    rel.includes('..')
  )
    return notFound()
  const file = resolve(staticRoot, rel)
  if (!file.startsWith(staticRoot + sep) || !has(TYPES, extname(file))) return notFound()
  try {
    const st = await stat(file)
    if (!st.isFile()) return notFound()
    const data = req.method === 'HEAD' ? null : await readFile(file)
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)],
      'Content-Length': st.size,
      ...(rel === 'ratings.html'
        ? { 'Content-Disposition': 'attachment; filename="beijing-dialogue-rating.html"' }
        : {}),
      'Cache-Control': rel.startsWith('assets/')
        ? 'public,max-age=31536000,immutable'
        : rel.endsWith('.html')
          ? 'no-store'
          : 'public,max-age=3600'
    })
    res.end(data)
  } catch {
    notFound()
  }
}
export function createApp({
  config = loadConfig(),
  store = openStore(config.dataDir),
  fetcher = fetch
} = {}) {
  const ai = createAI(config, fetcher),
    services = createServices(config, store, fetcher),
    limit = throttle(),
    salt = token()
  const issued = (uid) => {
    const profile = store.profile(uid)
    return { ...profile, nextStrategy: chooseStrategy(profile.stats) }
  }
  const account = (user) => ({
    user: user || null,
    profile: issued(user?.id),
    journeys: user ? store.journeys(user.id) : []
  })
  const onRequest = async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    )
    try {
      const host = req.headers.host || ''
      check(/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host), '仅支持本机访问。', 403)
      const url = new URL(req.url, 'http://' + host)
      const path = url.pathname
      if (!path.startsWith('/api/')) return await servePage(req, res, url)
      check(['GET', 'POST'].includes(req.method), '不支持该操作。', 405)
      if (req.headers.origin) check(req.headers.origin === 'http://' + host, '不接受跨站请求。', 403)
      if (req.headers['sec-fetch-site'])
        check(['none', 'same-origin'].includes(req.headers['sec-fetch-site']), '不接受跨站请求。', 403)
      const session = getSession(req),
        user = store.userFromToken(session),
        uid = user?.id
      const ip = digest(salt + req.socket.remoteAddress),
        who = user ? 'account-' + uid : 'guest-' + ip
      const page = req.headers['x-page']
      const pageRef = typeof page === 'string' && /^[a-f0-9-]{36}$/i.test(page) ? page : ''
      // A page binds a consent preview, but never changes the server-side rate-limit identity.
      const consentOwner = who + '/' + digest(salt + pageRef)
      const requireLogin = () => check(user, '登录后才可以保存和管理这些内容。', 401)
      const requireAgency = () => {
        if (!user || user.role === 'personal') notFound()
      }
      const ok = (payload) => reply(res, payload)
      if (req.method === 'GET') {
        if (path === '/api/health')
          return ok({
            ok: true,
            app: 'WhereToTravel',
            cities: 1,
            region: '北京',
            districts: CITIES.length,
            places: PLACES.length
          })
        if (path === '/api/bootstrap')
          return ok({
            areas: AREAS,
            places: PLACES,
            map: MAP,
            wide: WIDE,
            tags: TAGS,
            originTips: ORIGIN_SHORTCUTS,
            needs: NEEDS,
            flags: FLAGS,
            memories: MEMORIES,
            parties: PARTIES,
            goals: GOALS,
            paces: PACES,
            origins: ORIGINS,
            checkedOn: CHECKED_ON,
            info: publicInfo(config),
            ...account(user)
          })
        if (path === '/api/me') return ok(account(user))
        if (path === '/api/agency') {
          requireAgency()
          return ok({ ...store.agency(uid), metrics: services.metrics(uid) })
        }
        return notFound()
      }
      const b = await bodyOf(req)
      limit(who + ':all', 135)
      if (path === '/api/register' || path === '/api/login') {
        limit(ip + ':login', 12)
        const value = await store.authenticate(path.slice(5), b.name, b.password)
        if (user) store.logout(session)
        services.discard(user ? who : consentOwner)
        res.setHeader('Set-Cookie', cookie(value))
        return ok(account(store.userFromToken(value)))
      }
      if (path === '/api/logout') {
        if (user) store.logout(session)
        services.discard(user ? who : consentOwner)
        res.setHeader('Set-Cookie', cookie(''))
        return ok(account(null))
      }
      if (path === '/api/chat') {
        limit(who + ':chat', 48)
        const text = typeof b.text === 'string' ? b.text.trim() : ''
        const action = b.action && typeof b.action === 'object' ? b.action : {}
        check(text.length <= 900 && !!(text || action.type), '请用 900 个字以内说说出行想法。')
        if (b.provider && b.provider !== 'local' && (!action.type || action.type === 'text')) {
          check(b.cloudConfirmed === true, '请先确认本次对话的模型处理方式。')
          limit(who + ':ai', 15)
        }
        const profile = issued(uid)
        const disabled = Array.isArray(b.disabled) ? b.disabled.filter((k) => BY_ID.has(k)) : []
        if (!uid) profile.blocked = disabled
        services.discard(consentOwner)
        const data = await dialogue({ text, state: b.state, action, provider: b.provider, profile, ai })
        const mem = data.memory
        if (mem.items.length) {
          if (uid) {
            if (mem.action === 'forget' || mem.action === 'confirm' || profile.auto) {
              mem.changed = store.remember(uid, mem)
              data.profile = issued(uid)
            }
            if (mem.explicit)
              data.body =
                (mem.action === 'forget' ? '已移除，并停止自动建议' : '已按要求记住') +
                '「' +
                mem.items.map((k) => MEMORIES[k]).join('、') +
                '」。你可以随时在「旅行偏好」里修改。' +
                (data.kind === 'answer' ? '' : data.body)
          } else if (mem.explicit)
            data.body =
              '访客模式不写入偏好。这次对话可以继续使用你的要求，关闭页面后不会保留。' +
              (data.kind === 'answer' ? '' : data.body)
        }
        if (data.consult) data.consent = services.offer(user, consentOwner, data.consult, disabled)
        if (uid && data.state.mode !== 'listen' && ['plan', 'recommend', 'answer'].includes(data.kind))
          data.ballot = services.ballot(uid, data.state.strategy)
        return ok(data)
      }
      if (path === '/api/preview') {
        const s = cleanState(b.state)
        check(s.city && s.order.length)
        return ok(planDay(s.city, cleanTrip(b.state.effective || b.state.trip), s.order, s.changes))
      }
      if (path === '/api/consent') {
        limit(who + ':agent', 12)
        return ok(await services.approve(user, consentOwner, b))
      }
      if (path === '/api/consent/discard') {
        check(!b.city || BY_ID.has(b.city))
        services.discard(consentOwner, b.city, b.token)
        return ok({ ok: true })
      }
      if (path === '/api/weather') {
        limit(who + ':weather', 12)
        return ok(await services.weather(b.city, b.date, b.place))
      }
      if (path === '/api/latest') {
        requireLogin()
        limit(who + ':search', 4)
        return ok(await services.latest(b.city, b.topic, b.place))
      }
      if (path.startsWith('/api/agency/')) {
        requireAgency()
        if (path === '/api/agency/draft') return ok(services.draft(user, b))
        if (path === '/api/agency/test') {
          limit(who + ':test', 12)
          return ok(await services.test(user, b))
        }
        if (path === '/api/agency/publish') return ok(services.publish(user, b.rev))
        if (path === '/api/agency/unpublish')
          return ok(store.updateAgency(uid, { live: null, prior: store.agency(uid).live }))
        return notFound()
      }
      if (path === '/api/trips/remove' && !uid) notFound()
      requireLogin()
      if (path === '/api/preferences') {
        const updated = store.prefs(uid, b)
        if (b.action === 'block' && updated.blocked.includes(b.key)) services.discard(who, b.key)
        return ok(issued(uid))
      }
      if (path === '/api/trips/save') return ok(store.save(uid, b))
      if (path === '/api/trips/remove') return ok(store.remove(uid, b.id))
      if (path === '/api/feedback') {
        services.rate(uid, b)
        return ok(issued(uid))
      }
      if (path === '/api/upgrade') {
        limit(who + ':upgrade', 5)
        const verified = !!(config.agencyInvite && b.invite === config.agencyInvite)
        if (b.invite && !verified) throw new ApiError(403, '机构授权码无法使用。')
        store.upgrade(uid, verified)
        return ok(account(store.userFromToken(session)))
      }
      notFound()
    } catch (error) {
      if (!res.headersSent) {
        if (error instanceof ApiError) reply(res, { error: error.message }, error.status)
        else reply(res, { error: '这次操作没有完成，请稍后再试。' }, 500)
      } else res.end()
    }
  }
  const server = http.createServer({ requestTimeout: 30000, headersTimeout: 12000 }, onRequest)
  const cleanup = setInterval(services.purge, 60000)
  cleanup.unref()
  server.on('close', () => {
    clearInterval(cleanup)
    store.close()
  })
  return { server, store, services, ai }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = loadConfig()
  const { server } = createApp({ config })
  server.on('error', (error) => {
    console.error(
      error.code === 'EADDRINUSE'
        ? '端口已占用。已启动时可直接访问 http://127.0.0.1:' + config.port
        : '服务无法启动，请核对 Node 和本地目录。'
    )
    process.exitCode = 1
  })
  server.listen(config.port, '127.0.0.1', () =>
    console.log('行遇 · Where to Travel   http://127.0.0.1:' + config.port + '   Ctrl+C 停止')
  )
}
