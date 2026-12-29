import { agencyTopics, consultationTopic } from './agency-text.mjs'
import { conversationCues } from './tone.mjs'
import { asksForView, galleryAction } from './views.mjs'
import { itineraryGuard, previousSubject, repeatQuestion } from './followups.mjs'
import { SPOTS, PLACES, AREAS, ORIGINS } from './catalog.mjs'
export { ORIGINS }
export const NEEDS = {
  rest: '歇歇脚',
  unwind: '给脑子放个假',
  company: '好好相处',
  energy: '沾点人气',
  curious: '看看新鲜事',
  move: '舒展身体'
}
export const PARTIES = { solo: '一个人', pair: '和伴侣', family: '陪长辈', kids: '带孩子', friends: '和朋友' }
export const GOALS = {
  water: '看水',
  riverbank: '河岸',
  lakeside: '湖畔',
  green: '树荫草木',
  quiet: '清静',
  walk: '散散步',
  sit: '坐一会儿',
  food: '逛吃',
  art: '看展',
  history: '古迹人文',
  photo: '拍照',
  local: '街巷日常',
  lively: '热闹',
  talk: '边走边聊',
  sunset: '日落',
  nightlife: '夜景',
  read: '阅读',
  picnic: '野餐',
  run: '跑步',
  indoor: '室内',
  outdoor: '户外'
}
export const PACES = { slow: '走慢一点', balanced: '节奏适中', full: '多看几处' }
export const FLAGS = {
  steps: '少台阶',
  crowd: '避开人群',
  near: '离出发点近',
  localOnly: '不去热门景点',
  rain: '考虑雨天',
  round: '算上往返',
  short: '少走路',
  free: '免门票',
  one: '只去一处',
  noParks: '不去公园',
  park: '想去公园',
  walkOnly: '只步行',
  noRail: '不坐地铁',
  fewChanges: '地铁少换乘',
  directRail: '地铁不换乘',
  outside: '只在室外'
}
export const MEMORIES = {
  ...GOALS,
  ...PARTIES,
  ...PACES,
  steps: '少台阶',
  crowd: '避开人群',
  localOnly: '不去热门景点',
  short: '少走路'
}
export const SLOTS = ['need', 'scene', 'origin', 'company', 'pace', 'time', 'budget', 'compass', 'listen']
export const LABELS = {
  need: '想得到什么',
  scene: '偏爱的环境',
  origin: '大概从哪儿出发',
  company: '和谁一起',
  pace: '走多少合适',
  time: '可用时间',
  budget: '花费',
  compass: '更喜欢哪种感觉',
  listen: '想说说的事'
}
export const unique = (xs) => [...new Set(xs)]
export const SOURCE_KEYS = ['official', 'trip', 'advisor']
export const has = (obj, key) => Object.hasOwn(obj, key)
export const arr = (v) => (Array.isArray(v) ? v : [])
export const knownMemory = (k) => typeof k === 'string' && has(MEMORIES, k)
export const cleanMemory = (a) => unique(arr(a).filter(knownMemory))
export const isDate = (v) =>
  typeof v === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v
const bounds = (v, min, max) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
export function redact(s) {
  return String(s || '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\b(?:sk-|Bearer\s+)[\w./+=-]{6,}/gi, '[密钥已隐藏]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[邮箱已隐藏]')
    .replace(/(?:\d[\s.-]*){7,}[xX]?/g, (v) => (isDate(v.trim()) ? v : '[长号码已隐藏]'))
    .replace(
      /(?:身份证|证件|手机号|微信号|学号|护照|银行卡|家庭住址|真实姓名|姓名|我叫|我的名字|本人名叫|病历|病史|诊断|密钥|密码|API[ _-]?KEY)[^，。；！？,;!?]{0,80}/gi,
      '[敏感信息已隐藏]'
    )
    .trim()
    .slice(0, 900)
}
export const isSensitive = (s) =>
  /(?:已隐藏|生病|高血压|糖尿病|孕妇|残疾|抑郁|确诊|姓名|我叫|我的名字|病史|住址|身份证|证件|电话|病历|护照|银行卡|学号|手机号|密钥|过敏|轮椅|癌症)/i.test(
    s
  )
const CN = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  十一: 11,
  十二: 12
}
export const num = (v) => CN[v] ?? Number(v)
function normalized(s) {
  return s.replace(
    /[一二两三四五六七八九][千百][零一二两三四五六七八九十百]*|[一二两三四五六七八九]?十[一二三四五六七八九]?(?=元|块|分钟)/g,
    (amount) => {
      let sum = 0,
        digit = 0,
        last = 1
      for (const c of amount) {
        if ('千百十'.includes(c)) {
          last = { 千: 1000, 百: 100, 十: 10 }[c]
          sum += (digit || 1) * last
          digit = 0
        } else digit = num(c)
      }
      if (digit) sum += digit * (amount.at(-2) === '零' ? 1 : Math.max(1, last / 10))
      return String(sum)
    }
  )
}
function parseDate(s, today) {
  const now = new Date((today || new Date(Date.now() + 28800000).toISOString().slice(0, 10)) + 'T00:00:00Z')
  let date = s.match(/\b(20\d\d-\d\d-\d\d)\b/)?.[1]
  const explicit = s.match(/(?:(20\d\d)年)?(\d{1,2})月(\d{1,2})[日号]?/)
  if (explicit) {
    const md = '-' + explicit[2].padStart(2, '0') + '-' + explicit[3].padStart(2, '0')
    let year = Number(explicit[1] || now.getUTCFullYear())
    if (!explicit[1] && year + md < now.toISOString().slice(0, 10)) year++
    date = year + md
  }
  if (isDate(date)) return date
  let delta = /后天/.test(s) ? 2 : /明天|明早|明晚/.test(s) ? 1 : /今天|今日|今晚|今早/.test(s) ? 0 : null
  const weekday = s.match(/(下)?(?:周|星期|礼拜)([一二三四五六日天末])/)
  if (weekday) {
    const target = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7, 末: 6 }[weekday[2]]
    const day = now.getUTCDay() || 7
    delta = target - day + (weekday[1] ? 7 : target < day ? 7 : 0)
  }
  if (delta !== null) return new Date(now.valueOf() + 86400000 * delta).toISOString().slice(0, 10)
}
function parseTime(s) {
  const fields = {}
  const times = Array.from(
    s.matchAll(
      /(上午|早上|早晨|下午|中午|傍晚|晚上)?(\d{1,2}|十一|十二|[一二两三四五六七八九十])(?:[:：](\d\d)|点(半|[0-5]?\d分?)?|时(?!间|候|段|长|刻|差))/g
    )
  )
  for (const [j, m] of times.entries()) {
    let hour = num(m[2])
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 10)
    const before = s.slice(Math.max(0, m.index - 6), m.index)
    const end =
      /^(?:(?:之|以)?前|(?:就|还|得|要|必须|准时|需要|能|的|去|出发)*?(?:回去|收尾|返程|回来|回家|离开|结束|赶车|赶高铁|回校|回学校|回宿舍|走完|收工|到家|坐火车|上车|撤离|撤了|赶火车|到火车站|到机场|到车站|的?高铁|的?火车|的?动车|的?飞机|赶飞机|的?航班|走了)|(?:就|得|要|必须|准时|需要)+走)/.test(
        after
      ) ||
      /(?:最迟|最晚|不晚于|截止到|结束时间|玩到|到)$/.test(before) ||
      j > 0
    const period =
      m[1] || Array.from(s.slice(0, m.index).matchAll(/上午|早上|早晨|下午|晚上|中午|傍晚|夜里/g)).at(-1)?.[0]
    const afternoon = /下午|晚上|中午|傍晚|夜里/
    if (
      hour > 0 &&
      hour < 12 &&
      (afternoon.test(period) ||
        (!m[1] &&
          end &&
          ((!period && hour < 7) || (fields.start != null && hour * 60 < fields.start && hour + 12 < 24))))
    )
      hour += 12
    if (hour > 23 || Number(m[3]) > 59) continue
    const minute = hour * 60 + Number(m[3] || (m[4] === '半' ? 30 : m[4]?.replace('分', '') || 0))
    if (end) {
      const travel = after.match(/^(?:(?:要|坐|的|赶|赶上|得|乘坐|乘){0,4})(高铁|火车|动车|飞机|航班)/)?.[1]
      const reserve = !travel ? 0 : /飞机|航班/.test(travel) ? 120 : 60
      if (reserve && minute - reserve <= 1260) {
        fields.departureAt = minute
        fields.end = Math.max(420, minute - reserve)
      } else if (minute >= 0 && minute <= 1439) fields.end = minute
    } else if (minute >= 0 && minute <= 1439) fields.start = minute
  }
  if (/睡到自然醒|晚点出发|不早起/.test(s) && !fields.start) fields.start = 630
  if (/下午半天|只有下午|就下午|下午出发/.test(s) && !fields.start) fields.start = 810
  if (/上午半天|只有上午/.test(s) && !fields.end) fields.end = 720
  if (/早上出发|一早出发/.test(s) && !fields.start) fields.start = 480
  return fields
}
function parsePlanChange(s, state) {
  if (state.order.length) {
    s = s
      .replace(
        /(末站|最后一站)(?=换|改|挪|调|删|去掉|移|替|排|放|多|少|增加|要)/g,
        '第' + state.order.length + '站'
      )
      .replace(/(?:前两站|前2站)/g, '第一站和第二站')
      .replace(/首站/g, '第一站')
      .replace(/倒数第二站/g, '第' + Math.max(1, state.order.length - 1) + '站')
      .replace(
        /(第一站|第二站|第三站|第四站|第五站|第六站)(?:放到前面|到前面|挪前面|放在前面|排在前面|挪到最前面)/g,
        '$1置顶'
      )
  }
  const matches = extractPlaces(s, state.city)
  const removing = /(不要(?:去|看)?|取消|去掉|删掉|删除|移除|删去|不去|不想去|跳过|不逛|别去)/.test(s)
  const ordinal = num(s.match(/第(十一|十二|[一二三四五六七八九十]|[1-9]\d?)(?:站|个景点|个地方|处)/)?.[1])
  const lastSubject = /^[^第]*(?:最后一站|末站)/.test(s) && !matches.length
  const place = matches[0]?.p.id || (lastSubject ? state.order.at(-1) : state.order[ordinal - 1])
  let editError
  let edit
  if (state.order.length) {
    const ords = Array.from(s.matchAll(/第?([一二三四五六七1234567])(?:站|个点|个景点)/g)).map(
      (m) => num(m[1]) - 1
    )
    if (/反过来|反一下|反着走|倒序|顺序倒过来/.test(s))
      edit = { type: 'reorder', order: [...state.order].reverse() }
    else if (/交换|对调|调换|互换/.test(s))
      edit = {
        type: 'swap',
        id: matches[0]?.p.id || state.order[ords[0] ?? 0],
        other: matches[1]?.p.id || state.order[ords[1] ?? 1]
      }
    else if (
      /换成|改成|替换|改为|换为|换到|改去/.test(s) &&
      (matches.length >= 2 || (matches.length === 1 && ordinal))
    )
      edit = {
        type: 'replace',
        old: matches.length >= 2 ? matches[0].p.id : state.order[ordinal - 1],
        id: matches.at(-1).p.id
      }
    else if (removing && (place || /最后|一站|少一/.test(s)))
      edit = { type: 'remove', id: place || state.order.at(-1) }
    else if (
      matches.length &&
      /增加|加上|加个|加一|加入|加进|排进|加到(?:行程|路线)|想去|再去|插入|顺带|顺便/.test(s) &&
      !state.order.includes(place)
    )
      edit = { type: 'append', id: place }
    else if (
      place &&
      /交换顺序|提前|提到|排在|挪到|放到|调到|排到|移到|改到|换到|移至|调至|放在|第一位|第一站去|到最后|放最后|在最后|排最后|最前|置顶|置尾|先看|先去/.test(
        s
      ) &&
      !/分钟|小时|一刻钟/.test(s)
    ) {
      const last = !lastSubject && /最后|末尾|收尾|置尾/.test(s) && !/最前|置顶/.test(s)
      const at = last
        ? state.order.length - 1
        : /提前|先看|先去|最前|置顶/.test(s)
          ? 0
          : Math.max(0, ords.at(-1) ?? 0)
      edit = { type: 'move', id: place, index: at, last }
    } else if (place && /分钟|小时|一刻钟/.test(s) && !/总共|一共|一共只有|只有|只能玩|没时间/.test(s)) {
      const d = s
        .replace(/(\d+|[一二两三四五六七八九十])个?半小时/g, (_, n) => String(num(n) * 60 + 30) + '分钟')
        .replace(/半个?小时/g, '30分钟')
        .replace(/一刻钟/g, '15分钟')
        .match(/(\d+|十一|十二|[一二两三四五六七八九十])(?:个)?(小时|分钟)/)
      if (d)
        edit = {
          type: 'duration',
          id: place,
          minutes: num(d[1]) * (d[2] === '小时' ? 60 : 1),
          relative: /多留|多待|多玩|多停|多逛|多看|延长|增加|加长/.test(s)
            ? 1
            : /缩短|少待|少逛|少留|少玩|减少/.test(s)
              ? -1
              : 0
        }
    }
  }
  if (state.order.length && ordinal > state.order.length && !(edit?.type === 'move' && matches.length))
    editError = '当前只有 ' + state.order.length + ' 站。告诉我要调整的站名或清单里的序号即可。'
  if (
    state.order.length &&
    !edit &&
    !editError &&
    /(?:把|将|帮我|先|再)?第(?:[一二三四五六123456])站.{0,6}(?:改成|换成|换到|延长|多待|缩短|少留|多留|减少|替换)|(?:加入|追加|增加|添加|加上|再加一站).{1,12}$/.test(
      s
    )
  )
    editError = '我没认出要换的地点或具体时长。可以在清单里点选，这次先保留原行程。'
  return { place, edit, editError }
}
// Resolve ordinals against the visible list once. A batch is applied to a draft,
// so one impossible edit cannot leave half of the user's request in effect.
function planChange(s, state) {
  const single = parsePlanChange(s, state)
  if (!state.order.length) return single
  const specific = extractPlaces(s)
  // Visiting another pin does not put it on the timeline. An explicit
  // "add this one" resolves only to the currently previewed place.
  if (
    !specific.length &&
    state.focus &&
    !state.order.includes(state.focus) &&
    /^(?:那就|那|好|好[的啊]|可以|也|就|再|请|帮我|麻烦|把它|把这个|把这站|把这里|把这一处|把这个地方|给我|也把它){0,5}(?:加上|加进去|加进来|加在最后|排进去|加到最后|加进|加入|加到|放进|排进|放入)(?:我|的|原来|原|现有|这个|它|这里|这站|这一站|这处|这一处|行程|路线|里|中|吧|了|去|[呀啊。！!，,])*$/.test(
      s
    )
  )
    return { edit: { type: 'append', id: state.focus } }
  const instead = extractPlaces(s)
    .filter((m) => !state.order.includes(m.p.id))
    .at(-1)
  if (
    instead &&
    state.focus &&
    state.order.includes(state.focus) &&
    /不去这|这里算了|不想去这|换掉这|改去|换成|改成|换为/.test(s) &&
    !/(第[一二三四五六1-6]站|末站|最后一站|首站)/.test(s) &&
    !extractPlaces(s).some((m) => state.order.includes(m.p.id))
  )
    return { edit: { type: 'replace', old: state.focus, id: instead.p.id } }
  const parts = s
    .split(/(?:[，,。；;]|然后|接着|最后再|再(?=把|将|去掉|删除|删掉|取消|调|加|移除|多留))+/)
    .filter(Boolean)
  if (parts.length < 2) return single
  const batch = parts.map((p) => parsePlanChange(p, state))
  const issue = batch.find((x) => x.editError)
  const edits = batch
    .map((x) => x.edit)
    .filter(Boolean)
    .filter(
      (a, i, all) => a.type !== 'remove' || all.findIndex((b) => b.type === 'remove' && b.id === a.id) === i
    )
  if (issue) return { editError: issue.editError }
  if (edits.length > 6) return { editError: '一次可以调整六处，这次没有更改清单。' }
  if (edits.length === 1) return { ...single, edit: edits[0] }
  if (!edits.length) return single
  return { place: batch.find((x) => x.place)?.place, edit: { type: 'sequence', operations: edits } }
}

