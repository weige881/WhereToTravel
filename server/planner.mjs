import { PLACES, SPOTS, AREAS, ORIGINS, distance, referenceScore, distanceText } from './catalog.mjs'
import { unique, cleanTrip, GOALS } from './understand.mjs'
import { railJourney } from './rail.mjs'
export { unique }
export const clock = (m) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0')
export const five = (m) => Math.ceil(m / 5) * 5
export const pretty = (m) =>
  m < 60 ? m + ' 分钟' : Math.floor(m / 60) + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分钟' : '')
const monday = (date) => date && new Date(date + 'T00:00:00Z').getUTCDay() === 1
const tag = (p, k) => (k === 'outdoor' ? !p.tags.includes('indoor') : p.tags.includes(k))
const isPark = (p) =>
  /公园|园·|圆明园/.test(p.name) ||
  ['olympic', 'tao', 'lake', 'yuyuan', 'yuan', 'beihai', 'jingshan', 'heaven', 'ditan'].includes(p.id)
const slow = (t) =>
  t.short || t.steps || t.pace === 'slow' || ['family', 'kids'].includes(t.party) || t.need === 'rest'
export function transit(a, b, t = {}) {
  const d = distance(a, b)
  const walk = t.walkOnly || (!t.directRail && d <= (t.short ? 0.42 : t.steps ? 0.65 : 1.2))
  const minutes = walk
    ? five(Math.max(5, d * (slow(t) ? 23 : 19)))
    : five((d < 1 ? 12 : 18) + d * 4 + ((t.steps || t.short) && d > 1 ? 8 : 0))
  const rail = !walk && !t.noRail ? railJourney(a, b, t) : null
  // Short interchanges can be much slower than going one stop on the surface.
  // Never include a partial rail-only time as a door-to-door estimate.
  const useRail =
    !!rail?.minutes &&
    (t.directRail ||
      t.fewChanges ||
      ((d >= 2 || rail.minutes <= minutes + 15) &&
        rail.changes <= 2 &&
        (!t.short || Math.max(rail.firstKm, rail.lastKm) < 1.1)))
  const invalid = t.directRail && !walk && (!useRail || rail.changes > 0)
  return {
    kind: 'transfer',
    minutes: useRail ? rail.minutes : minutes,
    km: Math.round(d * 100) / 100,
    mode: walk
      ? '步行'
      : useRail
        ? rail.segments.some((s) => s.line === '西郊线')
          ? '轨道交通'
          : '地铁'
        : '地面接驳',
    cost: walk ? 0 : Math.max(5, Math.ceil(d / 8) + 4),
    ...(useRail && !invalid ? { rail } : {}),
    ...(invalid ? { error: '这段路暂时没找到符合要求的地铁直达方案' } : {})
  }
}
function bounds(t) {
  const start =
    t.start ??
    (t.duration >= 330
      ? 570
      : t.goals.some((k) => k === 'sunset' || k === 'nightlife')
        ? 960
        : t.end != null && t.end < 900
          ? Math.max(420, t.end - (t.duration || 150))
          : t.duration >= 180
            ? 630
            : 840)
  const end = Math.min(
    1439,
    t.end ?? 1320,
    start + (t.duration ?? (t.start != null && t.end != null ? 850 : t.pace === 'full' ? 480 : 240))
  )
  return { start, end }
}
export function canFitAnyVisit(t) {
  const { start, end } = bounds(t)
  return PLACES.some((p) => Math.max(start, p.start) + p.min <= Math.min(end, p.end))
}
export function conflict(p, t, secondary = false, skipTime = false) {
  const d = t.origin ? distance(ORIGINS[t.origin], p.coord) : null
  const travel = t.origin ? transit(ORIGINS[t.origin], p.coord, t) : null
  const { start, end } = bounds(t)
  if (!secondary && travel?.error) return travel.error
  if (t.area && t.area !== p.area) return '超出你选的' + AREAS[t.area]
  if (t.rain && !tag(p, 'indoor')) return '主要行程在室外，不能避雨'
  if (t.goals.includes('indoor') && !tag(p, 'indoor')) return '这段路在室外'
  if (t.outside && tag(p, 'indoor')) return '这里主要在室内'
  if (t.noParks && isPark(p)) return '你这次不想去公园'
  if (t.park && !t.rain && !secondary && !isPark(p)) return '你想去公园，这里不符合'
  if (t.walkOnly && d != null && d > 1.8 && !t.travelLimit && !t.radius && !secondary) return '步行过去有点远'
  if (t.steps && tag(p, 'stairs')) return '这段路有台阶'
  if (t.short && !tag(p, 'easy') && (!tag(p, 'sit') || p.min > 35)) return '这段路需要多走一会儿'
  if (t.crowd && p.crowd >= 3) return '这边有比较明显的人流风险'
  if (
    t.localOnly &&
    ((!tag(p, 'local') && !['bamboo', 'olympic', 'chaoyang', 'ditan', 'library'].includes(p.id)) ||
      ['qian', 'gulou', 'zone', 'imperial', 'xi'].includes(p.id))
  )
    return '这里偏热门打卡路线'
  if (t.free && p.cost > 0) return '需要预留门票预算'
  if (t.budget != null && t.budget < p.cost) return '门票预留超出预算'
  if (
    !secondary &&
    (t.near || (t.short && t.near !== false)) &&
    d != null &&
    !t.radius &&
    !t.travelLimit &&
    d > 8
  )
    return '离你的出发地偏远'
  if (t.radius && d != null && d > t.radius) return '直线距离就已超过 ' + t.radius + ' 公里'
  if (!secondary && travel && t.travelLimit && travel.minutes > t.travelLimit)
    return '路上估计要花 ' + travel.minutes + ' 分钟'
  if (monday(t.date) && tag(p, 'mon')) return '周一先避开可能闭馆的场馆'
  const crossed = t.avoid.find(
    (g) =>
      tag(p, g) &&
      [
        'water',
        'riverbank',
        'lakeside',
        'green',
        'indoor',
        'outdoor',
        'stairs',
        'food',
        'art',
        'history',
        'nightlife',
        'photo',
        'read',
        'picnic'
      ].includes(g)
  )
  if (crossed) return '这处仍然偏向「' + GOALS[crossed] + '」'
  if (!skipTime) {
    const arrive = Math.max(start + (travel?.minutes || 0), p.start)
    if (start >= p.end || end < p.start + p.min) return '不在这里的建议游玩时间内'
    if (arrive + p.min > Math.min(end - (t.round ? travel?.minutes || 0 : 0), p.end))
      return '留给路上和停留的时间不够'
  }
  return ''
}
const reasons = {
  rest: [
    ['sit', 14],
    ['easy', 10],
    ['quiet', 5],
    ['stairs', -45],
    ['green', 3]
  ],
  unwind: [
    ['quiet', 16],
    ['green', 6],
    ['water', 3],
    ['lively', -15],
    ['sit', 6]
  ],
  company: [
    ['talk', 13],
    ['easy', 4],
    ['sit', 4],
    ['local', 2]
  ],
  energy: [
    ['lively', 16],
    ['local', 5],
    ['food', 6],
    ['quiet', -8]
  ],
  curious: [
    ['art', 6],
    ['history', 7],
    ['local', 6],
    ['photo', 4]
  ],
  move: [
    ['walk', 13],
    ['green', 6],
    ['water', 3],
    ['run', 2]
  ]
}
const scenes = {
  riverbank: 32,
  lakeside: 32,
  water: 27,
  green: 23,
  sit: 16,
  walk: 14,
  quiet: 18,
  local: 18,
  photo: 23,
  sunset: 35,
  nightlife: 31,
  lively: 19,
  history: 24,
  art: 38,
  read: 41,
  food: 32,
  indoor: 18,
  outdoor: 3,
  talk: 14,
  picnic: 35,
  run: 45
}
export function ranked(trip, opts = {}) {
  const t = cleanTrip(trip),
    out = []
  for (const p of PLACES) {
    if (opts.ban?.includes(p.id) || conflict(p, t, opts.secondary, opts.skipTime)) continue
    let score = 0
    const matches = t.goals.filter((k) => tag(p, k))
    for (const g of matches) score += scenes[g] || 8
    // “安静地看展” still requires an exhibition. Mood alone must not
    // outrank the activity when a compatible candidate exists.
    const activity = t.goals.filter((k) => ['read', 'art', 'food', 'run', 'picnic'].includes(k))
    if (!opts.secondary && activity.length && !activity.some((g) => matches.includes(g))) score -= 52
    if (
      t.crowd &&
      t.goals.includes('lively') &&
      t.goals.includes('local') &&
      tag(p, 'food') &&
      tag(p, 'local')
    )
      score += 25
    for (const [g, k] of reasons[t.need] || []) if (tag(p, g)) score += k
    if (t.tired || t.crowd || t.goals.includes('quiet')) score += (3 - p.crowd) * (t.crowd ? 8 : 4)
    if (t.crowd && tag(p, 'quiet')) score += 6
    if (t.park && isPark(p)) score += 23
    if (t.party === 'kids') score += tag(p, 'kids') ? 27 : -15
    if (t.party === 'family') score += tag(p, 'easy') && tag(p, 'sit') ? 13 : -4
    if (t.party === 'pair' && tag(p, 'sunset')) score += 5
    if (t.party === 'friends' && tag(p, 'talk')) score += 6
    if (t.party === 'solo' && tag(p, 'quiet')) score += 3
    if (slow(t)) score += tag(p, 'easy') ? 8 : -4
    if (t.steps && tag(p, 'easy')) score += 8
    if (t.localOnly && tag(p, 'local')) score += 7
    if (t.localOnly && !t.park && !isPark(p) && tag(p, 'local')) score += 6
    if (t.budget != null && p.cost === 0) score += 4
    if (t.start >= 1000 && tag(p, 'nightlife')) score += 9
    if (t.goals.includes('food') && p.id === 'qian') score += 18
    if (t.goals.includes('history') && p.id === 'cap') score += 7
    if (t.goals.includes('photo') && t.goals.includes('sunset') && p.id === 'jingshan') score += 10
    if (t.goals.includes('green') && p.id === 'ditan') score += 8
    if (t.goals.includes('water') && ['west', 'river', 'moon', 'bamboo'].includes(p.id)) score += 5
    if (!t.origin && !t.area && p.id === 'bamboo') score += 6
    if (p.id === 'canal' && t.short) score -= 15
    if (tag(p, 'indoor') && !t.rain && !t.goals.some((g) => ['indoor', 'read', 'art', 'history'].includes(g)))
      score -= 12
    const d = opts.anchor
      ? distance(opts.anchor, p.coord)
      : t.origin
        ? distance(ORIGINS[t.origin], p.coord)
        : null
    if (d != null && t.fewChanges) {
      const journey = transit(opts.anchor || ORIGINS[t.origin], p.coord, t)
      if (journey.rail) score -= journey.rail.changes * 12
      else if (journey.mode !== '步行') score -= 18
    }
    if (d != null) score -= d * (opts.anchor ? 6 : t.near ? 11 : t.short ? 5 : 2.5)
    if (
      !opts.secondary &&
      t.goals.some((g) => g === 'riverbank' || g === 'lakeside') &&
      !matches.some((g) => g === 'riverbank' || g === 'lakeside')
    )
      score -= 38
    score += referenceScore(p, opts.weights) * 3
    out.push({ id: p.id, score: Math.round(score * 100) / 100, matches, distance: d })
  }
  return out.sort((a, b) => b.score - a.score)
}

