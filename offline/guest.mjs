import {
  PLACES,
  AREAS,
  MAP,
  WIDE,
  TAGS,
  ORIGIN_SHORTCUTS,
  ORIGINS,
  CHECKED_ON,
  SPOTS
} from '../server/catalog.mjs'
import {
  NEEDS,
  FLAGS,
  MEMORIES,
  PARTIES,
  GOALS,
  PACES,
  cleanState,
  cleanTrip
} from '../server/understand.mjs'
import { dialogue, chooseStrategy } from '../server/dialogue.mjs'
import { planDay } from '../server/planner.mjs'
import { queries, samples } from '../server/agency-text.mjs'

const pending = new Map()
const profile = {
  confirmed: [],
  pending: [],
  rejected: [],
  blocked: [],
  favorites: [],
  preferred: [],
  auto: false,
  stats: { gentle: { n: 0, sum: 0 }, scenes: { n: 0, sum: 0 } },
  weights: { official: 1, trip: 1, advisor: 1 },
  nextStrategy: chooseStrategy()
}
export async function api(path, b = {}) {
  if (path === 'bootstrap')
    return {
      offline: true,
      areas: AREAS,
      places: PLACES,
      map: MAP,
      wide: WIDE,
      tags: TAGS,
      originTips: ORIGIN_SHORTCUTS,
      origins: ORIGINS,
      needs: NEEDS,
      flags: FLAGS,
      memories: MEMORIES,
      parties: PARTIES,
      goals: GOALS,
      paces: PACES,
      checkedOn: CHECKED_ON,
      info: { providers: [], defaultProvider: 'local', webSearch: false, realAgency: false, limit: 0 },
      user: null,
      journeys: [],
      profile
    }
  if (path === 'chat') {
    pending.clear()
    const data = await dialogue({
      text: b.text,
      state: b.state,
      action: b.action,
      profile: { ...profile, blocked: b.disabled || [] },
      provider: 'local'
    })
    if (data.memory.explicit && data.memory.items.length)
      data.body = '离线版只在这次对话里参考你的偏好，关闭页面后不会保留。'
    if (data.consult) {
      const { city, place, topic } = data.consult
      if (b.disabled?.includes(city)) data.consent = { disabled: true, city }
      else {
        const token = crypto.randomUUID()
        const c = {
          token,
          validForMs: 300000,
          city,
          topic,
          place,
          name: AREAS[city] + '文旅问答',
          demo: true,
          question: AREAS[city] + ' · ' + SPOTS.get(place).name + '，' + queries[topic]
        }
        pending.set(token, { ...c, until: Date.now() + 300000 })
        data.consent = c
      }
    }
    return data
  }
  if (path === 'consent/discard') {
    for (const [k, c] of pending)
      if ((!b.token || b.token === k) && (!b.city || b.city === c.city)) pending.delete(k)
    return { ok: true }
  }
  if (path === 'consent') {
    const c = pending.get(b.token)
    pending.delete(b.token)
    if (!c || c.until < Date.now()) throw Error('这次确认已失效，请重新发起。')
    if (!b.approve) return { cancelled: true }
    return {
      demo: true,
      name: c.name,
      city: c.city,
      answer:
        c.topic === 'story' && SPOTS.has(c.place) ? SPOTS.get(c.place).sources[0].note : samples[c.topic]
    }
  }
  if (path === 'preview') {
    const s = cleanState(b.state)
    return planDay(s.city, cleanTrip(b.state.effective || s.trip), s.order, s.changes)
  }
  throw Error('请从本机完整版使用此功能。')
}