const safeList = (v, keys, n = 8) =>
  unique(arr(v).filter((k) => typeof k === 'string' && has(keys, k))).slice(0, n)
const ids = (v, n = 8) => unique(arr(v).filter((k) => SPOTS.has(k))).slice(0, n)
export const cleanTrip = (input) => {
  const v = input && typeof input === 'object' ? input : {},
    t = { goals: safeList(v.goals, GOALS), avoid: safeList(v.avoid, GOALS) }
  for (const [k, list] of Object.entries({
    origin: ORIGINS,
    need: NEEDS,
    party: PARTIES,
    pace: PACES,
    area: AREAS
  })) {
    if (typeof v[k] === 'string' && has(list, v[k])) t[k] = v[k]
  }
  for (const k of [...Object.keys(FLAGS), 'tired', 'cheer', 'uncertain'])
    if (typeof v[k] === 'boolean') t[k] = v[k]
  for (const [k, lo, hi] of [
    ['people', 1, 50],
    ['duration', 5, 900],
    ['start', 0, 1439],
    ['end', 0, 1439],
    ['budget', 0, 99000],
    ['travelLimit', 1, 180],
    ['departureAt', 420, 1439]
  ])
    if (bounds(v[k], lo, hi)) t[k] = v[k]
  if (Number.isFinite(v.radius) && v.radius >= 0.001 && v.radius <= 100)
    t.radius = Math.round(v.radius * 1000) / 1000
  if (isDate(v.date)) t.date = v.date
  if (t.noParks) t.park = false
  if (t.walkOnly && t.near === undefined) t.near = true
  if (t.walkOnly || t.noRail) {
    delete t.directRail
    delete t.fewChanges
  }
  if (t.directRail) delete t.fewChanges
  return t
}
export function cleanState(raw) {
  const v = raw && typeof raw === 'object' ? raw : {}
  const order = ids(v.order, 6)
  const focus = SPOTS.has(v.focus) ? v.focus : null
  const inGallery = v.fact === 'photo' && !!focus
  const history = inGallery ? ids(v.photoHistory, PLACES.length).filter((id) => id !== focus) : undefined
  const queue = inGallery
    ? ids(v.photoQueue, PLACES.length).filter((id) => id !== focus && !history.includes(id))
    : undefined
  const changes = {}
  for (const id of order) if (bounds(v.changes?.[id], 5, 360)) changes[id] = v.changes[id]
  return {
    trip: cleanTrip(v.trip),
    city: typeof v.city === 'string' && has(AREAS, v.city) ? v.city : SPOTS.get(order[0])?.area,
    order,
    changes,
    focus,
    routeFocus: order.includes(v.focus) ? v.focus : order.includes(v.routeFocus) ? v.routeFocus : order[0],
    previousFocus: SPOTS.has(v.previousFocus) && v.previousFocus !== v.focus ? v.previousFocus : undefined,
    photoHistory: history,
    recommendations: ids(v.recommendations, 4),
    avoidIds: ids(v.avoidIds, 30),
    photoQueue: queue,
    turn: bounds(v.turn, 0, 1000) ? v.turn : 0,
    mode: ['trip', 'listen'].includes(v.mode) ? v.mode : 'trip',
    strategy: ['gentle', 'scenes'].includes(v.strategy) ? v.strategy : null,
    asked: unique(arr(v.asked).filter((i) => SLOTS.includes(i))),
    next: SLOTS.includes(v.next) ? v.next : null,
    confirmedNeed:
      typeof v.confirmedNeed === 'string' && has(NEEDS, v.confirmedNeed) && v.confirmedNeed === v.trip?.need
        ? v.confirmedNeed
        : null,
    muted: cleanMemory(v.muted),
    guesses: safeList(v.guesses, { ...MEMORIES, ...NEEDS }),
    fact: [
      ...agencyTopics,
      'photo',
      'crowd',
      'unknown',
      'map',
      'walkTime',
      'reviews',
      'scores',
      'sources'
    ].includes(v.fact)
      ? v.fact
      : undefined,
    pendingFact: [
      ...agencyTopics,
      'crowd',
      'map',
      'walkTime',
      'reviews',
      'scores',
      'sources',
      'consult'
    ].includes(v.pendingFact)
      ? v.pendingFact
      : undefined,
    pendingTopic: agencyTopics.includes(v.pendingTopic) ? v.pendingTopic : undefined,
    decline: v.decline === true,
    noMore: v.noMore === true
  }
}
export function effective(explicit, confirmed = [], muted = []) {
  const t = cleanTrip(explicit),
    applied = []
  for (const k of cleanMemory(confirmed)) {
    if (muted.includes(k) || t.avoid.includes(k)) continue
    if (has(GOALS, k) && !explicit.goals?.length && !t.need && !t.tired) {
      t.goals.push(k)
      applied.push(k)
    } else if (has(PARTIES, k) && !t.party && !t.tired) {
      t.party = k
      applied.push(k)
    } else if (has(PACES, k) && !t.pace) {
      t.pace = k
      applied.push(k)
    } else if (
      has(FLAGS, k) &&
      t[k] === undefined &&
      !(k === 'crowd' && (t.need === 'energy' || t.goals.includes('lively'))) &&
      !(k === 'short' && t.need === 'move')
    ) {
      t[k] = true
      applied.push(k)
    }
  }
  return { trip: t, applied }
}
const names = PLACES.flatMap((p) => [p.name, ...p.aliases].map((n) => [n, p])).sort(
  (a, b) => b[0].length - a[0].length
)
export function extractPlaces(text) {
  const found = []
  for (const [name, p] of names) {
    let at = text.indexOf(name)
    if (at < 0 || found.some((r) => r.p.id === p.id || (r.at < at + name.length && at < r.at + r.length)))
      continue
    if (
      ['美术馆', '鼓楼', '北海'].includes(name) &&
      /(随便|想逛|附近的|有没有|找|什么|一[个家]|一家|去家)$/.test(text.slice(0, at))
    )
      continue
    found.push({ at, length: name.length, p, city: p.area })
  }
  return found.sort((a, b) => a.at - b.at)
}
const shortcuts = {
  沙河的校区: '北邮沙河校区',
  北邮沙河这边: '北邮沙河校区',
  沙河的北邮: '北邮沙河校区',
  西土城的校区: '北邮西土城校区',
  北邮西土城: '北邮西土城校区',
  北京邮电大学沙河校区: '北邮沙河校区',
  北邮沙河: '北邮沙河校区',
  沙河校区: '北邮沙河校区',
  北京邮电大学: '北邮西土城校区',
  北邮本部: '北邮西土城校区',
  北邮: '北邮西土城校区',
  北大: '北京大学',
  清华: '清华大学',
  西土城校区: '北邮西土城校区',
  北京师范大学: '北师大',
  北交大: '北京交通大学',
  人大: '人民大学',
  国图: '国家图书馆'
}
const origins = Object.keys({ ...shortcuts, ...ORIGINS }).sort((a, b) => b.length - a.length)
export function findOrigin(s, expected = false) {
  let out
  for (const word of origins) {
    if (word === '西土城' && /(?:北邮|北京邮电大学)/.test(s)) continue
    const at = s.indexOf(word)
    if (word === '沙河' && s.slice(at).startsWith('沙河水库')) continue
    if (at < 0) continue
    const before = s.slice(0, at),
      after = s.slice(at + word.length)
    const cue =
      /(?:从|住在?|刚到|坐标|家在|人在|就在|出发地[是为:]?|现在在?|我在|我这儿是|我[们俩]在|公司在|学校在|学校是|就读于|距离?|靠近)$/.test(
        before
      ) ||
      /^(?:地铁)?(?:站|校区)?(?:这[儿边里]|附近|旁边|出发|周边|启程|一带|下班|出门|下课|为起点|往外|外面)/.test(
        after
      )
    if (
      !cue &&
      !(
        (expected ||
          word.startsWith('北邮') ||
          word === '北京邮电大学' ||
          !names.some(([n]) => n === word)) &&
        !/(想去|打算去|别去|要去|不去|去往|去|推荐)$/.test(before)
      )
    )
      continue
    if (!out || Number(cue) > Number(out.cue) || (cue === out.cue && at < out.at))
      out = { at, word, origin: shortcuts[word] || word, cue }
  }
  return out
}