export function recommend(t, opts = {}) {
  const list = ranked(t, opts)
  if (!list.length) return []
  const first = SPOTS.get(list[0].id)
  if (t.one || opts.single) return list.slice(0, 1)
  const alts = list
    .slice(1)
    .filter(
      (r) =>
        !t.goals.some(
          (g) =>
            ['riverbank', 'lakeside'].includes(g) &&
            first.tags.includes(g) &&
            !SPOTS.get(r.id).tags.includes(g)
        ) && r.score >= list[0].score - (t.near ? 25 : 38)
    )
  const second = alts.find((r) => distance(first.coord, SPOTS.get(r.id).coord) > 0.7) || alts[0]
  return second ? [list[0], second] : list.slice(0, 1)
}
export function explain(p, trip) {
  const t = cleanTrip(trip)
  const phrases = []
  if (t.origin) phrases.push('从' + t.origin + '直线' + distanceText(distance(ORIGINS[t.origin], p.coord)))
  if (t.crowd && p.crowd < 3) phrases.push(p.crowd < 2 ? '避开主要打卡人流' : '选外围，避开高峰')
  if (t.origin && (t.directRail || t.fewChanges)) {
    const rail = transit(ORIGINS[t.origin], p.coord, t).rail
    if (rail) phrases.push(rail.changes ? '地铁换乘 ' + rail.changes + ' 次' : '地铁不换乘')
  }
  if (t.short && tag(p, 'easy')) phrases.push('只走近处一段')
  if (t.rain && tag(p, 'indoor')) phrases.push('在室内躲雨')
  if (t.party === 'kids' && tag(p, 'kids')) phrases.push('孩子也有地方停下来')
  if (t.party === 'family' && tag(p, 'sit')) phrases.push('陪长辈走走停停')
  if ((t.budget != null || t.free) && !p.cost) phrases.push('不预留门票费')
  for (const k of t.goals)
    if (
      !(k === 'water' && t.goals.some((g) => ['riverbank', 'lakeside'].includes(g))) &&
      tag(p, k) &&
      !((k === 'quiet' && t.crowd) || (k === 'sit' && t.short))
    )
      phrases.push(GOALS[k])
  return phrases.length
    ? phrases.slice(0, 3)
    : p.tags
        .filter((k) => GOALS[k])
        .slice(0, 2)
        .map((k) => GOALS[k])
}
const bad = (error, id) => ({ ok: false, order: [], rows: [], changes: {}, error, at: id })
function schedule(raw, order, custom = {}) {
  const t = cleanTrip(raw),
    { start, end } = bounds(t)
  if (!order.length) return bad('至少保留一个想去的地方。')
  if (order.length > 6) return bad('这一天最多安排六处。')
  if (new Set(order).size !== order.length || order.some((k) => !SPOTS.has(k)))
    return bad('站点重复或不在北京清单里。')
  if (end <= start) return bad('结束时间需要晚于出发时间。')
  const rows = [],
    changes = {},
    warnings = []
  let now = start,
    cost = 0,
    ride = 0,
    coord = t.origin && ORIGINS[t.origin],
    km = 0,
    hadLunch = false
  const push = (kind, label, min, details = {}) => {
    rows.push({ ...details, kind, label, start: now, end: now + min, minutes: min })
    now += min
  }
  const addRide = (to, title) => {
    if (!coord) return
    const r = transit(coord, to, t)
    if (r.error) return r.error
    ride += r.cost
    km += r.km
    push('transfer', title, r.minutes, r)
  }
  const budget = t.budget
  for (const [n, id] of order.entries()) {
    const p = SPOTS.get(id)
    const blocked = conflict(p, t, n !== 0, true)
    if (blocked) return bad(p.name + '安排不上。' + blocked + '。', id)
    if (n > 0) {
      if (!hadLunch && start < 690 && end >= 815 && now >= 680 && now < 845) {
        push('meal', '在附近吃午饭', slow(t) ? 60 : 50)
        hadLunch = true
      } else if ((slow(t) || n % 2 === 0) && rows.at(-1)?.minutes >= 40)
        push('pause', '歇一会儿再走', slow(t) ? 20 : 15)
    }
    const rideError = addRide(p.coord, '前往' + p.name)
    if (rideError) return bad(p.name + '安排不上。' + rideError + '。', id)
    if (now < p.start) {
      if (p.start - now > 120)
        return bad('去' + p.name + '还太早，建议 ' + clock(p.start) + ' 前后再到。', id)
      push('pause', '留点空当，等到合适的时段', p.start - now)
    }
    if (n > 0 && !hadLunch && start < 690 && end >= 815 && now >= 705 && now < 845) {
      push('meal', '在附近吃午饭', slow(t) ? 60 : 50)
      hadLunch = true
    }
    const back =
      t.round && t.origin && n === order.length - 1 ? transit(p.coord, ORIGINS[t.origin], t).minutes : 0
    const target =
      custom[id] ??
      (order.length === 1 && t.duration && t.duration <= 120
        ? Math.min(120, t.duration)
        : t.short || t.need === 'rest'
          ? Math.max(p.min, Math.min(35, p.stay))
          : p.stay)
    const stay = custom[id] ?? Math.min(target, Math.min(end - back, p.end) - now)
    if (
      !Number.isInteger(stay) ||
      stay < p.min ||
      stay > 360 ||
      now + stay > p.end ||
      now + stay + back > end
    )
      return bad(
        p.name +
          '至少留 ' +
          p.min +
          ' 分钟，' +
          (now + Math.max(p.min, stay) > p.end
            ? '这会超出建议游玩时段。'
            : '现在的时间放不下，试试少一站或早些出发。'),
        id
      )
    cost += p.cost
    if (budget != null && cost > budget) return bad('门票合计要预留约 ' + cost + ' 元，超出了你的预算。', id)
    if (custom[id] != null) changes[id] = stay
    push('stop', p.name, stay, { id, cost: p.cost })
    coord = p.coord
  }
  if (t.round && t.origin) {
    const error = addRide(ORIGINS[t.origin], '回到' + t.origin)
    if (error) return bad('回程' + error + '。', order.at(-1))
  }
  if (rows.some((r) => r.mode === '地面接驳'))
    warnings.push('地面接驳按直线距离粗估，请另查公交或打车时间与费用。')
  if (rows.some((r) => r.rail?.outside.length))
    warnings.push('有一段可能要出站换乘，请核对进出站方式与票价。')
  const meal = hadLunch ? 30 : 0
  if ((t.radius || t.travelLimit || t.walkOnly || t.near) && !t.origin)
    warnings.push('没有起点，无法核实距离和通勤限制。')
  if (t.round && !t.origin) warnings.push('没有起点，这里只算到场后的时间。')
  if (budget != null && cost + ride + meal > budget)
    warnings.push('把交通和午饭也算上，参考花费超过预算。可以自带餐食或改成单站。')
  if (t.steps) warnings.push('已避开必爬台阶的路线，具体无障碍入口仍要核对。')
  if (t.near && t.origin && distance(ORIGINS[t.origin], SPOTS.get(order[0]).coord) > 4)
    warnings.push('附近的选择有限，第一站仍有一段路。')
  if (t.date && monday(t.date) && order.includes('zone')) warnings.push('周一只安排街区，独立展厅可能休馆。')
  if (!t.date && order.some((k) => tag(SPOTS.get(k), 'mon')))
    warnings.push('还没选日期。周一、节假日和临展换展期间请先看闭馆及预约公告。')
  if (t.departureAt)
    warnings.push('已在 ' + clock(t.departureAt) + ' 前留出缓冲，尚未计入从最后一站到车站或机场的时间。')
  return {
    ok: true,
    order: [...order],
    rows,
    start,
    end: now,
    until: end,
    changes,
    total: now - start,
    cost,
    ride,
    meal,
    km: Math.round(km * 10) / 10,
    warnings
  }
}

