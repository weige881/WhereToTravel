import { GOALS, NEEDS, PARTIES, PACES, LABELS, FLAGS } from './understand.mjs'
import { AREAS } from './catalog.mjs'
import { pretty, clock } from './planner.mjs'

export const VERSIONS = {
  form: '行程条件优先',
  motive: '固定先问动机',
  picture: '先给画面',
  warm: '先听感受',
  nearby: '优先缩短路程',
  gentle: '听懂再问',
  scenes: '情境二选一'
}
export const DEFAULT_POLICY = 'scenes'
// Only two policies enter personalized selection. Research variants are not user-settable.
export function chooseStrategy(stats = {}) {
  const total = ['gentle', 'scenes'].reduce((n, k) => n + (stats[k]?.n || 0), 0)
  if (total < 2) return DEFAULT_POLICY
  const score = (k) => {
    const { n = 0, sum = 0 } = stats[k] || {}
    return (sum + 3 * (k === DEFAULT_POLICY ? 82 : 78)) / (n + 3) + 6 / Math.sqrt(n + 1)
  }
  if (total % 6 === 5 && stats.gentle?.n !== stats.scenes?.n)
    return (stats.gentle?.n || 0) < (stats.scenes?.n || 0) ? 'gentle' : 'scenes'
  return score('gentle') >= score('scenes') ? 'gentle' : 'scenes'
}
export function knowledge(t) {
  const scene = t.goals.filter((g) => !['sit', 'walk', 'talk', 'outdoor', 'quiet'].includes(g))
  return {
    need: t.need,
    scene: scene.length > 0,
    origin: t.origin,
    company: t.party,
    pace: t.pace || t.short || t.steps,
    time: t.duration || (t.start != null && t.end != null),
    budget: t.budget != null,
    compass: scene.length > 0 || t.need
  }
}
export function chooseSlot(ctx, version) {
  const { state: s, trip: t, intent: i } = ctx
  const k = knowledge(t)
  const can = (slot) => !s.asked.includes(slot) && !k[slot]
  const next = (list) => list.find(can) || null
  const has = (g) => t.goals.includes(g)
  const tired = t.tired || t.need === 'rest'
  if (
    i.skip ||
    s.noMore ||
    i.reject ||
    i.pause ||
    s.mode === 'listen' ||
    i.positive.length ||
    i.switchPlace ||
    i.excluded.length ||
    s.recommendations.length ||
    s.order.length ||
    s.focus ||
    i.consult ||
    (i.ask && i.ask !== 'hello')
  )
    return null
  if (
    i.plan &&
    (t.origin ||
      t.need ||
      t.party ||
      t.goals.length ||
      s.turn > 1 ||
      t.duration ||
      t.start != null ||
      t.end != null ||
      t.area)
  )
    return null
  if (version === 'form') return next(['time', 'budget', 'company', 'scene'])
  if (version === 'motive') return next(['need', 'company', 'scene'])
  if (version === 'picture') return next(['scene', 'need', 'origin'])
  if (s.asked.length >= 2) return null
  if (version === 'warm') return next(['need', 'scene'])
  if (version === 'nearby') return next(['origin', 'need'])
  // A clear first message can be enough. Ask when the answer can change the short list.
  const nearMatters =
    t.near || t.directRail || t.fewChanges || t.short || t.travelLimit || t.radius || t.duration <= 70
  if ((t.near || t.directRail || t.fewChanges || t.radius || t.travelLimit) && can('origin')) return 'origin'
  if (i.cues?.upset && t.short && can('origin') && !t.area) return 'origin'
  if (tired && k.scene && k.need && (!nearMatters || !!t.origin || !!t.area)) return null
  if (tired && !k.need && can('need')) return 'need'
  if (tired && s.asked.length && can('origin') && nearMatters && !t.area) return 'origin'
  if (tired && s.asked.includes('origin') && t.origin && t.need) return null
  if (tired && s.asked.length && (k.scene || t.need === 'energy')) return null
  if (tired && s.asked.length && !k.scene && can('scene')) return 'scene'
  if (tired && s.asked.length) return null
  if (t.duration <= 70 && !t.area && can('origin')) return 'origin'
  if (
    (t.party === 'kids' || t.party === 'family') &&
    !k.scene &&
    !t.steps &&
    !t.short &&
    !t.pace &&
    can('pace')
  )
    return 'pace'
  if (t.party === 'friends' && !k.scene && !has('talk') && can('compass')) return 'compass'
  if (nearMatters && !t.area && can('origin')) return 'origin'
  if (
    k.scene &&
    (t.goals.some((g) =>
      [
        'food',
        'read',
        'lively',
        'photo',
        'history',
        'art',
        'green',
        'water',
        'sunset',
        'nightlife',
        'picnic',
        'run'
      ].includes(g)
    ) ||
      k.need ||
      s.asked.length > 0 ||
      k.origin)
  )
    return null
  if ((t.origin && (t.need || has('walk') || has('quiet') || t.party)) || (t.area && (t.need || t.party)))
    return null
  if (has('quiet') && has('sit') && !t.tired) return null
  if (t.rain && (t.need || t.party || s.asked.length)) return null
  if (t.need === 'energy' || (t.need === 'company' && has('talk'))) return null
  if (
    s.asked.length &&
    k.need &&
    (k.scene || has('sit') || (has('walk') && !t.tired) || (has('quiet') && has('talk')))
  )
    return null
  if (s.asked.includes('pace') && t.party && !k.scene && !t.origin) return next(['origin'])
  if (k.need && !k.scene) return next(['scene'])
  if (s.asked.length && !t.need && !t.goals.length) return null
  if (!s.asked.length) return next(version === 'scenes' ? ['scene', 'compass'] : ['compass', 'scene'])
  return null
}
export function question(slot, { state: s, trip: t, intent: i }) {
  const alone = t.party === 'solo',
    family = t.party === 'family',
    kids = t.party === 'kids'
  const pack = (ack, line, choices) => ({ ack, line, choices })
  if (slot === 'need') {
    if (t.tired)
      return pack(
        '辛苦了。今天不用赶着做什么。',
        i.cues?.workload
          ? '想找个地方坐会儿，还是走走透气？在这儿聊聊也好。'
          : '更想找个地方坐一会儿，还是出去走走，换换脑子？',
        ['只想坐会儿', '想走走，放空一下', '想找点人气', '只想聊聊']
      )
    return pack('去哪儿可以慢慢想。', '今天想一个人松口气，还是和谁一起待一会儿？', [
      '一个人静静',
      '和朋友一起',
      '陪陪家人',
      '想去点热闹的地方'
    ])
  }
  if (slot === 'scene') {
    // Keep the spoken alternatives and the selectable replies aligned after a refusal.
    const blocked = (...keys) => keys.some((g) => t.avoid.includes(g))
    const quietScene = t.need === 'unwind' || t.need === 'rest' || t.short || alone
    const conflicts = t.rain
      ? blocked('read', 'art', 'indoor')
      : quietScene
        ? blocked('water', 'riverbank', 'green', 'outdoor', 'read', 'indoor') || t.outside
        : blocked('water', 'riverbank', 'green', 'food', 'art', 'read', 'indoor', 'outdoor', 'lively') ||
          t.outside ||
          t.crowd
    if (conflicts) {
      const candidates = [
        [
          !t.rain && !t.outside && !blocked('indoor', 'read') && t.need === 'rest',
          '坐下来翻几页书',
          '去室内看书'
        ],
        [
          !t.rain && !blocked('outdoor', 'green') && !t.goals.includes('indoor'),
          '找片树荫歇歇',
          '树下坐一会儿'
        ],
        [
          !t.rain && !blocked('water', 'riverbank', 'outdoor') && !t.goals.includes('indoor'),
          '到河边吹吹风',
          '河边吹风'
        ],
        [!t.outside && !blocked('indoor', 'art'), '进馆看个展', '去室内看展'],
        [
          !t.outside && !blocked('indoor', 'read') && (t.need !== 'rest' || t.rain),
          '找个地方看书',
          '去室内看书'
        ],
        [
          !t.crowd &&
            !t.rain &&
            !blocked('food', 'lively', 'outdoor', 'local') &&
            !t.goals.includes('indoor'),
          '沿着小街找点吃的',
          '去街上吃点东西'
        ]
      ].filter(([ok]) => ok)
      if (candidates.length >= 2) {
        const [a, b] = candidates
        return pack(
          t.tired ? '先把节奏放慢一点。' : '顺着你的感觉来就好。',
          '更想' + a[1] + '，还是' + b[1] + '？',
          [a[2], b[2], '你来定']
        )
      }
      return pack('按你刚才说的来。', '要我先挑一处，还是先不作打算？', ['你来定', '只想聊聊'])
    }
    if (t.rain)
      return pack('那就留在室内，别让天气添麻烦。', '翻几页书，还是随便看个展？', [
        '找本书看',
        '去看展',
        '都行'
      ])
    if (t.need === 'company' && family)
      return pack('陪家人出来，不用把时间排满。', '他们会更喜欢在树下坐坐，还是在馆里听点老北京的故事？', [
        '在树下歇歇',
        '去博物馆',
        '都可以'
      ])
    if (t.need === 'energy')
      return pack('想借一点街上的热闹。', '是想找点好吃的，还是随便看看街上的人？', [
        '逛吃',
        '看看人来人往',
        '都行'
      ])
    if (t.need === 'rest' || t.short)
      return pack('好，找个坐下就能看风景的地方。', '你喜欢面前有一片水，还是头顶有一片树荫？', [
        '水边坐一会儿',
        '想在树下',
        '都可以'
      ])
    if (t.need === 'unwind' || alone)
      return pack('那就留点安静的时间给自己。', '现在更想听听水声，还是躲进有树荫的小路？', [
        '去水边',
        '往树荫里走',
        '去室内看书',
        '你来选吧'
      ])
    return pack(
      s.turn === 1 ? '想象一下出门后的第一眼。' : '走到哪儿舒服，就在哪儿停。',
      '一段有风的河岸，和一条有小吃的老街，哪个更让你想出门？',
      ['河边吹吹风', '老街逛吃', '安静看个展', '你来定']
    )
  }

  if (slot === 'origin') {
    const ack = t.short
      ? '那就把走路和折腾都省一点。'
      : t.near
        ? '路上少花点时间，才能好好歇一歇。'
        : t.duration <= 70
          ? '时间不多，选个顺路的地方就够了。'
          : t.goals.includes('water')
            ? '好，找段不用走太远的水岸。'
            : '我想把路上花的时间也考虑进去。'
    return pack(ack, '从哪一带出发方便？说个地铁站就行，也可以先跳过。', [
      '北邮西土城校区',
      '五道口',
      '国贸',
      '先不说位置'
    ])
  }
  if (slot === 'pace') {
    if (family)
      return pack('和爸妈慢慢逛，路上能随时歇脚会更自在。', '这次是尽量少走一点，还是想一起多转转？', [
        '少走路，能坐下',
        '慢慢走走',
        '多看几处',
        '你定吧'
      ])
    if (kids)
      return pack('给小朋友留点自己玩的时间。', '更想找片草地跑一跑，还是进馆看看新鲜事？', [
        '草地跑跑',
        '去博物馆',
        '都可以'
      ])
    return pack('按你舒服的节奏来。', '想慢慢走，还是多看几处？', ['轻松慢走', '多看几处'])
  }
  if (slot === 'time')
    return pack('我来帮你留点空当。', '这次打算在外面待多久？', ['只有半小时', '半天', '一天'])
  if (slot === 'company')
    return pack('好，我会照顾到同行的人。', '今天是自己出门，还是和别人一起？', [
      '就我自己',
      '和朋友',
      '和爸妈',
      '带孩子'
    ])
  if (slot === 'budget')
    return pack('花费不必算得太细。', '这趟有大致的预算吗？', ['尽量免费', '人均 50 元', '预算不限'])
  return pack(
    i.ask === 'hello'
      ? '你好，我是小遇。今天不用先想好去哪儿。'
      : t.uncertain
        ? '没想好也没关系，先想想回来时希望是什么心情。'
        : '地点交给我来找。',
    '这一趟，你更想安静下来，还是沾一点街上的热闹？',
    ['想安静放空', '想找点烟火气', '想陪陪家人', '想看点新鲜的']
  )
}
export function checklist(t, next, guesses = [], applied = [], confirmedNeed = null) {
  let out = []
  const put = (slot, key, value, raw, kind = '明确') => {
    if (value == null || value === '') return
    const from = raw || key
    out.push({
      slot,
      key,
      value,
      raw: from,
      kind: applied.includes(from)
        ? '偏好'
        : guesses.includes(from) || (key === 'need' && confirmedNeed !== t.need)
          ? '推测'
          : kind
    })
  }
  put('need', 'need', NEEDS[t.need], t.need)
  if (t.tired) put('need', 'tired', '有点累')
  for (const g of t.goals)
    if (!(g === 'water' && t.goals.some((v) => ['riverbank', 'lakeside'].includes(v))))
      put('scene', 'goals', GOALS[g], g)
  for (const g of t.avoid)
    if (!(
      (g === 'lively' && t.goals.includes('quiet')) ||
      (g === 'indoor' && t.outside) ||
      (g === 'outdoor' && t.goals.includes('indoor')) ||
      (g === 'quiet' && t.goals.includes('lively'))
    ))
      put('scene', 'avoid', '不选' + GOALS[g], g)
  put('company', 'party', PARTIES[t.party], t.party)
  put('pace', 'pace', PACES[t.pace], t.pace)
  put('origin', 'origin', t.origin)
  put('origin', 'area', AREAS[t.area], t.area)
  for (const k of Object.keys(FLAGS))
    if (
      t[k] &&
      !(
        (k === 'outside' && t.goals.includes('outdoor')) ||
        (k === 'crowd' && t.goals.includes('quiet')) ||
        (k === 'short' && t.goals.includes('sit'))
      )
    )
      put(k === 'near' ? 'origin' : 'pace', k, FLAGS[k])
  if (t.radius)
    put('origin', 'radius', t.radius < 1 ? Math.round(t.radius * 1000) + ' 米内' : t.radius + ' 公里内')
  if (t.travelLimit)
    put('time', 'travelLimit', (t.walkOnly ? '步行' : '单程') + ' ' + t.travelLimit + ' 分钟内')
  if (t.people) put('company', 'people', t.people + ' 人同行')
  if (t.duration) put('time', 'duration', pretty(t.duration))
  if (t.date) put('time', 'date', Number(t.date.slice(5, 7)) + ' 月 ' + Number(t.date.slice(8)) + ' 日')
  if (t.start != null) put('time', 'start', clock(t.start) + ' 出发')
  if (t.departureAt) put('time', 'departureAt', clock(t.departureAt) + ' 车次或航班')
  if (t.end != null) put('time', 'end', clock(t.end) + ' 结束')
  if (t.budget != null) put('budget', 'budget', t.budget ? '人均 ' + t.budget + ' 元' : '不花钱')
  return { items: out, missing: next ? LABELS[next] : null }
}