const goals = [
  ['riverbank', /小河|的河(?!北)|看河|有条河|河滩|河[边岸畔水面堤]|河旁|沿河|河流|河道|河景/g],
  ['lakeside', /湖[边畔面上水光景岸]|湖旁|湖风|湖泊|看湖/g],
  [
    'water',
    /的河(?!北)|水边|临水|亲水|有水|水景|湖[边畔面上水光景岸]|河[边畔岸面道水景]|小河|溪[流水]|河流|水面|看[看点个]?水|沿河|看湖|湖泊|湖岸|湖风|水声|江边|河堤|吹风|听水|水岸|水旁|看河|河滩|河旁|河里|有条河|靠水|看海/g
  ],
  [
    'green',
    /树[荫阴下木林旁叶影]|林[荫间子]|森[林系]|一片绿|绿[植色荫意地树]|花草|大自然|草[地木坪]|山林|花园|赏花|公园|看树|竹林|植被|郊游|踏青|丛林|有树|植物/g
  ],
  [
    'quiet',
    /闹中取静|发[个一]*会儿?呆|发[发个]呆|想放一下空|静一静|清静|清净|安静|静静|静点|安宁|静谧|安安静静|清清静静|静下|清幽|幽静|宁静|静会|清闲|安安生生|放空|发呆|放放空|独处|人少|少人|没什么人|没啥人|不吵|远离喧嚣|不想被打扰|没人打扰|安生/g
  ],
  [
    'sit',
    /坐[在一着会儿下点段坐到个]|坐$|坐着|歇[脚一歇会儿下]|有座|长[椅凳]|能坐|找个座|座位|躺[一会下平]|椅子/g
  ],
  [
    'walk',
    /走一走|走[走两几路动动]|散[步散心]|慢慢走|散个步|漫步|溜达|溜一圈|遛[弯狗]|压马路|逛一逛|逛逛|徒步|走路|走远|暴走|多走|走个|转转|转一转|步行|citywalk/gi
  ],
  [
    'food',
    /吃[点个吃喝饭遍东西的口啥顿好一]|小吃|逛吃|喝茶|美食|咖啡|好吃|餐馆|肚子饿|觅食|晚餐|午饭|下馆子|吃$|有吃/g
  ],
  [
    'lively',
    /热闹|人气|烟火气|烟火味|人声|喧闹|看人|有人[在气]|人多|人来人往|人间烟火|吵闹|嘈杂|熙攘|活力|人群|拥挤|人挤人|人潮|排队|扎堆|很多人|太多人|太吵|见人|遇[见到]人|很多的人/g
  ],
  [
    'local',
    /街上|街边|老城区|小街|胡同|小巷|街巷|市井|街头|老街|生活气|生活感|人间烟火|烟火气|老北京|街坊|本地人|接地气|非景点/g
  ],
  ['talk', /聊天(?!软件)|聊聊天|边走边聊|边逛边聊|聊[一会儿]聊?|好好聊|说说话|谈心|有说有笑|叙旧|畅谈/g],
  ['photo', /拍[照摄点张片人风]|摄影|出片|相机|机位|打卡|镜头|拍一拍/g],
  ['history', /历史|古迹|遗址|古建|老城|文化|人文|传统|文物|博物馆|老建筑|园林|了解北京|名胜|京味/g],
  ['art', /室内展|展[览厅馆]|看个?展|逛[个家]?展|美术|画[作廊展]|艺术|看画|文艺|当代艺术/g],
  ['sunset', /太阳(?:慢慢)?(?:落山|落下|下山)|落山|看晚霞|日落|落日|夕阳|晚霞|黄昏|傍晚的光/g],
  ['nightlife', /夜[景色游晚]|灯[光火会]|亮灯|有灯|灯亮|有路灯|华灯|夜里/g],
  ['indoor', /室内|屋里|有空调|屋内|避雨|躲雨|室里|暖和的地方|不淋雨|馆里/g],
  ['read', /看[本会点]?书|读书|阅读|看[一会儿]*书|自习|图书馆|翻书|学习的地方/g],
  ['outdoor', /室外|户外|露天|晒[一会儿晒个]*太阳|透[透个口]?气|吸点新鲜空气/g],
  ['picnic', /野餐|铺[个张]垫子/g],
  ['run', /跑[步跑一]|慢跑|运动一下|去跑/g]
]
export const isNeg = (s) =>
  /(?:不要|不想|不用|不打算|不喜欢|不打算再|不爱|不能|不宜|不愿|不需要|别|讨厌|害怕|逃离|离开|远离|怕|避开|避|躲开|绕开|不去|没力气|没兴趣|不要再|拒绝|不)(?:再|去|推荐|看|走|有|跟|找|选|给我推荐|给我|带我去|去看|靠近|去那种|去有|到|太|去人|特别|必须|那么|什么|希望|是|喜欢|想|想去|拥|凑|总是|去太|要去|去看|觉得|去什么|一直|和|遇见|见|很多|只|还|这么|那种|很多的|到处|全是|老是|听|出|一个|任何|非得){0,3}$/.test(
    s.replace(/特别/g, '很')
  )
function senses(s) {
  const found = []
  for (const [key, re] of goals)
    for (const m of s.matchAll(re)) {
      const before = s.slice(0, m.index),
        after = s.slice(m.index + m[0].length),
        negative =
          isNeg(before) ||
          /^(?:就)?(?:不了|不动|不去|不行|太累|太远|算了|就算了|也不要|都不要|也不想|没兴趣|腻了|除外|好吵)/.test(
            after
          )
      if (
        key === 'lively' &&
        /排队|人多|人群|人挤人|拥挤|见人|遇[见到]人|太吵/.test(m[0]) &&
        /吗|么|如何|[?？]/.test(after.slice(0, 3))
      )
        continue
      if (key === 'lively' && /^(?:也|都)?(?:无所谓|能接受|没事|也行|没关系|可以接受)/.test(after)) continue
      if (
        key === 'sit' &&
        /^(地铁|公交|高铁|[一两]?站|几站|车|船|出租|飞机|[0-9一二三四五六七八九])/.test(after)
      )
        continue
      if (
        key === 'walk' &&
        /走远|走路|多走/.test(m[0]) &&
        !negative &&
        !/爱|想|能|可以|喜欢/.test(before.slice(-3))
      )
        continue
      if (key === 'lively' && /^(吵闹|嘈杂|排队|人挤人|拥挤|太吵|人潮|太多人)$/.test(m[0]) && !negative)
        continue
      found.push({ key, negative, pos: m.index })
    }
  return found
    .filter(
      (f) =>
        !(
          f.key === 'water' &&
          f.negative &&
          found.some((k) => k.pos === f.pos && k.negative && ['lakeside', 'riverbank'].includes(k.key))
        )
    )
    .sort((a, b) => a.pos - b.pos)
}

const parties = [
  ['kids', /亲子|小朋友|小孩|带娃|孩子|幼儿|小宝|闺女|儿子|女儿|宝宝|遛娃/],
  ['family', /长辈|爸|妈|父母|老两口|家人|家里人|老人|爷爷|奶奶|外[公婆]|老年人|全家|一家人/],
  [
    'pair',
    /伴侣|女友|男友|男女朋友|男朋友|女朋友|对象|爱人|老婆|老公|妻子|丈夫|约会|情侣|两个人|我俩|二人世界|恋人/
  ],
  ['friends', /朋友|闺蜜|同学|同事|哥们|室友|姐妹|兄弟|搭子|小伙伴/],
  ['solo', /我自己|自己[去走来一个]|独自|独处|单独|一个人|独行|一个去(?!处)|不想社交|就我(?!想)|独游|孤身/]
]
const noPress =
  /(?:直接|干脆|还是|就)?(?:你|帮|替)(?:我|我来)?(?:选|做主|决定)(?:吧|一下|个|一|就|[。！？]|$)|不想被问|想自己决定|不想透露|就给个建议|不要问我在哪|你来挑|帮我挑一?个|就给个建议|给一个就好|先替我定|懒得决定|你帮我决定|不想[说讲]我在哪|你替我决定|不知道[，,。]就是累|帮我推荐一个|一个就行|不用我的位置|不想让你知道|不方便[说提供]|不用知道|不想分享|不提供位置|不想报位置|不用再问|不要再问|不想回答|不必再问|别让我想|能不能不要问|说不上来|说不太清楚|不知道该怎么说|不好说|没法选|我不清楚|不想[再多]?动脑|懒得想|不想再?做?决定|你来选|别再让我|先不说位置|先不说起点|不想[再多]?说|别(再)?问|别再追|不[要用必]问|不想[再多]?选|不想[再多]?答|不想[再多]?想(?!太多)|不回答|跳过|我也?不知道|不知道[呢啊呀了。,.，!！]?$|说不好|随便|听你|你[帮来替给]?(?:我)?[选定看]|你来决定|懒得|都行|都可以|无所谓|给个[地方建议答案]|先给[我个]|直接[来给说推荐安]|不想透露|不想告诉|不想输入|不[太想]+解释|不想费脑|你决定|你推荐吧|只想要答案|就推荐|拿主意|别让我选|不愿意说|不想回答/
const aloneTalk =
  /不想听(?:任何)?建议|不想[被再]?推荐[了。！,，!]*$|只想被[人谁]?听|先别(?:跟我|和我|对我)?说去哪|只需要(?:你)?听|先不谈去哪|不谈旅行|不用给我建议|陪陪我|你[能会]陪我|想[要找个有]*人听|先别[给为帮]我推荐|不想聊[出旅][游行]|只需要有人听|别安排(?:旅游|出行|任何|行程|啦|了|$|[，。])|不想听[什么旅游出行任何]*推荐|别[再给我]*推荐(?:了|啦|$|[，。！,!?])|不需要[旅游]*推荐|别给[我些]*建议|不想聊天规划|就想躺下|只想躺着|不想做决定也不想出门|只想(?:跟你|和你|先)?聊|想[跟和]你聊|陪我(?:说|聊)|先聊聊|听我说|听我吐槽|只想倾诉|想吐槽|不想出[去门]|不想去哪|不想动[弹了，。]?$|不推荐|别[提说]出去|不想旅游|不想旅行|不想找地方|先别推荐|只想说[说话]|在家[躺待]|不需要建议|先不[出去走]|不出去|不出门|不想去任何地方|哪[儿里]?都不[去想]|哪都不想去|不想被安排|不找地方|想有人听|只想有人陪我说|不想聊了[。！？]*$/
const outing =
  /想[去看找]个?|想出[门去]|还是出门|推荐|帮我选|去[哪河公水树]|找[个个间处]|出门[走吧去]|出去[走坐转吧]|带我去|透透气|就去|送我去|出去一下|给我[个点]|可以走走|能去哪|出去也行/
const quick =
  /^(?:你好[呀啊]?(?:小遇)?|hi|hello|嗨|在吗|哈喽|hey|早上?好?|上午好|晚上好|小遇)[呀啊~。！？!？?]*$/i