export function planDay(city, t, requested, custom = {}) {
  if (!requested?.length) return bad('先挑一个出发的地方。')
  return schedule(t, requested, custom)
}
export function buildDay(raw, first, opts = {}) {
  const t = cleanTrip(raw),
    { start, end } = bounds(t),
    span = end - start
  const wanted = unique(opts.ids?.length ? opts.ids : [first || ranked(t, opts)[0]?.id].filter(Boolean))
  if (!wanted.length)
    return bad(
      t.travelLimit
        ? '单程 ' + t.travelLimit + ' 分钟的范围内，没找到能排进日程的去处。'
        : t.rain
          ? '这个时段没有合适的室内去处，先不勉强安排。'
          : '按目前的时间和出行要求，没有合适的站点可以安排。'
    )
  let plan = schedule(t, wanted)
  if (!plan.ok || opts.only || t.one || t.duration <= 100) return plan
  const enough = span >= 380 ? (slow(t) ? 3 : 4) : span >= 180 ? (slow(t) ? 2 : 3) : 2
  const target = Math.min(
    6,
    Math.max(1, enough + (t.pace === 'full' ? 1 : 0) - (t.short && !t.duration ? 1 : 0))
  )
  while (plan.order.length < target) {
    const anchor = SPOTS.get(plan.order.at(-1))
    const options = ranked(t, {
      ...opts,
      secondary: true,
      skipTime: true,
      anchor: anchor.coord,
      ban: [...plan.order, ...(opts.ban || [])]
    })
    let next
    for (const alt of options) {
      if (alt.distance > (t.near ? 3 : t.short && span < 300 ? 3.5 : span <= 240 ? 5 : 8)) continue
      if (
        [...plan.order].some((id) => ['canal', 'bamboo'].includes(id)) &&
        ['canal', 'bamboo'].includes(alt.id)
      )
        continue
      const temp = schedule(t, [...plan.order, alt.id])
      if (temp.ok) {
        next = temp
        break
      }
    }
    if (!next) break
    plan = next
  }
  return plan
}
export function editDay(city, t, action, order, changes = {}) {
  let ids = [...order],
    draft = { ...changes }
  const ops = action?.type === 'sequence' ? action.operations : [action]
  if (!Array.isArray(ops) || !ops.length || ops.length > 6) return bad('这次没有可用的调整。')
  for (const op of ops) {
    if (!op || typeof op !== 'object') return bad('请检查要调整的地方。')
    const i = ids.indexOf(op.id),
      j = ids.indexOf(op.other)
    if (
      op.type === 'reorder' &&
      Array.isArray(op.order) &&
      op.order.length === ids.length &&
      op.order.every((id) => ids.includes(id))
    )
      ids = [...op.order]
    else if (op.type === 'append' && i < 0 && SPOTS.has(op.id)) ids.push(op.id)
    else if (op.type === 'replace' && ids.includes(op.old) && i < 0 && SPOTS.has(op.id)) {
      ids[ids.indexOf(op.old)] = op.id
      delete draft[op.old]
    } else if (i < 0) return bad('清单里还没有这个地方，没改动原来的顺序。')
    else if (op.type === 'remove') {
      ids.splice(i, 1)
      delete draft[op.id]
    } else if (op.type === 'swap' && j >= 0) [ids[i], ids[j]] = [ids[j], ids[i]]
    else if (op.type === 'move' && Number.isInteger(op.index) && op.index >= 0 && op.index < ids.length) {
      ids.splice(i, 1)
      ids.splice(op.last ? ids.length : op.index, 0, op.id)
    } else if (op.type === 'duration' && Number.isInteger(op.minutes)) {
      const before =
        schedule(t, ids, draft).rows.find((r) => r.id === op.id)?.minutes || SPOTS.get(op.id).stay
      draft[op.id] =
        op.relative === 1 ? before + op.minutes : op.relative === -1 ? before - op.minutes : op.minutes
    } else return bad('这项调整没有生效，仍保留原来的顺序。')
  }
  return schedule(t, ids, draft)
}
