import { randomUUID } from 'node:crypto'
import { BY_ID, findPlace } from './catalog.mjs'
import { ApiError, check, digest, token } from './store.mjs'
import { boundedJson } from './ai.mjs'
import { redact, isSensitive, isDate, has } from './understand.mjs'

import { TOPICS, queries, samples } from './agency-text.mjs'
export { TOPICS } from './agency-text.mjs'
function cleanConfig(body, role, config) {
  check(BY_ID.has(body.city), '请选择服务地区。')
  const demo = ['demo://guide', 'demo://invalid', 'demo://slow'].includes(body.endpoint)
  if (!demo) {
    check(role === 'partner', '真实服务需要机构授权。', 403)
    let endpoint
    try {
      endpoint = new URL(body.endpoint)
    } catch {
      throw new ApiError(400, '请填写已授权的 HTTPS 地址。')
    }
    check(
      endpoint.protocol === 'https:' &&
        !endpoint.username &&
        !endpoint.password &&
        !endpoint.hash &&
        !endpoint.search &&
        config.agencyEndpoints.has(endpoint.href),
      '服务地址尚未由部署者授权。'
    )
  }
  const name = String(body.name || '').trim()
  check(
    /^[a-zA-Z0-9 ·_\-\p{Script=Han}]{2,22}$/u.test(name) && !/\d{6,}/.test(name) && !isSensitive(name),
    '机构名需为 2 至 22 个普通字符。'
  )
  return {
    name,
    city: body.city,
    endpoint: body.endpoint,
    demo,
    tone: body.tone === 'brief' ? 'brief' : 'normal'
  }
}
const safeAnswer = (value) =>
  typeof value === 'string' &&
  value.trim().length >= 5 &&
  value.length < 900 &&
  !isSensitive(redact(value).replace(/轮椅|残疾人通道/g, '')) &&
  !/[<>]|https?:\/\/|sk-[\w-]{5}/i.test(value)