function timing(s, today, next, minuteOfDay) {
  const clean = s
    .replace(/(今|明|昨|后天)晚(?!上|饭)/g, '$1晚上')
    .replace(/(今|明)早(?!上|晨|饭)/g, '$1早上')
    .replace(
      /(上午|早上|早晨|下午|中午|傍晚|晚上|约|大概|最迟|最晚|到|从)(\d{1,2}|十一|十二|[一二两三四五六七八九十])点(?!半|\d)/g,
      '$1$2时'
    )
    .replace(/(\d+|[一二两三四五六七八九十])点钟/g, '$1点')
    .replace(/(?<!十)一点(?!半|钟|\d|分|的[高火飞动列班]|出发|到|前|后|开始|返回|结束|整)/g, '些')
    .replace(
      /(?<!上午|中午|下午|晚上|早上|十|到|从|最迟|最晚)一点(?![钟半0-9分出到回整下开始前后要得的从去需返航飞火高])/g,
      '些'
    )
    .replace(
      /([一二两三四五六七八九十\d])点(?!半|[想左准左右\d钟出前后回末上下分整起开到才从要得的去需返必须结束就坐离准动走回赶前抵航飞高车火]|[，,。]|$)/g,
      '$1些'
    )
  const t = parseTime(clean)
  if (t.end != null && t.departureAt == null) t.departureAt = null
  const requestedStart = t.start
  // A delay before leaving is not time spent at the destination.
  const delay = s.match(
    /(?:(\d{1,3}|十[一二三四五六七八九]?|[一二两三四五六七八九])个?(半)?|半个?)(小时|钟头|分钟)(?:之|以)?后(?:就|再|才|能|准备|打算|可以|从.{1,10}){0,3}(?:出发|动身|出门|启程)/
  )
  const immediate =
    /(?:现在|这会儿|此刻|马上|就现在|立刻|立即|这就|这就要)(?:就|立马|可以|准备|打算|要|想立即|想马上)?(?:从.{1,12}?(?:出发|走|去)|出发|出门|出去|走吧|走[，。！？!?,]|走$|动身|启程|去哪|能去|去|溜达|动起来)|刚(?:刚)?下(?:班|课).{0,10}(?:马上|直接|想出去|就去|想去|出发|走走)/.test(
      s
    ) && !/不是现在|现在不|不想现在|不着急|不打算现在|不用现在|先不出发/.test(s)
  const date = parseDate(s, today)
  if (date) t.date = date
  // A trip can specify both a window and a different one-way limit.
  const amounts = [
    ...s.matchAll(
      /(?:(\d+(?:\.\d)?|十二|十一|[一二两三四五六七八九十])个?(半)?|半个?)(小时|钟头|分钟)|一刻钟/g
    )
  ]
  if (/半天|一上午|一下午/.test(s)) t.duration = 210
  else if (/一整天|一日|全天|一天|整天|一整日/.test(s)) t.duration = 480
  for (const amount of amounts) {
    if (delay?.index === amount.index) continue
    const left = s
      .slice(Math.max(0, amount.index - 12), amount.index)
      .split(/[，,。；;、]/)
      .at(-1)
    const right = s
      .slice(amount.index + amount[0].length, amount.index + amount[0].length + 10)
      .split(/[，,。；;、]/)[0]
    // “走十分钟能到” is a limit on the approach; “在河边走十分钟” is a visit.
    const walk =
      /步行|走路|走过去|走(?:到)?那[里儿]|徒步到/.test(left) ||
      /(?:只能|只想|只走|最多|至多|可以|能|不想|不要|愿意|就能|不超过|还是|大概只)(?:再|步行|走)?走(?:上|个|到|路)?(?:最多|顶多|不超过|也就|大概|不超)?$/.test(
        left
      ) ||
      /走(?:不超过|不超|不能超过|最多)$/.test(left) ||
      (/走$/.test(left) && /^(?:以内|内|之内)/.test(right) && /从|出发|地铁|校区/.test(left)) ||
      (/走(?:个|上)?$/.test(left) &&
        /^(?:以内|内|左右|之内)?(?:的)?(?:能|可|就|以|走)?(?:到|能到|可达)/.test(right)) ||
      /^(?:以内|内|之内)?(?:能|可以|可)?(?:走到|走过去|步行到)/.test(right)
    const oneway =
      walk ||
      /(?:路上|车程|通勤|单程|路程|坐车|地铁|路途|公交|打车).{0,6}$/.test(left) ||
      /^(?:以内|内)?(?:的)?(?:坐|乘|乘坐)?(?:地铁|车程|能到|能到达|到达|可达|走到|能走到|路程)/.test(right)
    const duration =
      amount[0] === '一刻钟'
        ? 15
        : !amount[1]
          ? 30
          : Math.round((num(amount[1]) + (amount[2] ? 0.5 : 0)) * (amount[3] === '分钟' ? 1 : 60))
    if (oneway && !/往返|来回|算上|加上/.test(left)) {
      t.travelLimit = duration
      t.near = true
      if (walk) t.walkOnly = true
    } else t.duration = duration
  }
  if (
    /来回|往返|回到(?:原|家|校)|回学校|得回来|要回来|回宿舍|要到家|含[来路]|算上路|加上路|就得回|要回去|(?:前|点|点半|时|\d{2}:\d{2})(?:必须|要|得|就)?(?:回来|到家|回去|回家|回校)/.test(
      s
    )
  )
    t.round = true
  if (/不算[来路]|不含[交路]|不算往返/.test(s)) t.round = false
  const evening = /夜里|今晚|明晚|晚上出|晚上去|只有晚上|晚上好去处|晚上[想有]|晚饭后|天黑后|^晚上$/.test(s)
  if (t.start == null && (t.end == null || (evening && t.end > 1140))) {
    if (evening) t.start = 1140
    else if (/下班[后了]?|傍晚|黄昏/.test(s)) t.start = 1020
    else if (/下午|午后/.test(s)) t.start = 840
    else if (/上午|早上|清晨|明早/.test(s)) t.start = 540
  }
  // Fixed-date evaluation can supply its own Beijing minute. In the live
  // app an explicit request to leave now always beats "after work" defaults.
  if (Number.isInteger(minuteOfDay) && today && (!date || date === today)) {
    const now = Math.min(1439, Math.ceil(minuteOfDay / 5) * 5)
    const sameDay =
      date === today &&
      (evening ||
        requestedStart != null ||
        t.end != null ||
        /今天(?:从|就|想去|要去|出发|出门|去|安排|玩|游|下午|上午|早上)|今日(?:出行|路线|安排|行程)/.test(s))
    if (immediate || sameDay) {
      t.date = today
      if (immediate && requestedStart == null) t.start = now
      else if (requestedStart == null) t.start = Math.max(t.start || 0, now)
      else if (requestedStart < minuteOfDay) t.elapsed = 'start'
      if (t.end != null && t.end <= minuteOfDay) {
        t.elapsed = 'end'
        if (requestedStart == null) delete t.start
      }
    }
  }
  if (
    delay &&
    requestedStart == null &&
    Number.isInteger(minuteOfDay) &&
    today &&
    (!date || date === today)
  ) {
    const waiting = !delay[1] ? 30 : (num(delay[1]) + (delay[2] ? 0.5 : 0)) * (delay[3] === '分钟' ? 1 : 60)
    const leave = Math.ceil((minuteOfDay + waiting) / 5) * 5
    t.date = new Date(Date.parse(today + 'T00:00:00Z') + leave * 60000).toISOString().slice(0, 10)
    t.start = leave % 1440
  }
  const count = s.match(
    /(\d{1,2}|十二|十一|[一二两三四五六七八九十])个?人(?:同行|一起|出行|出发|一共|总|共|[，,。]|去|玩|均|的预算|$)/
  )
  if (count && num(count[1]) > 1) t.people = num(count[1])
  const yuan =
    s.match(/[¥￥](\d{1,5})/) ||
    s.match(
      /(?:总预算|一共|合计|总共|共|总计|总价|总额|预算一共|总花费|一起花|合起来)(?:预算|花|为|有|是|约|在|只有|不超|不能超过|元|[¥￥:]){0,4}(\d{1,5})(?![分个小\d人站])/
    ) ||
    s.match(
      /(?:人均|预算|花销|不超过|最多花|限额|控制在|只有|就带了|最多|钱)[在有是只大概每人共约:不超到元]+?(\d{1,5})(?:元|块)?(?![分个小])/
    ) ||
    s.match(/(\d{1,5})[元块]/) ||
    s.match(/(?:预算|人均)[在是约]?(\d{1,5})(?![分个小\d])/)
  if (yuan)
    t.budget =
      t.people &&
      /总预算|一共|共[花价\d¥￥]|合计|总共|总计|总价|总额|总花费|一起花|合起来/.test(s) &&
      !/人均|每人|每位/.test(s)
        ? Math.floor(+yuan[1] / t.people)
        : +yuan[1]
  else if (next === 'budget' && /^\d{1,4}$/.test(s)) t.budget = +s
  if (
    /零元|免门票|不花钱|不想花钱|不要花钱|不买门票|不要[买收]门票|免票|免费的?|不要钱|不收门票|零预算|没钱|没预算/.test(
      s
    )
  ) {
    t.free = true
    if (!yuan) t.budget = 0
  }
  if (/预算不限|花钱[也没可]|门票没关系|不限制预算|预算无所谓|收费也/.test(s)) {
    t.budget = null
    t.free = false
  }
  return t
}

export function localIntent(text, state, today, minuteOfDay) {
  const original = normalized(redact(text).replace(/\s+/g, ''))
  const s = original
    .replace(
      /(?:我|双)?(?:腿|脚|腿脚|身体|体力)(?:倒是|倒|其实|一点也|根本|并|真)?不(?:太|觉得|怎么|算)?累/g,
      '身体还好'
    )
    .replace(/(?:心里?|精神|脑子)(?:倒是|倒|其实|一点也|根本|并|真)?不(?:太|觉得|怎么|算)?累/g, '心情还好')
    .replace(
      /(?:不是|并非|没有|不算|谈不上|也没)(?:身体上?|双?腿|腿脚|脚|身上|体力)(?:很|太|有多)?(?:累|疼|疲惫)/g,
      '身体还好'
    )
    .replace(
      /(?:不是|并非|没有|不算|谈不上|也没)(?:心里?|脑子|精神)(?:很|太|有多)?(?:累|疼|疲惫)/g,
      '心情还好'
    )
  const cues = conversationCues(s)
  // When directly answering the recovery question, “我想安静一下”
  // can mean choosing quiet. “让我安静一下” is a request to stop.
  if (cues.silence && state.next === 'need' && /^我?想安静一?[下会儿]+[。！]?$/.test(s)) {
    cues.silence = false
    cues.withdrawn = false
  }
  const protection = state.order.length ? itineraryGuard(s, extractPlaces(s)) : undefined
  const change = protection ? {} : planChange(s, state)
  const origin = findOrigin(
    s,
    state.next === 'origin' ||
      (state.trip.near && !state.trip.origin) ||
      (!!state.focus &&
        ['transit', 'walkTime'].includes(state.fact) &&
        !state.trip.origin &&
        !/^(去|想去|到|改去|看)/.test(s))
  )
  const z = origin ? s.slice(0, origin.at) + '出发点' + s.slice(origin.at + origin.word.length) : s
  const matches = extractPlaces(z),
    excluded = matches
      .filter(
        ({ at, length }) =>
          isNeg(z.slice(0, at)) ||
          /^(?:不想去|不要了|算了|去过了|别去了|太远|去腻了|太吵)/.test(z.slice(at + length))
      )
      .map((m) => m.p.id)
  const positive = matches.map((m) => m.p.id).filter((id) => !excluded.includes(id))
  if (cues.noPlan && positive.length && !cues.wantsRest && !cues.noQuestions && !cues.silence) {
    cues.staying = false
    cues.withdrawn = false
    cues.wantsPlace = true
  }
  const future = s
    .replace(
      /(?:一直|连续|今天|刚刚|刚)?(?:开|上|赶|写|改|跑|站|坐|走|做|学|加)了(?:快|整整|大概|将近)?(?:半|[一二三四五六七八九十两]+|\d+)个?半?(?:小时|钟头|分钟)(?:的)?(?:会|会了|班|课|作业|报告|论文|项目|实验|程序|代码|答辩|路)/g,
      '之前的事'
    )
    .replace(
      /(?:上|开|赶|复习|忙|做)(?:了)?(?:一整天|一天|一下午|半天|一上午|\d+个?小时)(?:的)?(?:课|班|会|作业|论文|报告|代码)/g,
      '之前的事情'
    )
    .replace(
      /(?:上班|加班|备考|赶作业|开会|排队|上课|练习|学习|(?:走|跑|坐)(?=了|已经|足足|将近|快|差不多|整整)|站|忙|累|工作|考试|复习|熬夜|堵车|打工)(?:得|了|已经|整整|快|刚|将近|近|差不多|足足|有|了整整){0,3}(?:一?整天|一天|半天|一上午|一下午|(?:半|\d+|[一二两三四五六七八九十])个?半?(?:小时|分钟|钟头))(?:的(?:课|班|会))?/g,
      '之前的事'
    )
    .replace(
      /(?:昨天|昨天晚上|今天|刚才)?(?:一直|已经)?(?:从)?(?:早上|下午|晚上)?[\d一二两三四五六七八九十]{1,2}点(?:半)?(?:开始)?(?:上班|工作|开会|上课|站着|考试)/g,
      '之前的事'
    )
  const patch = timing(future, today, state.next, minuteOfDay)
  if (cues.workload && cues.classPressure && !cues.outgoing && !change.edit) {
    for (const k of ['start', 'date', 'end', 'duration', 'departureAt', 'travelLimit', 'elapsed'])
      delete patch[k]
  }
  // A bare counteroffer inherits the unit of the last limit. A visit
  // (“我只有半小时”) and an approach (“半小时也行”) are different.
  if (
    state.trip.travelLimit &&
    patch.duration &&
    !patch.travelLimit &&
    /^(?:那|那就|改成|改为|放宽到|换成|最多|走|步行|改到){0,3}(?:半个?|[一二两三四五六七八九十\d]+个?半?)(?:小时|分钟|钟头)(?:也行|也可以|都行|可以吗|以内|之内|呢|吧|好了|怎么样|行吗|试试|[，。？！?~])*$/u.test(
      s
    )
  ) {
    patch.travelLimit = patch.duration
    delete patch.duration
  }
  if (origin) patch.origin = origin.origin
  if (
    /不想被问[我在现哪]{0,5}(在哪|哪里|哪儿|哪|位置|住址|起点)|别问(?:我)?在哪|不要问我在哪|不想[说讲]我在哪|不用管我在哪|别问我在哪|不[想再用要]*[报说填给透露].{0,3}(地址|位置|在哪|起点|出发地)|不用我的位置|不提供位置|不分享位置|不按距离|忽略起点|去掉起点/.test(
      s
    )
  ) {
    patch.origin = null
    patch.near = false
  }
  if (!origin && !positive.length && !state.next && !change.edit) {
    const ordinal = s.match(/(?:第([一二三四五六七八九十]|[1-9][0-9]?)(?:个|处|家|站|条|项)|^([一二12])$)/)
    const order = state.order.length ? state.order : state.recommendations
    const n = ordinal
      ? num(ordinal[1] || ordinal[2]) - 1
      : /另一个|后一个|后者/.test(s)
        ? 1
        : /前一个|前者/.test(s)
          ? 0
          : /末站|最后一站/.test(s)
            ? order.length - 1
            : -1
    if (n >= order.length && order.length && ordinal && !/移动|第[一二三四五六七八九十0-9]+站再加/.test(s))
      change.editError =
        '眼前只列了 ' + order.length + ' 处，没找到你说的第 ' + (n + 1) + ' 处。先保留现在的选择。'
    if (n >= 0 && order[n] && !/不要|不想要|不去|别去|删|换掉/.test(s)) positive.push(order[n])
  }
  const cleaned = z
    // Normalise the scope of the negative before splitting combined exclusions.
    // “不想在湖边” excludes a shore, not every activity mentioned in the clause.
    .replace(
      /(?:不要|不想|别|别再|不要再|不再)(?:给我|跟我|帮我|向我)?(?:推荐|安排|选|挑)(?=河边|湖边|水边|公园|湖畔|树下|景点|室内)/g,
      '不去'
    )
    .replace(
      /(?:不想|不愿|不要|不喜欢|别|不能|不)(?:再|去|在|去到|去看|靠近|待在|坐在|沿着|走在|待|选|走|靠|找|逛|去那种|去到那种|推荐){1,4}(?:黑漆漆|黑乎乎|没灯|黑黑|很黑|偏僻|偏|没人的|拥挤|很吵|人多|好多人|热闹|喧闹|湿滑|没有灯|没有路灯|嘈杂|有很多人)?的?(?=水边|河边|湖边|河岸|湖岸|河畔|湖畔|小河|树下)/g,
      '不去'
    )
    .replace(
      /(?:不想|不要|不|别|不愿)(?:靠近|靠|再|去|看见|看到|有|看)*(?:水|湖|河)(?=[，,。！!？?]|了|和|或|$)/g,
      (value) => '不去' + value.at(-1) + '边'
    )
    .replace(/不怕(?:多|再|继续)?走(?:路|远|几步)?|不介意(?:多|再)?走(?:路|远|几步)?/g, '可以走路')
    .replace(
      /(不想|不要|不去|避开|别去|讨厌|远离)(去|看)?(河边|水边|公园|湖边|树下|湖畔|景点|室内|美术馆|人群)(?:和|或|或者|以及|、)(公园|水边|湖边|河边|景点|人群|美术馆|树下|室内)/g,
      '$1$2$3，$1$2$4'
    )
    .replace(/(?:不|别|不要|不想)去(?:公园)?景点/g, '不去景点')
    .replace(/不想太吵|别太吵|别太闹|不吵闹/g, '安静，避开人群')
  const parkRefused =
    /(?:不想|不要|不爱|不喜欢|别|不|不想再|不要再|避开|讨厌)(?:再|总是?|老是?|是|给我|带我|去|推荐|逛|进|看|考虑|给我推荐|去逛|选|什么|那种){0,5}公园|公园(?:先|就)?(?:不去|就?算了|就?不要了|不想去|不考虑|不看了)/.test(
      cleaned
    )
  if (parkRefused) {
    patch.noParks = true
    patch.park = false
  } else if (/公园也[可行好]|公园(没问题|也无所谓)|去公园|想逛公园|还是公园/.test(cleaned))
    patch.noParks = false
  if (
    !parkRefused &&
    /想去.{0,9}公园|找.{0,10}公园|在.{0,4}公园|去公园|看个公园|选.{0,4}公园|^公园$|(?:安静|有树荫|少人|人少|阴凉|近|清静|散步|免费)的?小?公园/.test(
      cleaned
    ) &&
    !positive.length &&
    !/[不没]一定|不必|不非得|公园(?:也|都)(?:可以|行|成)|不想[去进]?景区/.test(cleaned)
  ) {
    patch.park = true
    patch.noParks = false
  }
  const moves = senses(parkRefused ? cleaned.replaceAll('公园', '园区') : cleaned)
  const add = [],
    remove = []
  for (const { key, negative } of moves) {
    const [a, b] = negative ? [remove, add] : [add, remove]
    if (!a.includes(key)) a.push(key)
    if (b.includes(key)) b.splice(b.indexOf(key), 1)
  }
  if (remove.includes('riverbank') && remove.includes('lakeside')) {
    if (add.includes('water')) add.splice(add.indexOf('water'), 1)
    if (!remove.includes('water')) remove.push('water')
  }
  const plus = (g) => {
    if (!add.includes(g) && !remove.includes(g)) add.push(g)
  }
  const any = (...g) => g.some((k) => add.includes(k))
  const missing = (...g) => g.some((k) => remove.includes(k))
  // A companion being discussed or explicitly ruled out is not a participant.
  const partyClause = s
    .split(/(?:改成|改为|后来决定|现在变成|现在和|其实只有|最后变成|还是跟|最后只有|其实是和|最后是)/)
    .at(-1)
  const party = parties.find(([, re]) => {
    const m = partyClause.match(re)
    if (!m) return false
    // Someone mentioned in a backstory is not necessarily coming along.
    if (
      /被(?:我|我的|一个|几个|有个)?$/.test(partyClause.slice(0, m.index)) ||
      /^(?:刚|又|今天|刚刚|昨天)?(?:说了我|说了|批评|骂|不理我|训|拒绝我)/.test(
        partyClause.slice(m.index + m[0].length)
      )
    )
      return false
    const left = partyClause.slice(0, m.index),
      right = partyClause.slice(m.index + m[0].length)
    return (
      !isNeg(left) &&
      !/(?:不|没|别|不想|不再)(?:会|用|要|再)?(?:带着?|陪着?|约|找|让|和|跟)(?:上|着|我的)?$/.test(left) &&
      !/^(?:这次|今天|明天|已经|要|都|突然)?(?:不去|不来|不在|不想|临时有事|没空|有事|来不了|吵架|生气|骂了|说我|批评)/.test(
        right
      ) &&
      !cues.needsListener
    )
  })
  if (
    /(?:现在|我|还是|改成|就|只)(?:想|要|决定)?(?:自己|单独|独自|一个人)(?:去|走|出|逛|待|看|坐|来|旅行|出发|散步)/.test(
      s
    ) &&
    !/不(?:再|是|太)?想(?:自己|一个人|单独|独自)/.test(s)
  )
    patch.party = 'solo'
  else if (party) patch.party = party[0]
  else if (
    /(?:不带|不跟|不和|不陪|不约|不再带).{0,5}(?:父母|爸妈|朋友|同学|同事|孩子)|(?:同学|朋友|爸妈|家人).{0,3}(?:不去|没空|来不)/.test(
      s
    )
  )
    patch.party = null
  if (/不想一个人|不要独处|不想独处|想有人陪|想见人/.test(s)) {
    if (!party) patch.party = null
    patch.cheer = true
  }
  if (
    /不想去人多|逃离人群|不想见人|不想见到人|不想看[见到]?人|不要人多|远离人群|不想遇到人|不想碰见|避开人群|不[要想]太多人|没人打扰|不想被打扰|不想社交|想[要找]*人少|人少|少点人|没什么人|怕人多|怕挤|怕吵|社恐|人别太多|人别多|人不多|不太挤/.test(
      s
    ) ||
    missing('lively')
  ) {
    patch.crowd = true
    plus('quiet')
  } else if (any('lively') || /不介意人多|热闹也行|人多也[可行没]|人多[没无]|不怕挤/.test(s))
    patch.crowd = false
  if (
    /只想找个地方歇|就想歇|只想歇歇|只想找个能歇|不用走很多路|走不了几步|没法久走|脚不想动|少折腾|走不太动|不方便走太远|不走太多|别走太多|不要走太多|别让我走太多|走不远|不想走太多|别走太久|只想歇|只想找个地方坐|少走一点|不想[再多]?走(?!得?[太很]?远)|不[能愿要]走(?!得?[太很]?远)|走不动|走不了|少走|不走路|不想动|懒得走|脚[痛酸疼]|腿[脚疼酸痛软]|脚累|站累|体力[很不差]|倒头|双腿|只想[坐躺]|就想[坐躺]|没力气|找个座|找个地方坐/.test(
      s
    ) ||
    missing('walk')
  ) {
    patch.short = true
    patch.pace = 'slow'
    plus('sit')
  }
  if (/想哭|哭一会/.test(s) && cues.outgoing) {
    patch.need = 'rest'
    patch.short = true
    plus('sit')
  }
  if (!cues.outgoing && /不想聊|别再聊天|不想和你聊天/.test(s)) {
    const idx = add.indexOf('talk')
    if (idx !== -1) add.splice(idx, 1)
  }
  if (/(?:有些|有点|有一点|有|想要)(?:人流|人声|人在|人陪着走)/.test(s) && !missing('lively')) plus('lively')
  if (/别太挤|不太挤|避开高峰|不想挤|别挤|不要挤/.test(s)) {
    patch.crowd = true
    if (any('lively')) plus('local')
  }
  if (
    any('lively') &&
    /不想(?:跟人|和人|跟别人|和别人)?(?:社交|说话|交流)/.test(s) &&
    !/人少|没什么人|别太挤|不想挤|不挤|不要挤|不太挤|避开人群|太多|不想见人/.test(s)
  ) {
    patch.crowd = false
    if (!/想安静|想清静|喜欢安静|要安静|想静静/.test(s) && add.includes('quiet'))
      add.splice(add.indexOf('quiet'), 1)
  }
  if (cues.mixed) {
    patch.crowd = true
    plus('local')
    if (!missing('lively')) plus('lively')
  }
  if (cues.distant) patch.near = true
  if (
    /楼梯|不想爬|不愿爬|腿脚|台阶|膝盖|无障碍|轮椅|不爬|不登|不想上坡|别爬|怕爬|婴儿车|平路|平坦|不要楼梯/.test(
      s
    )
  )
    patch.steps = true
  if (/能爬|不怕台阶|可以爬/.test(s)) patch.steps = false
  if (
    /多走|想动一动|想走远|可以走路|不怕走|(?<!只|就|不|最多)能走(?!到|\d)|想运动|活动活动/.test(s) &&
    !missing('walk') &&
    !patch.short
  ) {
    patch.short = false
    plus('walk')
  }
  if (/不想太赶|不太赶|慢[一点些慢]|不赶|别赶|轻松点|悠闲|松弛|少安排|别太累|随意走|悠着|舒缓/.test(s))
    patch.pace = 'slow'
  if (/多[去看逛玩排走]|多来几[个站处]|紧凑|充实|特种兵|排满/.test(s) && patch.short !== true)
    patch.pace = 'full'
  if (/适中|正常节奏|正常走/.test(s)) patch.pace = 'balanced'
  if (
    /不要给我景点|不想去.{0,4}(?:景点|景区|网红)|不去.{0,4}(?:景点|景区|网红)|不要.{0,5}(?:景点|景区|网红)|不用.{0,4}(?:景区|景点)|不是景点|非景点|不[要想去]+打卡|日常一点|别去.{0,4}景点|不想看景点|小众|冷门|普通的[地方公园]|不想[凑去].*热门/.test(
      s
    )
  ) {
    patch.localOnly = true
  }
  if (/景点也|热门也|都可以去/.test(s)) patch.localOnly = false
  if (
    /在学校旁边|在学校边上|学校周围|校门口|校区旁|学校旁边|就近|不想走太远|就[在去]?附近|周边|别太远|(?:别|不要|不用)(?:安排|让|带|推荐|给我|让我|带我|我)?(?:跑|去|坐车|离我|走)(?:那么|这么|很|太)?远|近[点一点些的]|不想[去跑走得太那]*远|离.{0,9}近|家[门附]口|不折腾|太远了|不想坐车|附近|最近的|近一点/.test(
      s
    )
  )
    patch.near = true
  if (
    /分钟(?:以?内)?能走到|不想坐车|不坐车|不坐地铁也不坐公交|只能走路|只[能想要]?步行|走路过去|不搭车|走着[去能]|步行[可就能]|(?:步行|走路).{0,5}分钟/.test(
      s
    ) &&
    !/(?:多久|几分钟|要多[长远]|能不能|[吗么？?])/.test(s)
  ) {
    patch.walkOnly = true
    patch.near = true
  }
  if (/公交也行|坐车也行|地铁也行|不必步行|能坐车|可以坐车|允许坐车|不限交通/.test(s)) {
    patch.walkOnly = false
    patch.travelLimit = null
  }
  if (/不考虑距离|不管距离|远点没|不[用限]管距离|不介意远|不怕远|远近都行|不[用要]考虑距离/.test(s)) {
    patch.near = false
    patch.radius = null
    patch.travelLimit = null
    patch.walkOnly = false
  }
  if (/不(?:用|限)考虑换乘|不要求直达|换乘也行|可以(?:多次)?换乘|不介意换乘|换乘没关系|不限交通/.test(s)) {
    patch.directRail = false
    patch.fewChanges = false
  } else if (
    /(?<!尽量)(?:地铁|坐车)?(?:不想|别|不要|不用|不能|不)(?:再|让我|给我)?(?:转车|换乘|换线|倒车)|只(?:坐|想要|要|选)(?:地铁)?直达|地铁(?:能)?直达(?![吗么？?])/.test(
      s
    )
  ) {
    patch.directRail = true
    patch.noRail = false
    patch.walkOnly = false
  } else if (
    /少(?:一点|些|点)?(?:转车|换乘|倒车|换线)|(?:换乘|倒车)(?:次数)?(?:少|最少|能少)|尽量(?:不|别)换乘/.test(
      s
    )
  ) {
    patch.fewChanges = true
    patch.noRail = false
    patch.directRail = false
    patch.walkOnly = false
  }
  if (
    /(?:不要|不想|别|不|不愿|不打算|不喜欢)(?:再|坐|乘坐|搭|挤|乘){0,3}地铁|避开地铁/.test(s) &&
    !/不想(?:坐|搭)地铁(?:换乘|转车)/.test(s)
  )
    patch.noRail = true
  if (/地铁也行|可以(?:坐|搭|乘坐)地铁|坐地铁也可以|不限交通|还是(?:坐|搭)地铁/.test(s)) {
    patch.noRail = false
    patch.walkOnly = false
  }
  const radius =
    s.match(
      /(?:方圆|半径|范围|离我|距离|最多|不(?:能)?超过|不超|别超|不想走超过|不想走|只走)(?:在|为|约|不超过)?(\d+(?:\.\d{1,3})?|[一二三四五六七八九十两半])(?:个)?(公里|千米|km|米|m)(?!钟)/i
    ) ||
    s.match(
      /(\d+(?:\.\d{1,3})?|[一二三四五六七八九十两半])(?:个)?(公里|千米|km|米|m)(?:内|以内|之内|左右|范围|就能到|能走到|能到)/i
    )
  if (radius) {
    const value = (radius[1] === '半' ? 0.5 : num(radius[1])) * (/^(?:米|m)$/i.test(radius[2]) ? 0.001 : 1)
    if (value >= 0.001 && value <= 100) {
      patch.radius = Number(value.toFixed(3))
      patch.near = true
    }
  }
  if (
    /不(?:要|想|愿)(?:去|买|付)?(?:花钱的|门票|买票|收费)|别(?:推荐|去).{0,3}(?:收|买|要)(?:费|门票)|不要收费|免票的|不花钱/.test(
      s
    )
  )
    patch.free = true
  if (
    /只[想要安去排来给说玩]*[一1]?[处站]|只[给选去要玩]+[一1]个(?:地方|推荐|就好|就行)|一个就[够好行]|只去这里|不用备选|就[去选]第[一二12]|就去这|就选这|决定去这|^就这[里个儿]|^想去$/.test(
      s
    ) &&
    !/只想一个人/.test(s)
  )
    patch.one = true
  if (/多[去看逛玩排]|多[一两几]站|还想去|再加|再来[两几][站个处]/.test(s)) patch.one = false
  if (/怕晒|不晒|太晒|有遮阴|阴凉|躲太阳|不想晒太阳|想避开太阳|别晒|树荫/.test(s) && !any('indoor'))
    plus('green')
  if (/下雨|雨天|避雨|躲雨|淋雨|怕冷|有雨|雨好大/.test(s) && !/没下雨|不下雨|雨停|不怕雨/.test(s))
    patch.rain = true
  if (/天晴|没下雨|不下雨|雨停|不怕雨|去户外|还是想在外面|室外也行/.test(s)) patch.rain = false
  if (missing('indoor') || (any('outdoor') && !patch.rain)) patch.outside = true
  if (any('indoor') || missing('outdoor')) patch.outside = false
  if (missing('outdoor')) plus('indoor')
  for (const [id, name] of Object.entries(AREAS)) {
    const place = name.slice(0, 2)
    if (
      new RegExp(
        '(?:在|去|就|限|想|只看|考虑|局限|想在|要在|留在)' +
          place +
          '(?:(?:区|范围|就|玩|[，,。]|$)|(?=看|找|逛|散步|走走|吃|喝|吹风|坐坐|休息|的街|放空|玩|溜达|发呆|待会))|^' +
          place +
          '区?$|' +
          name
      ).test(z) &&
      !z.includes(place + '公园') &&
      !z.includes(place + '站') &&
      !z.includes(place + '黄庄')
    )
      patch.area = id
  }
  if (/不限区|哪个区都|区都行|全北京|跨区|北京都可以/.test(s)) patch.area = null

  const worn =
    (cues.overloaded ||
      cues.classPressure ||
      /心力交瘁|精力耗尽|想喘口气|不堪重负|好倦啊|烦透|感觉很沉|身心俱累|好辛苦|好崩溃|累垮|我心里累|腿累|身体累|上班上麻了|感觉整个人都被掏空|被掏空|耗尽|精疲力尽|精疲力竭|身心疲惫|累得|脑子好乱|好疲惫|感觉好倦|电量不够|累坏了|累得很|太困|累到|没电了|我累|有点烦|好烦啊|心累|好累|太累|累[死惨坏疯瘫麻了透得趴]|很累|特别累|累$|[有点身]累|身心俱疲|筋疲力尽|好疲|疲[惫乏劳倦]|没电|好烦|好压抑|内耗|累成|累啊|累呀|工作压力|心[情里]?[很不点]*烦|压力[太有很点大]|丧|不开心|没劲|没精神|好倦|有点倦|没精力|撑不住|很烦|脑袋空空|烦死|累爆|郁闷|想休息|想歇|放松|想散心|想缓缓|提不起劲/.test(
        s
      )) &&
    !/不累|不想太累|别太累|不要太累|不想累|不怕累/.test(s)
  if (/没人打扰|没有人打扰|不想被人打扰|没人来烦|一个人独处/.test(s)) {
    patch.crowd = true
    plus('quiet')
  }
  if (worn) {
    patch.tired = true
    if (
      /今天|今日/.test(s) &&
      !/(出[门去]|现在就|今[天日](?:晚上|下午|去|想去|想玩)|出发|玩.?小时|安排|行程|路线|明天|后天|周[末一二三四五六日])/.test(
        s
      )
    )
      delete patch.date
  }
  if (/不累|好多了|恢复了|精神[很好]|现在有劲/.test(s)) {
    patch.tired = false
    patch.short = false
  }
  const overloaded =
    /社交.{0,5}(?:累|耗|多)|脑子嗡|脑子转不动|脑子停不下|不想理人|不想再[回看]消息|脑子塞满|心里累|精神上累|心力交瘁|脑海里|脑子很乱|压力|脑子|脑袋|脑海|事情太多|别再想|不再想|脑内|工作.*甩|清空|放下工作|心累|换换脑|忘掉|远离消息|信息太多|不想看手机|不想说话|不用说话|不用跟人|断联|清空自己/.test(
      s
    )
  if (overloaded && !/不是心累|不是脑/.test(s)) {
    patch.need = 'unwind'
  }
  if (any('quiet', 'read') || (patch.party === 'solo' && state.next === 'need')) patch.need = 'unwind'
  if (any('walk', 'run') && !any('quiet') && !overloaded) patch.need = 'move'
  if ((any('art', 'history', 'photo', 'food', 'local') || /新鲜|换换口味|开开眼/.test(s)) && !patch.need)
    patch.need = 'curious'
  if (
    (patch.party && patch.party !== 'solo') ||
    any('talk') ||
    /想有人陪|想[要找]*人陪|想好好陪|陪伴|交流感情|想和.*一起/.test(s)
  )
    patch.need = 'company'
  if (
    any('lively') ||
    (/太无聊|空[落荡]|好无聊|无聊了|孤单|寂寞|孤独|冷清|热热闹闹|想开心|想感受活力/.test(s) && !patch.crowd)
  )
    patch.need = 'energy'
  if (any('sit') && (patch.short || !any('lively', 'talk'))) patch.need = 'rest'
  if (
    /站了[一整]天|站了.{0,4}小时|站了一整天|身体上|累的是身体|(?:两条|双)?(?:腿脚|腿|脚)(?:特别|真的|已经|好|很|太|有点|又|超){0,3}累|累在腿|站了一天|坐着歇|没体力|坐着就好/.test(
      s
    )
  ) {
    patch.need = 'rest'
    patch.short = true
    plus('sit')
  }
  if (/身体还好|(?:精神|心里|心|脑子|社交)(?:上|特别|太|很|好)?累/.test(s) && !patch.short) {
    patch.short = false
    if ((patch.need === 'unwind' || state.trip.need === 'rest') && !any('sit')) {
      patch.need = 'unwind'
      if (state.trip.goals.includes('sit')) remove.push('sit')
    }
  }
  if (/不想动脑|不知道去哪|没想好|没主意|说不清/.test(s)) patch.uncertain = true
  if (state.next === 'need' && /^([1一A前]|前者|第一个)[吧啊好啦。]?$/i.test(s)) {
    patch.need = 'rest'
    patch.short = true
    plus('sit')
  }
  if (state.next === 'need' && /^([2二B后]|后者|第二个)[吧啊好啦。]?$/i.test(s)) {
    patch.need = 'unwind'
    plus('walk')
  }
  if (state.next === 'scene' && /^(前者|第一个|一|1)$/.test(s)) plus('water')
  if (state.next === 'scene' && /^(后者|第二个|二|2)$/.test(s)) plus('green')
  if (
    /没人(?:认识|打扰|过来)|没有人(?:打扰|的地方)|别有人打扰|不想被(?:人|谁)?打扰|不想碰[到见]熟人|不要遇到熟人|一个人.{0,6}哭一会|地方哭一会/.test(
      s
    ) &&
    !any('lively')
  ) {
    plus('quiet')
    patch.crowd = true
  }
  if (any('lively') && !patch.crowd && !any('quiet') && !remove.includes('quiet')) remove.push('quiet')
  if (any('quiet') && !any('lively') && !remove.includes('lively')) remove.push('lively')
  if (any('indoor') && !any('outdoor') && !remove.includes('outdoor')) remove.push('outdoor')
  if (!patch.rain && any('outdoor') && !any('indoor') && !remove.includes('indoor')) remove.push('indoor')
  const skip =
    cues.noQuestions ||
    (noPress.test(s) &&
      (!/不知道去哪|没想好去哪/.test(s) || state.turn > 0 || /随便|你定|别问|直接/.test(s))) ||
    (/^(?:嗯+|好吧|算了|好|可以|行|不知道|没想好|不确定|说不清|都好)[呀啊吧呢。~]*$/.test(s) && !!state.next)
  const pause =
    cues.withdrawn ||
    cues.needsListener ||
    (!cues.explicitlyGoing &&
      (aloneTalk.test(s) ||
        (!!state.focus &&
          /想到.{0,14}(?:难受|烦|压抑|焦虑)|好难过|特别难受|我想哭|我想跟你说|都没有人理解我/.test(s))) &&
      !/不想出去太远|不想出门太远|不想去哪儿玩|还是想出去|不[想去要]*出[去门](?:旅游|旅行|远门).{0,10}(?:附近|散步|走走|河边|公园)|不去旅[游行].{0,8}(?:附近|散步|走走|河边|公园)/.test(
        s
      ))
  const resume =
    !pause &&
    ((state.mode === 'listen' && cues.outgoing && !cues.needsListener) ||
      outing.test(s) ||
      positive.length > 0 ||
      (add.some((g) => g !== 'talk') &&
        state.mode === 'listen' &&
        /想|去|找|有没有.{1,20}(?:地方|去处|公园|河边|好去的)/.test(s)))
  // A short acknowledgement after a decision does not call for the same
  // recommendation again. An explicit “换一个” or extra constraint still wins.
  const settled =
    !!(state.focus || state.order.length) &&
    state.mode !== 'listen' &&
    !state.next &&
    /^(?:嗯+|行|好(?:吧|的|呀|啊)?|可以|就这样|知道了|收到|明白了|没问题|随便|听你的?|你定|都行|都可以|无所谓|我也?不知道|就按这个|先这样就好|可以的|行吧|好嘞)[呀吧啊哈啦哦嗯了呢。!！~～…]*$/.test(
      s
    )
  const explicit =
    /记住|记下|记着|记得我|以后都|以后请|忘掉|忘了|别记|删除我的偏好|不要记|不要再提|不要记住|永久偏好|一直喜欢/.test(
      s
    )
  const forget = /忘掉|忘了|别记|不要记|不要再提|删除我的偏好|不再记/.test(s)
  const items = cleanMemory([
    ...(forget ? [...add, ...remove] : add),
    patch.party,
    patch.pace,
    ...Object.keys(FLAGS).filter((k) => patch[k])
  ])
  const privacy = isSensitive(redact(text))
  const memory = {
    items: privacy ? [] : items,
    explicit,
    action: forget ? 'forget' : explicit ? 'confirm' : 'suggest'
  }
  const switchPlace =
    /换一处|没兴趣|换掉它|换[一另两]?[个家处地种批条]|再来[一两]?个|还有别的|另外[一家个处]|其他的|没兴趣|这[个里]不|去过了|不喜欢这|换换(?!脑|心|气|环境|空气|状态|口味)|换一下(?!脑|心|气|环境|空气|状态|口味)|换推荐|换一换|不满意|不太喜欢|有别的|别的地方|还有吗|别的呢|再推荐|换掉|太远了|不想去这/.test(
      s
    )
  let plan =
    (!state.order.length &&
      !/不想(要|做)?计划|不用路线|不需要路线|不要路线|就一个地方/.test(s) &&
      ((patch.start != null && patch.end != null) ||
        (patch.duration >= 450 && /逛|玩|游|出行|去/.test(s)))) ||
    (/^想去$|^就这[里个儿]吧|(?<!别|不|不用|不要|先别|不想)安排|(?:给我|帮忙|帮我|想|^|[，,。])排(?:个|一|两|三|半|条|好)|计划|规划|安排行程|一日[游行]|一日的|一天[游行]|路线|行程|怎么[玩安排逛]|怎么玩|下一站|串[一起联]|出发吧|就[去选]第[一二12]|就[去选]这|选[这定]|就它|决定去|来一条|定了|做个[攻略路]|日程|去那[儿里]吧|加到[路线行程]|帮我排/.test(
      s
    ) &&
      !/不[想要用]+[做排安定行规]+|先别安|不用路线|别排行程|不需要[你有]*安排/.test(s))
  if (cues.noPlan) plan = false
  const topic = consultationTopic(s)
  const decline =
    /(?:别|不要|不用|不必|不想|无需|先不|拒绝|取消|不准|禁止|不同意|别再)[^，。！？,!?]{0,15}(?:文旅|旅游局|官方|机构|转发|发送|转给|转接|外发|发出去)|(?:文旅|旅游局|机构)[^，。！？,!?]{0,6}(?:别问|先不问|不用|不问|算了)/.test(
      s
    ) ||
    (!!state.fact &&
      /^(?:我|这次|那|还是|先){0,3}(?:不想|不必|不用|不要|不|取消|别)(?:再|先|继续)?(?:问|转|发|咨询|转发|转接|发送|这次询问)(?:了|吧|啦|哈|[。！!？?])*$/.test(
        s
      ))
  const consult =
    !decline &&
    /文旅|旅游局|机构|问官方|找官方|官方(?:怎么说|如何回答|回复了什么)|问下当地|帮我问|问一问.*[馆园]|问问当地/.test(
      s
    ) &&
    !/文旅(?:局|部门)?(?:的)?(?:来源|网站|资料|原文|官网|链接)|不想转发|别问/.test(s)

  let ask
  if (/为什[么麽]|为什么是|怎么选的|啥原因|理由|适合我吗|怎么知道|有何好处|为啥/.test(s)) ask = 'why'
  if (/和.+比|哪[个里处]更|对比|区别|比一下|相比|比较一下|两个怎么选/.test(s)) ask = 'compare'
  if (
    /几点[开关]|开门|闭[园馆]|开[馆放]|关门|开不|预约|订票|能进|周[一二三四五六日末]开|要证件|入馆|入园/.test(
      s
    )
  )
    ask = 'hours'
  if (
    /怎么[去到坐]|哪[条个]线|交通[如怎方路]|怎么过去|地铁[在哪口]|最近[的有]地铁|怎么[换乘]|坐什么|坐几路|从哪[里儿]?进|附近地铁|怎么到达|有多远|离.{0,8}多远|怎样坐车|哪站下|哪个门|(?:过去|到那[里儿]?|路上|步行|走|坐车|地铁|公交|单程).{0,6}(?:多久|几分钟|多长时间|多远|得有多长)|能走过去|能步行到/.test(
      s
    )
  )
    ask = 'transit'
  if (
    /客流|(?<!点|有|些|一)人流|人多吗|人多不多|人(?:真的|会不会|会|很|挺|真有|到底|有那么|真|那么|比较){0,3}(?:少|多|挤)(?:[吗么呢？?]|不多)|挤吗|现在挤|现在人|吵吗|安静吗|人会多|拥挤吗|会不会很挤|人少吗|有没有人|排队吗|有多挤|真的安静/.test(
      s
    )
  )
    ask = 'crowd'
  if (
    /怎么[走放]|进去[干做]嘛|能干[啥嘛]|待多久|有啥[好可]|怎么玩[儿啊]?呢|怎么玩[?？]|什么好玩|有什么[好特]|介绍一下|说说这里|可以做什么/.test(
      s
    )
  )
    ask = 'how'
  const returnTrip =
    /怎么(?:走|坐车|坐地铁)?回(?:来|去|家|学校|校|宿舍|到|程|[？?]|$)|(?:回程|返程)(?:路线|线路|怎么|如何|交通|坐什么|呢|[？?]|$)/.test(
      s
    )
  const routeQuestion =
    returnTrip ||
    (!!(origin || state.trip.origin) &&
      !!(positive.length || state.focus) &&
      /(?:到|去).{0,14}(?:要多久|多长时间|几分钟|多少分钟)/.test(s)) ||
    (!!(state.focus || positive.length) &&
      /(?:坐|乘)?地铁.{0,20}几站|直达.{1,16}(?:吗|么|[?？])|几站[?？吗么]$|怎么搭车|怎么乘车|需要转车|换[几多少]+次/.test(
        s
      )) ||
    /从.+怎么走|怎么走过去|怎么走到|几路车|公交直达吗|地铁(?:能|可以)?直达(?:吗|么|[?？])|怎么换乘|怎么倒车|怎么转车|地铁(?:路线|方案|线路|咋走|咋坐|坐几站)|换(?:几次|几趟|几站|多少次)|坐几站|需要换乘|能直达吗|有没有直达|换乘.*怎么|坐地铁去.+怎么走|(?:坐|乘)?地铁.{0,4}怎么走|能(?:不能)?不换乘|不换乘[吗么呢]|用不用(?:换乘|倒车)|要不要换乘|倒几次车/.test(
      s
    )
  if (
    routeQuestion ||
    ((state.focus || positive.length) &&
      !plan &&
      (patch.directRail || patch.fewChanges) &&
      !switchPlace &&
      !/推荐|找个|换个|筛选|换一|选个/.test(s))
  )
    ask = 'transit'
  if (
    /要买票|用买票|买票吗|门票|多少钱|花费|贵吗|免费[吗么]|收费|价格|要钱|预算多少|费用/.test(s) &&
    !patch.budget &&
    !patch.free &&
    !/免门票的|不要门票|想去免费|免费的地方/.test(s)
  )
    ask = 'cost'
  if (/评价|口碑|游客怎么|网友怎么|游客都怎么|别人怎么说|游客觉得|游客说什么|点评/.test(s)) ask = 'reviews'
  if (
    /评分|几分(?!钟)|多少分(?!钟)|打分|几颗星|几星|星级|评了多少|多少条点评|平台得分|平台分数|分数如何|打几分/.test(
      s
    ) &&
    !/给你打|我的评价|我给.*分|我要打分/.test(s)
  )
    ask = 'scores'
  if (/出处|依据|来源|证据|哪来的|谁说的|有人说/.test(s) && ask !== 'scores') ask = 'sources'
  if (/历史|故事|来历|有何典故|什么来头/.test(s) && /什么|哪些|讲|说|有[多没哪]|介绍|来历/.test(s))
    ask = 'story'
  if (
    /天气(怎么样|怎|好[不吗]|如何|好么|[?？]|预报|$)|会下雨|会不会下雨|气温[有多几]|多少度|会刮风|查[查看下]?.{0,5}天气/.test(
      s
    )
  )
    ask = 'weather'
  if (/无障碍|轮椅|婴儿车|台阶多|有台阶|有坡道|能推车/.test(s) && /[吗么呢？?]|可以|怎么/.test(s))
    ask = 'access'
  if (/大雨|下雨|雨天/.test(s) && /的话|呢|怎么办|备选|替代|换|如果|假如|要是/.test(s)) ask = 'rain'
  if (
    /打车要|卫生间|厕所|停车|有长椅吗|有椅子吗|入口在哪|几号口|可以带狗|宠物|能带狗|可以带猫|充电|有寄存|饮水机|有座位吗|有座吗|有地方坐吗/.test(
      s
    )
  )
    ask = 'unknown'
  if (
    /发个?定位|能发定位|地图|在哪(?:[儿里]|[？?呢啊呀]|$)|在哪个区|具体地址|怎么导航|发个地址|定位在哪/.test(
      s
    ) &&
    !/离我|附近推荐|地图周边/.test(s)
  )
    ask = 'map'
  if (
    /有[没有]*座[椅位]|哪里坐|能坐下吗|有地方坐|有凳子|可不可以坐|有长椅|休息的地方吗/.test(s) &&
    /[?？吗没]|能不能/.test(s)
  )
    ask = 'rest'
  if (
    state.focus &&
    !ask &&
    state.fact === 'transit' &&
    !plan &&
    !switchPlace &&
    !positive.length &&
    !add.length &&
    !remove.length &&
    (patch.noRail != null || patch.fewChanges != null || patch.directRail != null)
  )
    ask = 'transit'
  if (routeQuestion && !/一日|行程|安排|规划|排条|重新排/.test(s)) plan = false
  if (
    ask === 'transit' &&
    !state.focus &&
    !positive.length &&
    /推荐|找[一个处家条]+|想去[个一]|换[个处]|选[一个条]+/.test(s)
  )
    ask = undefined
  if (
    state.focus &&
    !positive.length &&
    !plan &&
    !ask &&
    /^(?:(?:我|先|能否|下次|想|希望|尽量|最好|还是|就|要|有|有没有|能不能|怎么|再|可不可以|请|可以|想要|找){0,5})(?:少换乘|少倒车|不换乘|直达|坐地铁|改坐地铁|地铁|乘地铁|走过去|怎么走|地铁线路)(?:的|版本|办法|方案|呢|吧|吗|怎样|么|看看|走|可以吗|[?？。！!])*$/u.test(
      s
    )
  )
    ask = 'transit'
  if (
    state.focus &&
    !positive.length &&
    !plan &&
    !ask &&
    origin &&
    ['transit', 'walkTime'].includes(state.fact) &&
    !add.length &&
    !remove.length &&
    !change.edit &&
    !switchPlace &&
    !patch.duration &&
    !patch.travelLimit &&
    !patch.near &&
    !/找|想去|附近|推荐|玩|不想|安排|看看/.test(s)
  )
    ask = state.fact
  if (
    topic === 'access' &&
    /无障碍|轮椅|电梯|坡道|推车|台阶/.test(s) &&
    /入口|怎么|通行|在哪|能不能|是否|有没有|[吗么呢？?]/.test(s)
  )
    ask = 'access'
  if (topic === 'rest' && /卫生间|厕所|洗手间|饮水|歇脚点/.test(s)) ask = 'rest'
  if (topic === 'event' && /管控|临时活动|有.{0,4}活动|封路|交通管制|施工|限行/.test(s)) ask = 'event'
  if (
    ['pets', 'parking', 'storage', 'charging'].includes(topic) &&
    (state.focus || positive.length || /[?？吗么哪]|如何|能否|可不可以|能不能|有没有/.test(s))
  )
    ask = topic
  if (
    !ask &&
    !origin &&
    !excluded.length &&
    !plan &&
    !change.edit &&
    !consult &&
    !decline &&
    !pause &&
    !switchPlace
  ) {
    const prior = previousSubject(s, state)
    if (prior === null) ask = 'clarifySubject'
    else if (prior) {
      positive.push(prior)
      ask = state.fact
    } else if (positive.length === 1) ask = repeatQuestion(s, state, matches)
  }
  if (
    !ask &&
    !plan &&
    state.order.length &&
    positive.length &&
    !change.edit &&
    !switchPlace &&
    !excluded.length &&
    !/重新|放弃|单独|只去|不要这|改去|替换|换成|重来|不去/.test(s)
  )
    ask = 'map'
  if (
    state.order.length &&
    positive.length &&
    /(?:先|只|就)?(?:看一?看|瞧一?瞧|了解一下|想了解|看看|看下|查一下|瞅瞅|查查).{0,14}(?:公园|水边|景点|怎么样|如何)|暂时不加|先别加|先不加|不改行程|别加进|不要加进|别动原|不要动原|只看地图/.test(
      s
    ) &&
    !consult &&
    !/重新排|重新规划/.test(s)
  ) {
    if (!ask || ask === 'keepPlan') ask = 'map'
    plan = false
    change.edit = undefined
  }
  if (cues.noPlan && cues.wantsPlace && ask === 'transit' && !/地铁|怎么去|交通|如何到/.test(s))
    ask = undefined
  if (consult) ask = 'consult'
  const factFollowup =
    state.mode === 'listen' &&
    !pause &&
    !!(state.focus || positive.length) &&
    !!ask &&
    !['intro', 'thanks', 'hello'].includes(ask) &&
    (positive.length ||
      /那里|那儿|这个地方|这儿|刚才|这里|那边|这边|怎么去|票价|收费|门票|人[会很多少]|地铁|路线|文旅|几点开/.test(
        s
      ))
  if (
    /(?:改用|就用|换成|改成|就换|换到|选|还是用)(?:这条|那个|刚才的)?室内(?:的)?(?:备选|路线|行程|方案)|(?:采用|换成|改用|就用)(?:这条|那个|刚才的)?雨天(?:备选|路线|行程|方案)/.test(
      s
    )
  )
    ask = 'applyRain'
  if (protection && !consult && !decline && !pause) {
    // Specific questions are still welcome, but they cannot mutate the plan.
    if (!ask || ask === 'map' || ask === 'how') ask = protection
    plan = false
    change.editError = undefined
  }
  if (
    /^(?:谢谢|多谢|好的谢谢|辛苦了|谢谢你|不错|挺好|再见|就这样|好嘞|好哒|收到|明白了|好的)[呀啊哦哈啦呢!~。.]*$/.test(
      s
    )
  )
    ask = 'thanks'
  if (
    /^(?:你可以做什[么吗]|你可以干啥|你能帮我什么|你能干什么|你[是叫]谁|你叫什么|介绍你自己|你[能会]做什么|你可以干嘛|这是干嘛的|你是什么|怎么玩这个|你是谁|你是[什谁]|你[能会]干[嘛啥])/.test(
      s
    )
  )
    ask = 'intro'
  if (quick.test(s)) ask = 'hello'
  const outside =
    /(?:去|玩|在|逛|推荐|想看|游|^)(?:上海|成都|西安|三亚|杭州|南京|天津|重庆|深圳|广州|武汉|大连|青岛|长沙|大理|云南|日本|海边|巴黎|国外|香港|海南|苏州|厦门|哈尔滨|新疆|重庆|济南)(?:市|玩|旅|[吧好呀啊？，。]|$)|故宫|八达岭|天安门(?![东西])|长城|环球影城|欢乐谷|古北水镇|雁栖湖|香山公园|慕田峪|雍和宫(?!地铁|站|附近|出来|出发|周边|一带)/.test(
      z
    ) && !positive.length
  if (outside && (!origin || /故宫|长城|天安门|环球影城|古北水镇/.test(z))) ask = 'scope'
  if (
    /帮我约(?:个|一下|一位|一支)?(?:旅行团|导游|车|讲解|门票)|帮我报名|订(?:酒店|票|机票)|买张|代购|支付|帮我[预订买]+/.test(
      s
    )
  )
    ask = 'booking'
  const reject =
    /^别再给我推荐[了。！!]*$|^不要再推荐[了。！!]*$|不要推荐[了吧]|别推荐了|不[用想]再推荐(?:了|。|$|！)|不想继续|不聊了|到这[里儿]吧|停一下|到此为止/.test(
      s
    )
  // Asking about one place must not silently add a zero-budget filter.
  const priceQuestion =
    !!(state.focus || positive.length) &&
    /需要买票|买不买票|票价|要不要门票|要门票[不吗么]|用不用买票|要买门票吗|是否免费|是不是免费|免费[的吗么不？?]|免费$|要钱吗|收不收费|免票[吗么不？?]|不用买票[了吗么？?]/.test(
      s
    ) &&
    !/(?:给我|只[要看想]|换个|找个|想去|推荐|筛选|挑个).{0,8}(?:免费|免票)|免费(?:的)?(?:地方|景点|公园|展馆)/.test(
      s
    )
  if (priceQuestion && !['consult', 'parking', 'storage', 'charging', 'pets'].includes(ask)) ask = 'cost'
  if (ask === 'map' && patch.origin === null && !positive.length) ask = undefined
  if (
    ask === 'crowd' &&
    /有没有人(?:少|气|不多|流量小|少点|不挤|比较少|没那么多)|避开人流|不要人流/.test(s) &&
    !positive.length
  )
    ask = undefined
  if (ask === 'cost' && !priceQuestion && patch.free && !/多少钱|多少元|贵吗/.test(s)) ask = undefined
  if (
    ask === 'transit' &&
    !/地铁|换乘/.test(s) &&
    /(?:步行|步走|走路|走到|走过去|走着|走要|走多久|走几分钟|走多远)/.test(s)
  )
    ask = 'walkTime'
  const gallery = !consult && !change.edit && !positive.length ? galleryAction(s, state) : undefined
  const nextPhoto = gallery === 'next'
  if (
    !consult &&
    (!decline || gallery === 'stop') &&
    (gallery || !['scope', 'booking', 'sources'].includes(ask)) &&
    (gallery ||
      asksForView(s, matches) ||
      (/(?:想看|看看|看[一张眼下]|换[一张]|给我看|来[一张]|发[一张]|给[一张]|发给我|有没有|有.{0,10}的|能看|只看|只想看|瞧瞧|看点|看幅).{0,18}(?:照片|图片|实景|实拍|相片|风景图)|^(?:照片|图片|实景|实拍)[呢么吗。？?]*$/.test(
        s
      ) &&
        !/(?:不想|别|不要|不需要|不用|没必要)(?:再|只|继续|现在)?(?:看|给我|发).{0,8}(?:照片|图片|实景|相片)|拍[个张几些一两]*照片|拍好看|拍照打卡|适合拍/.test(
          s
        )))
  ) {
    ask = 'photo'
    plan = false
    change.edit = undefined
  }
  const generic =
    /没有头绪|随便玩玩|都可以|不知道|不确定|没想好|没主意|想出去|去哪|推荐|想玩|周末|下班|走走|出去玩|出门|放松|透透气/.test(
      s
    )
  return {
    cues,
    patch,
    add,
    remove,
    excluded,
    positive,
    edit: change.edit,
    editError: change.editError,
    skip,
    pause,
    resume: resume || !!factFollowup,
    settled,
    privacy,
    memory,
    plan,
    ask,
    returnTrip,
    nextPhoto,
    gallery,
    topic,
    consult,
    decline,
    reject,
    switchPlace: ask === 'photo' ? false : switchPlace,
    generic,
    worn
  }
}