export function createServices(config, store, fetcher = fetch) {
  const pending = new Map(),
    votes = new Map()
  const testing = new Map()
  const consults = new Map()
  const emptyMetrics = () => ({ total: 0, ...Object.fromEntries(Object.keys(TOPICS).map((key) => [key, 0])) })
  function metrics(uid) {
    const live = store.agency(uid).live
    return (live && consults.get(live.rev)) || emptyMetrics()
  }
  function discard(who, city, onlyToken) {
    // A new turn or navigation invalidates this page only. A profile
    // block also invalidates previews in the account's other open pages.
    for (const [k, val] of pending) {
      if (onlyToken && onlyToken !== k) continue
      if ((val.who === who || val.who.startsWith(who + '/')) && (!city || city === val.city))
        pending.delete(k)
    }
  }
  function purge() {
    const now = Date.now()
    for (const m of [pending, votes]) for (const [key, v] of m) if (v.expires <= now) m.delete(key)
  }
  function issue(map, data) {
    const now = Date.now()
    for (const [key, val] of map) if (val.expires < now) map.delete(key)
    if (map.size >= 1200) map.delete(map.keys().next().value)
    const id = token()
    map.set(id, { ...data, expires: now + (map === votes ? 7200000 : 300000) })
    return id
  }
  function consume(map, code, who) {
    const v = map.get(code)
    check(v && v.who === who && v.expires > Date.now(), '这次操作已失效，请重新发起。', 409)
    map.delete(code)
    return v
  }
  const ballot = (uid, strategy) => issue(votes, { who: uid, strategy })
  function rate(uid, b) {
    check(
      [b.process, b.result].every((n) => Number.isInteger(n) && n > 0 && n <= 5),
      '请先完成两项评分。'
    )
    const v = consume(votes, b.token, uid)
    return store.feedback(uid, digest(b.token), v.strategy, b)
  }
  async function connect(cfg, topic, question, testing = false) {
    check(has(TOPICS, topic))
    const stamp = performance.now()
    let answer = ''
    if (cfg.demo) {
      if (cfg.endpoint === 'demo://slow') throw new ApiError(502, '模拟服务超时，未收到有效应答。')
      if (cfg.endpoint !== 'demo://invalid')
        answer =
          BY_ID.get(cfg.city).name +
          ' · ' +
          (cfg.tone === 'brief' ? samples[topic].split('。')[0] + '。' : samples[topic])
    } else {
      check(config.agencyEndpoints.has(new URL(cfg.endpoint).href), '机构地址已停用。', 503)
      try {
        const response = await fetcher(cfg.endpoint, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(5500),
          headers: {
            'Content-Type': 'application/json',
            ...(config.agencyBearer ? { Authorization: 'Bearer ' + config.agencyBearer } : {})
          },
          body: JSON.stringify({ city: BY_ID.get(cfg.city).name, topic, question, testing, tone: cfg.tone })
        })
        const body = await boundedJson(response, 32000)
        answer = body.answer
      } catch {
        throw new ApiError(502, '连接失败或超过 5.5 秒，请核对机构接口。')
      }
    }
    check(safeAnswer(answer), '返回不合格，需提供不含敏感信息的纯文本 answer。', 502)
    return { answer: answer.trim(), ms: Math.max(1, Math.round(performance.now() - stamp)), demo: cfg.demo }
  }
  const draft = (user, body) => {
    const c = cleanConfig(body, user.role, config)
    const a = store.agency(user.id)
    const ok = a.draft && Object.keys(c).every((k) => a.draft[k] === c[k])
    return ok ? a : store.updateAgency(user.id, { draft: { ...c, rev: randomUUID() }, tested: null })
  }
  async function test(user, b) {
    const initial = store.agency(user.id)
    check(initial.draft && initial.draft.rev === b.rev, '请先保存这份草稿。', 409)
    const question = redact(b.question || '')
    const topic = has(TOPICS, b.topic) ? b.topic : 'hours'
    check(
      question.length >= 3 && question.length <= 220 && !isSensitive(question),
      '请用 3 至 220 字的非敏感示例问题。'
    )
    const d = initial.draft
    const testId = token()
    testing.set(user.id, testId)
    store.updateAgency(user.id, { tested: null })
    try {
      const response = await connect(d, topic, question, true)
      const latest = store.agency(user.id)
      check(
        latest.draft?.rev === d.rev && testing.get(user.id) === testId,
        '草稿已更改或有更新的测试，请核对当前版本。',
        409
      )
      const agency = store.updateAgency(user.id, {
        tested: { rev: d.rev, time: new Date().toISOString(), ms: response.ms }
      })
      return { agency, response }
    } finally {
      if (testing.get(user.id) === testId) testing.delete(user.id)
    }
  }
  function publish(user, rev) {
    return store.transaction(() => {
      const a = store.agency(user.id)
      check(
        a.draft && a.draft.rev === rev && a.tested?.rev === rev,
        '当前草稿尚未通过测试，请重新测试。',
        409
      )
      check(a.live?.rev !== rev, '该版本已发布。', 409)
      cleanConfig(a.draft, user.role, config)
      if (!a.draft.demo)
        check(
          !store
            .published(user.id)
            .some((x) => x.uid !== user.id && !x.config.demo && x.config.city === a.draft.city),
          '该地区已有其他机构服务。',
          409
        )
      return store.updateAgency(user.id, {
        prior: a.live,
        live: { ...a.draft, time: new Date().toISOString() }
      })
    })
  }
  function getService(uid, city) {
    const offered = store.published(uid).filter((o) => o.config.city === city)
    const own = offered.find((o) => o.uid === uid)
    return (
      own?.config ||
      offered.find((o) => !o.config.demo)?.config || {
        city,
        demo: true,
        name: BY_ID.get(city).name + '文旅问答',
        rev: 'example-' + city,
        tone: 'normal',
        endpoint: 'demo://guide'
      }
    )
  }
  function offer(user, who, target, localDisabled = []) {
    const city = BY_ID.get(target.city),
      topic = target.topic
    check(city && has(TOPICS, topic))
    if ((user && store.profile(user.id).blocked.includes(city.id)) || localDisabled.includes(city.id))
      return { disabled: true, city: city.id }
    const cfg = getService(user?.id, city.id)
    const place = findPlace(city, target.place) || city.places[0]
    const question = city.name + ' · ' + place.name + '，' + queries[topic]
    const grant = issue(pending, { who, city: city.id, rev: cfg.rev, place: place.id, topic })
    return {
      token: grant,
      validForMs: 300000,
      city: city.id,
      name: cfg.name,
      demo: cfg.demo,
      topic,
      question,
      tone: cfg.tone
    }
  }
  async function approve(user, who, b) {
    const v = consume(pending, b.token, who)
    if (b.approve !== true) return { cancelled: true }
    const cfg = getService(user?.id, v.city)
    check(
      cfg.rev === v.rev && !(user && store.profile(user.id).blocked.includes(v.city)),
      '地区已关闭或服务版本改变，请重新确认。',
      409
    )
    const city = BY_ID.get(v.city)
    const question = city.name + ' · ' + findPlace(city, v.place).name + '，' + queries[v.topic]
    const result = await connect(cfg, v.topic, question)
    if (cfg.demo && v.topic === 'story')
      result.answer =
        findPlace(city, v.place).sources[0].note + ' 这是本地资料摘要，完整出处可在「资料与口碑」核对。'
    if (!cfg.rev.startsWith('example-')) {
      const stats = consults.get(cfg.rev) || emptyMetrics()
      stats.total++
      stats[v.topic] = (stats[v.topic] || 0) + 1
      consults.set(cfg.rev, stats)
    }
    return { ...result, name: cfg.name, city: v.city }
  }
  async function weather(id, date, place) {
    const city = BY_ID.get(id)
    check(city)
    const today = new Date(Date.now() + 28800000).toISOString().slice(0, 10)
    const day = isDate(date) ? date : today
    const offset = (Date.parse(day) - Date.parse(today)) / 86400000
    check(offset >= 0 && offset <= 6, '只能查今天起 7 天内的天气，出发前再来核实。')
    const [lon, lat] = findPlace(city, place)?.coord || city.map.center
    const url = new URL('https://api.open-meteo.com/v1/forecast')
    url.search = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      timezone: 'Asia/Shanghai',
      forecast_days: '7'
    }).toString()
    try {
      const res = await fetcher(url, { signal: AbortSignal.timeout(5500), redirect: 'error' })
      const data = await boundedJson(res, 70000),
        d = data.daily,
        index = d.time.indexOf(day)
      if (index < 0) throw new Error()
      const [code, high, low, rain] = [
        d.weather_code,
        d.temperature_2m_max,
        d.temperature_2m_min,
        d.precipitation_probability_max
      ].map((a) => a[index])
      if (![code, high, low, rain].every(Number.isFinite)) throw new Error()
      const label =
        code === 0
          ? '晴'
          : code < 4
            ? '晴间多云'
            : code < 50
              ? '雾'
              : code < 70
                ? '有雨'
                : code < 80
                  ? '降雪'
                  : code < 85
                    ? '阵雨'
                    : code < 90
                      ? '阵雪'
                      : '雷暴'
      return {
        day,
        high: Math.round(high),
        low: Math.round(low),
        rain,
        label,
        fetched: new Date().toISOString(),
        url: url.href
      }
    } catch {
      throw new ApiError(503, '暂时取不到天气。可以先按雨天方案预留室内活动。')
    }
  }
  async function latest(id, topic, place) {
    const city = BY_ID.get(id)
    check(city && has(TOPICS, topic))
    check(config.searchKey, '未启用联网搜索。可先查看当地官方来源。', 503)
    const q =
      '北京' +
      city.name +
      ' ' +
      (findPlace(city, place) || city.places[0]).name +
      ' 官方公告 ' +
      TOPICS[topic]
    try {
      const r = await fetcher('https://open.bigmodel.cn/api/paas/v4/web_search', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.searchKey },
        signal: AbortSignal.timeout(9500),
        body: JSON.stringify({
          search_engine: 'search_std',
          search_query: q,
          count: 8,
          search_recency_filter: 'oneMonth',
          content_size: 'medium',
          search_intent: false
        })
      })
      const result = await boundedJson(r, 300000)
      const links = [],
        sites = new Set()
      for (const item of result.search_result || []) {
        try {
          const url = new URL(item.link)
          if (
            url.protocol !== 'https:' ||
            !url.hostname.endsWith('.gov.cn') ||
            sites.has(url.hostname) ||
            !item.title
          )
            continue
          sites.add(url.hostname)
          links.push({
            url: url.href,
            label: redact(item.title).slice(0, 90),
            note: redact(item.content || '').slice(0, 100),
            published: String(item.publish_date || '').slice(0, 10)
          })
        } catch {}
        if (links.length >= 3) break
      }
      return { q, links, fetched: new Date().toISOString() }
    } catch {
      throw new ApiError(503, '联网核查暂时不可用，行程和原有来源不受影响。')
    }
  }
  return { ballot, rate, metrics, draft, test, publish, offer, approve, weather, latest, purge, discard }
}
