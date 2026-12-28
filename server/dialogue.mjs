import { replyIndex } from './tone.mjs'
import { SPOTS, PLACES, ORIGINS, AREAS, distance, distanceText } from './catalog.mjs'
import {
  GOALS,
  PARTIES,
  NEEDS,
  PACES,
  FLAGS,
  cleanState,
  cleanTrip,
  localIntent,
  effective,
  unique,
  has,
  redact,
  cleanMemory
} from './understand.mjs'
import {
  planDay,
  editDay,
  recommend,
  ranked,
  buildDay,
  explain,
  transit,
  conflict,
  pretty,
  clock
} from './planner.mjs'
import { chooseStrategy, chooseSlot, question, checklist } from './policy.mjs'
export { chooseStrategy }
const EMPTY = { items: [], explicit: false, action: 'suggest' }
const nothing = (s) => !s.need && !s.origin && !s.party && !s.area && !s.goals.length
const checkId = (id) => (SPOTS.has(id) ? id : null)
const pick = (val, array) => (array.includes(val) ? val : null)
function clear(t, key, raw, state) {
  if (['goals', 'avoid'].includes(key)) {
    t[key] = t[key].filter((k) => k !== raw)
    const implicit = { quiet: 'crowd', sit: 'short', outdoor: 'outside' }
    if (implicit[raw]) delete t[implicit[raw]]
    const contrary = { quiet: 'lively', lively: 'quiet', indoor: 'outdoor', outdoor: 'indoor' }
    if (key === 'goals') t.avoid = t.avoid.filter((k) => k !== contrary[raw])
    if (
      state.guesses.includes(t.need) ||
      ['quiet', 'lively', 'sit', 'walk', 'art', 'history', 'talk', 'read', 'food'].includes(raw)
    )
      delete t.need
  } else if (has(t, key)) delete t[key]
  state.muted = cleanMemory([...state.muted, raw, key])
  state.guesses = state.guesses.filter((k) => k !== raw)
}
function applyChanges(previous, i, tool, text) {
  const state = cleanState(previous)
  const t = state.trip
  let add = [...i.add],
    remove = [...i.remove]
  let patch = { ...i.patch }
  const guesses = new Set(state.guesses)
  if (tool && !i.ask && !i.pause && !i.skip && !i.plan && !i.privacy) {
    const ambivalent =
      (i.worn || /不知道|没想好|出门|透透气|没意思|累|想出去玩/.test(text)) &&
      !add.some((k) => k !== 'outdoor') &&
      !patch.need &&
      !state.next
    if (!ambivalent) {
      if (
        !patch.need &&
        tool.need &&
        (!t.need || /还是|其实|改|换|更想/.test(text)) &&
        !i.positive.length &&
        (!['rest', 'unwind'].includes(tool.need) || state.next === 'need')
      ) {
        patch.need = tool.need
        guesses.add(tool.need)
      }
      for (const g of tool.goals)
        if (
          !remove.includes(g) &&
          !t.avoid.includes(g) &&
          !add.includes(g) &&
          !t.goals.includes(g) &&
          !['indoor', 'outdoor'].includes(g) &&
          !i.positive.length &&
          !i.switchPlace
        ) {
          if (
            (g === 'lively' && patch.crowd) ||
            (g === 'walk' && patch.short) ||
            (g === 'water' && /不.*水/.test(text)) ||
            (g === 'talk' && !t.party && !patch.party)
          )
            continue
          if (
            !add.length ||
            (!['sit', 'quiet', 'talk', 'walk', 'riverbank', 'lakeside'].includes(g) &&
              /想|希望|喜欢|需要|想要|来点|最好/.test(text))
          ) {
            add.push(g)
            guesses.add(g)
          }
        }
      if (!remove.length && /避|讨厌|不想去|害怕/.test(text))
        for (const g of tool.avoid)
          if (!add.includes(g) && !t.goals.includes(g) && !remove.includes(g)) {
            remove.push(g)
            guesses.add(g)
          }
      if (
        !patch.party &&
        tool.party &&
        !t.party &&
        /俩|和|带|一起|陪|对象|爱人|约会|朋友|自己|一家/.test(text)
      ) {
        patch.party = tool.party
        guesses.add(tool.party)
      }
    }
  }
  if (i.memory.action === 'forget') {
    for (const k of i.memory.items)
      clear(t, has(GOALS, k) ? 'goals' : has(PARTIES, k) ? 'party' : has(PACES, k) ? 'pace' : k, k, state)
    return state
  }
  if (i.ask && i.ask !== 'rain' && i.ask !== 'hello') {
    if (['transit', 'walkTime'].includes(i.ask) && patch.origin) t.origin = patch.origin
    if (i.ask === 'weather' && patch.date) t.date = patch.date
    return state
  }
  if (i.edit && state.order.length) {
    delete patch.duration
    delete patch.start
    delete patch.end
  }
  if (remove.includes('water')) t.goals = t.goals.filter((g) => !['riverbank', 'lakeside'].includes(g))
  if (add.includes('riverbank')) t.goals = t.goals.filter((g) => g !== 'lakeside')
  if (add.includes('lakeside')) t.goals = t.goals.filter((g) => g !== 'riverbank')
  if (i.ask === 'rain') {
    patch.rain = true
    patch.outside = false
    remove.push('outdoor')
    add.push('indoor')
  }
  if (add.includes('indoor') || patch.rain) {
    patch.outside = false
    t.avoid = t.avoid.filter((g) => g !== 'indoor')
  }
  if (add.includes('outdoor') && !patch.rain) {
    patch.rain = false
    t.avoid = t.avoid.filter((g) => g !== 'outdoor')
  }
  if (add.includes('lively') && patch.crowd === false && !add.includes('quiet')) {
    remove.push('quiet')
    if (!patch.short) delete t.short
  }
  if (add.includes('walk') && !patch.short && !add.includes('sit') && /改|换|想|不坐|还是|其实/.test(text)) {
    patch.short = false
    t.goals = t.goals.filter((g) => g !== 'sit')
    if (!patch.need) patch.need = 'move'
  }
  if (patch.short && !add.includes('walk')) t.goals = t.goals.filter((k) => k !== 'walk')
  if (patch.need && t.need !== patch.need) guesses.delete(t.need)
  if (/不想坐|不坐|不要坐/.test(text)) {
    patch.short = false
    patch.need = patch.need === 'rest' ? 'move' : patch.need || 'move'
  }
  if (remove.includes('quiet') && t.need === 'unwind' && !patch.need) delete t.need
  if (remove.includes('lively') && t.need === 'energy' && !patch.need) delete t.need
  if (patch.origin && patch.origin !== t.origin && !patch.area) delete t.area
  if (patch.budget > 0 && !patch.free) delete t.free
  if (patch.duration > 0 && patch.duration !== t.duration && t.one && !/一[处站个]/.test(text)) delete t.one
  for (const g of [...i.add, ...i.remove]) guesses.delete(g)
  t.goals = unique([...add, ...t.goals.filter((g) => !remove.includes(g))])
  t.avoid = unique([...remove, ...t.avoid.filter((g) => !add.includes(g))]).filter(
    (g) => !t.goals.includes(g)
  )
  state.trip = cleanTrip({ ...t, ...patch })
  state.guesses = [...guesses].filter((g) =>
    [state.trip.need, state.trip.party, ...state.trip.goals, ...state.trip.avoid].includes(g)
  )
  return state
}
function fact(p, q, t, others) {
  const from = t.origin && ORIGINS[t.origin]
  const distanceLine = from
    ? '从' + t.origin + '到这里直线' + distanceText(distance(from, p.coord)) + '。'
    : ''
  const transitLine = from
    ? '粗估单程留 ' + transit(from, p.coord, t).minutes + ' 分钟，实际以导航为准。'
    : '告诉我你从哪一带来，就能估个大致路程。'
  const why = explain(p, t)
  const quote = p.sources.filter((s) => s.provider !== 'official')
  const reason = why.length ? '选' + p.name + '，主要考虑了' + why.join('、') + '。' : ''
  if (q === 'walkTime')
    return from
      ? distanceLine +
          (distance(from, p.coord) > 2 ? '走过去会有点远。' : '') +
          '按直线距离粗估，步行先留 ' +
          transit(from, p.coord, { ...t, walkOnly: true }).minutes +
          ' 分钟。实际入口、绕路和过街会影响时间，请按导航核对。'
      : '我还不知道从哪里出发，没法估步行时间。愿意的话，告诉我附近的地铁站就够了。'
  if (p.id === 'shahe' && ['transit', 'map'].includes(q))
    return distanceLine + p.how + (q === 'transit' ? transitLine : '图钉仅标出水库南岸的大致位置。')
  if (q === 'map')
    return p.name + '在' + AREAS[p.area] + '，可以从「' + p.station + '」站一带找过去。我把位置标在地图上了。'
  if (q === 'rest') return '这里可以把休息安排在入口附近，但我无法确认有没有空座、饮水点是否可用。' + p.risk
  if (q === 'transit')
    return distanceLine + '可以先查地铁「' + p.station + '」站，再按导航到' + p.name + '。' + transitLine
  if (q === 'hours')
    return (
      (p.tags.includes('mon') ? '周一先不排这里。' : '') +
      '我能给的是建议游玩时段 ' +
      clock(p.start) +
      '–' +
      clock(p.end) +
      '，没有核实当天开放和预约。' +
      p.risk +
      '可点下方看原始公告。'
    )
  if (q === 'crowd') return '我看不到现场人数。' + p.risk + (quote.length > 1 ? quote.at(-1).note : '')
  if (q === 'cost' && p.sources.some((r) => r.relation === '票价说法不同'))
    return (
      p.name +
      '的收费说法有分歧。园林部门列为收费公园，有人提到票价 ' +
      p.cost +
      ' 元，也有游记说免费。我会按收费预留，实际请看园方公告。'
    )
  if (q === 'cost')
    return (
      (p.cost ? '给' + p.name + '留出约 ' + p.cost + ' 元门票余量比较稳妥。' : '这段体验按不买门票来安排。') +
      '这是规划用的预留，餐饮、交通和另收费的项目要分开算。出发前可以再看当日公告。'
    )
  if (q === 'sources')
    return p.sources[0].note + (quote[0]?.note || '') + (quote[1]?.note || '') + '下面能逐条核对原文。'
  if (q === 'access')
    return (
      (p.tags.includes('stairs') ? '这里要上台阶，建议换一处。' : '我不能确认沿途全程无障碍。') +
      '入口、坡道和电梯的当天使用情况，出发前需要向管理方核对。'
    )
  if (q === 'weather')
    return '天气要看当天预报。可以查一下' + AREAS[p.area] + '的天气，也可以先给这趟留个室内备选。'
  if (q === 'unknown') return '手边的公开资料没有说清这一点，我不能替现场保证。可以先看看管理方的公告。'
  if (q === 'story')
    return (
      p.sources[0].note +
      (p.sources.filter((s) => s.provider === 'official')[1]?.note || '') +
      '更详细的背景，可以从下面的出处继续看。'
    )
  if (q === 'compare' && others.length)
    return (
      '更偏向' +
      p.name +
      '。' +
      p.tip +
      '\n要是更喜欢「' +
      others[0].title +
      '」，再换到' +
      others[0].name +
      '。' +
      others[0].risk
    )
  if (q === 'how') return p.how + '这段按 ' + p.stay + ' 分钟考虑。' + p.risk
  return reason + p.tip + '有一点值得留意，' + p.risk
}

function talkLine(s, text, cues) {
  if (cues.stop) return '好，先停在这儿。'
  if (cues.sleep) return '困了就先歇会儿。今天的安排可以等睡醒再说。'
  if (cues.silence) return '好，安静待一会儿。'
  if (cues.intro && (cues.workload || cues.upset || cues.overloaded))
    return cues.intro + (cues.workload ? '今天先放下一小会儿也行。' : '你可以慢慢说，我在听。')
  if (cues.care) return '好，我在。不用急着想去哪，也不用特意找话说。'
  if (/不想说|不想聊|不用安慰|安静|别问|不想再想|不想被问|不想解释/.test(text))
    return '好，那就安静待一会儿。想说话的时候，我还在。'
  if (/你会陪|陪陪我|有人听|先听我|你能先听|想被人听/.test(text))
    return '嗯，我在这儿。没想好从哪里说也没关系。'
  if (/压力|扛不住|来不及|做不完|拿不准/.test(text))
    return '有些事压在一起，连喘口气都不容易。在这里可以先不解决它们。'
  if (/社交|不想理人|回消息|应付人/.test(text)) return '今天已经说了很多话了吧。这里不用考虑怎么接话。'
  if (/期末|作业|考试|复习|论文|赶课/.test(text))
    return '赶着交作业、准备考试，光是惦记着这些就挺累的。这里没有要交的答案，你可以慢慢说。'
  if (/同事|加班|工作|忙了|开会/.test(text))
    return '忙完了，心里那根弦可能还没松下来。有什么堵在心里的，可以从最想说的那一点开始。'
  if (/朋友|没人陪|孤独|孤单|寂寞|一个人/.test(text))
    return '有些话一个人放在心里挺沉的。我在听，你想从哪儿说都行。'
  if (s.turn > 1 && /嗯|谢谢|好的|好吧/.test(text)) return '嗯，我在。不急着接下一句。'
  if (s.turn > 1 && s.mode === 'listen')
    return [
      '我在听。说一件小事也好，不必先把思绪理清。',
      '没关系，可以慢慢说。我在这儿。',
      '先把想说的放在这里，暂时不做决定也可以。'
    ][s.turn % 3]
  return '好，今天可以哪儿都不去。我陪你待一会儿，想说什么就说什么。'
}
function align(q, slot, t) {
  if (!q || q.length > 55 || q.split('？').length !== 2) return false
  if (slot === 'origin')
    return /哪|站|片|出发/.test(q) && /跳过|不说|不讲|略过|随意|不用|也行|都行|不方便|不填/.test(q)
  if (slot === 'need')
    return t.tired
      ? /坐|身体|歇/.test(q) && /走|换换|心|脑/.test(q)
      : /安静|一个人|放松|休息/.test(q) && /一起|陪|家/.test(q)
  if (slot === 'scene' && (t.avoid.length || t.outside || t.crowd)) return false
  if (slot === 'scene') return t.rain ? /书/.test(q) && /展/.test(q) : /水|河/.test(q) && /树|街|巷/.test(q)
  if (slot === 'compass') return /静|松弛/.test(q) && /热闹|烟火/.test(q)
  if (slot === 'pace') return /走|坐|动/.test(q) && /多|一会|慢/.test(q)
  return false
}
function setup({ state: incoming, profile = {}, text = '', action = {}, today }, tool) {
  let before = cleanState(incoming)
  const type = typeof action.type === 'string' ? action.type : 'text'
  const statement = type === 'text' ? redact(text) : ''
  const ix = before.next && before.next !== 'listen' ? replyIndex(statement) : -1
  const reference =
    ix < 0
      ? null
      : question(before.next, {
          state: before,
          trip: effective(before.trip, profile.confirmed, before.muted).trip,
          intent: {}
        }).choices[ix]
  const raw = reference || statement
  const i = localIntent(raw, before, today)
  if (reference) i.resolvedChoice = true
  else if (ix >= 0 && before.next !== 'origin') {
    i.editError = '刚才的选项里没有这一项。可以直接说你的想法，也可以先跳过。'
  }
  const selected = checkId(action.id)
  if (type === 'skip') {
    i.skip = true
  }
  if (type === 'listen') i.pause = true
  if (type === 'resume') {
    i.resume = true
    i.skip = true
  }
  if (type === 'again' || type === 'other') {
    i.switchPlace = true
    i.skip = true
  }
  if (type === 'choose' && selected) {
    i.positive = [selected]
    i.skip = true
  }
  if (type === 'plan') {
    i.plan = true
    i.skip = true
    if (selected) i.positive = [selected]
    if (!action.only) {
      i.patch.one = false
      if (before.trip.duration == null && before.trip.start == null && before.trip.end == null)
        i.patch.duration = 210
    }
  }
  if (type === 'restore' && before.order.length) {
    i.plan = true
    i.positive = before.order
  }
  if (type === 'ask' && selected) {
    i.positive = [selected]
    i.ask =
      pick(action.question, [
        'transit',
        'crowd',
        'hours',
        'cost',
        'why',
        'story',
        'how',
        'sources',
        'access',
        'weather',
        'compare'
      ]) || 'why'
  }
  if (type === 'consult' && selected) {
    i.positive = [selected]
    i.consult = true
    i.ask = 'consult'
    i.topic = pick(action.topic, ['event', 'hours', 'access', 'story', 'rest', 'cost', 'transit']) || 'hours'
  }
  if (type === 'edit') i.edit = action.edit
  if (i.ask === 'thanks' && before.mode === 'listen') i.pause = true
  if (tool && !i.ask && !before.order.length && !i.plan && !i.positive.length) {
    // A tool may suggest listening, but must not cancel an explicit request for a place.
    const wantsPlace =
      i.add.some((g) => !['quiet', 'talk'].includes(g)) ||
      i.skip ||
      i.patch.origin ||
      i.patch.area ||
      i.patch.near ||
      i.switchPlace
    if (
      tool.act === 'listen' &&
      !i.resume &&
      !wantsPlace &&
      /想说|说说|听我|聊|诉|陪我|很难受|先不谈|别劝|心里堵|难过|想哭|心烦|压力大/.test(raw)
    )
      i.pause = true
    if (
      tool.act === 'choose' &&
      !i.pause &&
      !i.worn &&
      /你定|替我|不用问|别问|别再问|推荐点|选个|哪里[吧好]|一个就够/.test(raw)
    )
      i.skip = true
    if (tool.act === 'replace' && before.focus && /换|另|太|别的|再推/.test(raw)) i.switchPlace = true
  }
  // A new outing should not inherit today's fatigue or an old plan.
  const separate =
    type === 'text' &&
    before.turn > 0 &&
    !i.edit &&
    ((/换个计划|重新[安规]划?|另一次|重新来|换个话题|换个时间[去吧]|下次|这回想/.test(raw) && !i.ask) ||
      (i.plan &&
        !!i.patch.party &&
        i.patch.party !== before.trip.party &&
        (!!i.patch.date || i.patch.duration >= 180)) ||
      (i.patch.date &&
        before.trip.date &&
        i.patch.date !== before.trip.date &&
        !!i.patch.party &&
        i.patch.party !== before.trip.party))
  const base = separate
    ? cleanState({
        trip: { origin: i.patch.origin || before.trip.origin },
        strategy: before.strategy,
        turn: before.turn
      })
    : before
  // Listening is not a request to store preferences, replace companions or change a date.
  const listening =
    i.pause || (type === 'text' && base.mode === 'listen' && !i.resume && !i.plan && !i.positive.length)
  const s = listening ? cleanState(base) : applyChanges(base, i, tool, raw)
  if (listening) i.memory = EMPTY
  s.turn++
  if (type === 'clear' && typeof action.key === 'string') {
    clear(s.trip, action.key, action.raw, s)
    i.skip = true
  }
  if (type === 'set' && action.patch && typeof action.patch === 'object') {
    const data = action.patch
    s.trip = cleanTrip(data)
    s.muted = cleanMemory([...s.muted, ...(profile.confirmed || [])])
    if (Array.isArray(data.goals)) s.trip.avoid = s.trip.avoid.filter((g) => !s.trip.goals.includes(g))
    s.guesses = []
    s.confirmedNeed = s.trip.need || null
    i.skip = true
  }
  if (s.confirmedNeed !== s.trip.need) s.confirmedNeed = null
  if (type === 'resetPlaces' || /看看之前的选择|恢复之前的/.test(raw)) {
    s.avoidIds = []
    i.skip = true
  }
  if (i.pause) s.mode = 'listen'
  else if (i.resume || i.positive.length || i.plan || type === 'set') s.mode = 'trip'
  if (i.skip) s.noMore = true
  s.strategy = s.strategy || chooseStrategy(profile.stats)
  const { trip: t, applied } = effective(s.trip, profile.confirmed, s.muted)
  if (i.excluded.length) s.avoidIds = unique([...s.avoidIds, ...i.excluded])
  if (i.switchPlace && s.focus) s.avoidIds = unique([...s.avoidIds, s.focus])
  if (i.positive.length) s.avoidIds = s.avoidIds.filter((id) => !i.positive.includes(id))
  return { before, state: s, trip: t, intent: i, type, raw, applied, tool, profile }
}
function response(ctx, version) {
  const { state: s, trip: t, intent: i, type, raw: text, applied, tool, profile, before } = ctx
  const previous = before.next
  s.next = null
  const selected = i.positive[0]
  const focus = SPOTS.get(selected || s.focus || s.order[0] || s.recommendations[0])
  const emit = (kind, body, choices = [], extra = {}) => ({
    kind,
    body,
    choices,
    state: s,
    effective: t,
    check: checklist(t, s.next, s.guesses, applied, s.confirmedNeed),
    memory: i.memory || EMPTY,
    ...extra
  })
  const rollback = (msg) => {
    const base = effective(before.trip, profile.confirmed, before.muted)
    return {
      ...emit('constraint', msg, ['换个去处', '帮我重新安排']),
      state: { ...before, turn: s.turn },
      effective: base.trip,
      check: checklist(base.trip, before.next, before.guesses, base.applied, before.confirmedNeed)
    }
  }
  if (i.reject) return emit('pause', '好，就先停在这儿。今天的时间是你的。')
  if (s.mode === 'listen') {
    s.next = 'listen'
    const quiet =
      (type === 'listen' && before.mode === 'listen') ||
      i.cues.withdrawn ||
      /安静|不想说|别问|不用安慰|不想解释|不想动|不想聊|^嗯/.test(text)
    const echo = tool?.reply && tool.act === 'listen' && !/去|走走|安排|哪里/.test(tool.reply) && !quiet
    const line =
      type === 'listen' && before.mode === 'listen'
        ? '好，安静一会儿。想说的时候再说。'
        : echo
          ? tool.reply
          : talkLine(s, text, i.cues)
    return emit('listen', line, quiet ? [] : ['就安静待会儿', '想出去透透气'])
  }
  if (i.memory.explicit && !i.memory.items.length)
    return emit(
      'answer',
      i.privacy ? '涉及隐私的内容不会存进旅行偏好。' : '只记和旅行相关的偏好，比如“记住我喜欢水边”。'
    )
  if (i.memory.explicit && i.memory.items.length && !i.plan && !i.positive.length)
    return emit('answer', '这条偏好可以随时修改。')
  if (i.ask === 'intro')
    return emit(
      'answer',
      '我是小遇。你可以从一句“今天好累”开始，也可以直接告诉我时间和大概位置。我会帮你在北京找个待着舒服的地方，想走远一点时再一起排路线。',
      ['今天好累', '去河边吹吹风', '陪爸妈逛一逛']
    )
  if (i.ask === 'thanks')
    return emit(
      'pause',
      focus ? '那就按自己的节奏来。想早点回去，随时都可以。' : '不客气，想出门的时候再来找我。'
    )
  if (i.ask === 'scope')
    return emit(
      'answer',
      '这次我只整理了北京海淀、西城、东城、朝阳和昌平的部分去处。你提到的地方还没有足够的资料，我不想随便指路。要不要先看看北京有什么能给你类似感受的地方？',
      ['在北京看水', '在北京逛老街', '想先聊聊']
    )
  if (i.ask === 'booking')
    return emit(
      'answer',
      '我可以帮你选地方、排路线和查公开信息。订票或预约需要你在场馆官方渠道完成。',
      focus ? ['看看开放安排'] : []
    )

  const setPlan = (result, intro) => {
    if (!result.ok) {
      if (before.order.length) return rollback(result.error + ' 原来的行程还在。')
      return emit(
        'constraint',
        result.error,
        t.near ? ['不考虑距离，看看别处', '先聊聊'] : ['只去一处', '先聊聊']
      )
    }
    s.order = result.order
    s.changes = result.changes
    s.focus = selected && result.order.includes(selected) ? selected : result.order[0]
    s.city = SPOTS.get(s.focus).area
    s.recommendations = []
    const body =
      intro +
      (result.order.length === 1
        ? '只去' + SPOTS.get(s.order[0]).name + '就好。'
        : '从' + SPOTS.get(s.order[0]).name + '开始，一共 ' + result.order.length + ' 站。') +
      (result.total < 100
        ? '大约 ' + pretty(result.total) + '，不必赶。'
        : '预计 ' + clock(result.end) + ' 结束，途中留了调整的余地。')
    return emit(
      'plan',
      body,
      s.order.length > 1
        ? ['去掉最后一站', '第一站多留 15 分钟', '下雨怎么办']
        : ['第一站多留 15 分钟', '怎么去', '下雨怎么办'],
      { plan: result }
    )
  }
  if (i.ask === 'keepPlan' && before.order.length)
    return emit('answer', '好，继续用原来的安排。', ['怎么去', '第一站多留 15 分钟'])
  if (before.order.length && (i.ask === 'rain' || i.ask === 'applyRain')) {
    const base = effective(before.trip, profile.confirmed, before.muted)
    const alt = cleanTrip({
      ...base.trip,
      rain: true,
      outside: false,
      goals: unique(['indoor', ...base.trip.goals.filter((g) => g !== 'outdoor')]),
      avoid: unique(['outdoor', ...base.trip.avoid.filter((g) => g !== 'indoor')])
    })
    const draft = buildDay(alt, null, {
      ban: before.avoidIds,
      weights: profile.weights,
      only: before.order.length === 1
    })
    if (!draft.ok) return rollback('这些条件下还没有合适的室内路线。原行程先留着，天气不好可以改天。')
    if (i.ask === 'applyRain' || /直接换|帮我换|改成|改为|都换成/.test(text)) {
      Object.assign(t, alt)
      s.trip = { ...alt }
      s.fact = null
      return setPlan(draft, '换成了室内安排。')
    }
    const names = draft.order.map((id) => SPOTS.get(id).name).join('、')
    const msg =
      '下雨可以考虑' +
      names +
      '，预计 ' +
      clock(draft.start) +
      ' 到 ' +
      clock(draft.end) +
      '。出发前先看预约和开放通知。原路线还在，想换时再改。'
    return {
      ...emit('answer', msg, ['改用这条室内路线', '保留原路线']),
      state: { ...before, turn: s.turn },
      effective: base.trip,
      check: checklist(base.trip, null, before.guesses, base.applied, before.confirmedNeed)
    }
  }
  if (i.editError) return rollback(i.editError)
  if (i.edit && s.order.length && !i.ask)
    return setPlan(editDay(s.city, t, i.edit, s.order, s.changes), '已经按你的意思调整了。')
  if (i.ask && i.ask !== 'rain' && i.ask !== 'hello' && focus && !i.plan) {
    s.focus = focus.id
    s.city = focus.area
    const others = unique([...i.positive, ...s.recommendations, ...s.order])
      .filter((id) => id !== focus.id)
      .map((id) => SPOTS.get(id))
    let topic = i.topic
    if (
      i.consult &&
      type === 'text' &&
      before.fact &&
      !/开放|预约|开馆|开门|关门|几点|活动|管控|入口|无障碍|故事|文化|设施|历史|椅子|卫生间|门票|票务|票价|收费|免费|地铁|公交|怎么去/.test(
        text
      )
    )
      topic =
        pick(
          { crowd: 'event', unknown: 'rest', walkTime: 'transit', map: 'transit' }[before.fact] ||
            before.fact,
          ['hours', 'story', 'access', 'event', 'rest', 'transit', 'cost']
        ) || 'hours'
    s.fact = i.ask
    const consult = i.consult ? { city: focus.area, place: focus.id, topic } : null
    if (consult)
      return emit(
        'answer',
        '我可以帮你问' + AREAS[focus.area] + '的文旅助手。只会发出下面这一句，等你同意再发。',
        [],
        { consult, subject: focus.id }
      )
    return emit(
      'answer',
      fact(focus, i.ask, t, others),
      ['怎么去', '那里人多吗', '排个行程'].filter(
        (x) =>
          !{ transit: '怎么去', crowd: '那里人多吗' }[i.ask] ||
          x !== { transit: '怎么去', crowd: '那里人多吗' }[i.ask]
      ),
      { subject: focus.id, fact: i.ask }
    )
  }
  if (i.ask && i.ask !== 'rain' && i.ask !== 'hello' && !focus && !i.plan) {
    if (i.ask === 'weather')
      return emit(
        'answer',
        '可以先看北京的天气，再决定去水边还是躲进室内。',
        ['下雨想在室内看展', '天气好想去河边'],
        { fact: 'weather' }
      )
    return emit('answer', '你指的是哪一处？说个地方名就行，我可以先帮你核对。', [
      '紫竹院公园',
      '小月河',
      '亮马河'
    ])
  }
  if (
    s.order.length &&
    ((!i.plan && !i.positive.length && !i.switchPlace && !i.excluded.length && !i.ask) || type === 'restore')
  ) {
    return setPlan(
      planDay(s.city, t, s.order, s.changes),
      type === 'restore' ? '接着上次的安排。' : '按现在的条件重新算了一遍。'
    )
  }
  const slot = chooseSlot(ctx, version || s.strategy)
  if (slot) {
    const q = question(slot, ctx)
    s.next = slot
    s.asked = unique([...s.asked, slot])
    const line = align(tool?.question, slot, t) ? tool.question : q.line
    const ack =
      tool?.reply && !/安排好|那就去|不去|坐下来吧/.test(tool.reply) ? tool.reply : i.cues.intro || q.ack
    return emit('ask', ack + '\n' + line, q.choices, { question: line, slot })
  }
  if ((t.travelLimit || t.radius) && !t.origin && !s.order.length) {
    s.recommendations = []
    s.focus = null
    return emit(
      'constraint',
      '没关系，不用说你在哪儿。我没法判断哪一处能在你说的范围内到达，就先不让你跑远了。',
      ['先聊聊', '不考虑距离，看看别处']
    )
  }
  const opts = { ban: s.avoidIds, weights: profile.weights }
  if (i.plan) {
    const first = selected || s.focus
    const day = buildDay(t, first, {
      ...opts,
      ids: i.positive,
      only:
        (type === 'plan' && ctx.only) ||
        t.one ||
        (!t.duration && t.start == null && t.end == null && (t.short || t.tired || t.need === 'rest'))
    })
    return setPlan(day, tool?.reply && !/推荐|[?？]/.test(tool.reply) ? tool.reply : '')
  }
  let list = recommend(t, { ...opts, single: s.noMore || i.worn || t.tired })
  if (!selected && i.cues.distant && t.origin && before.focus && before.trip.origin === t.origin) {
    const origin = ORIGINS[t.origin],
      limit = distance(origin, SPOTS.get(before.focus).coord)
    const along = t.goals.find((k) => ['riverbank', 'lakeside'].includes(k))
    const closer = ranked(t, { ...opts, ban: unique([...s.avoidIds, before.focus]) }).filter(
      (v) => v.distance + 0.02 < limit && (!along || SPOTS.get(v.id).tags.includes(along))
    )
    if (!closer.length)
      return rollback(
        '从' +
          t.origin +
          '出发，我还没找到符合这些条件、比' +
          SPOTS.get(before.focus).name +
          '更近的地方。附近歇一会儿也好。'
      )
    list = closer.slice(0, 1)
  }
  if (selected) {
    const p = SPOTS.get(selected)
    const why = conflict(p, t)
    if (why && type !== 'choose')
      return emit('constraint', p.name + '和刚才的条件有冲突。' + why + '。', ['换个去处', '先聊聊'], {
        subject: selected
      })
    list = [{ id: selected }]
  }
  if (!list.length) {
    const alt = s.avoidIds.length && ranked(t).length
    const body =
      t.near && t.origin && /沙河/.test(t.origin) && !alt
        ? '沙河水库南岸的观鸟公园还需要转乘，按你现在的要求，附近没有我能确认合适的地方。累了就先在身边找个能歇脚的角落吧。'
        : alt
          ? '合适的几处已经看过了。可以回头看看之前的选择，或者先休息。'
          : t.round && t.origin
            ? '算上往返，可用时间太短了。今天不必为了散心再赶一趟路。'
            : t.rain && t.outside
              ? '既要避雨，又想全程待在室外，我手头还没有能保证的去处。'
              : t.rain
                ? '能避雨的几个馆，在这些条件下排不进去。先别冒雨跑过去。'
                : t.start >= 1170 || t.end < 480
                  ? '这个时段我没有把握推荐合适的开放路线。可以留到明天白天。'
                  : '目前这些地方没法同时满足刚才的条件。我先不替你放宽要求。'
    if (s.order.length) return rollback(body + ' 原来的行程还在。')
    s.recommendations = []
    s.focus = null
    s.city = null
    return emit(
      'constraint',
      body,
      alt
        ? ['看看之前的选择', '只想聊聊']
        : t.near
          ? ['不考虑距离，看看别处', '先聊聊']
          : ['明天下午去', '只想聊聊']
    )
  }
  s.order = []
  s.changes = {}
  s.recommendations = list.map((r) => r.id)
  const p = SPOTS.get(list[0].id)
  s.city = p.area
  s.focus = p.id
  s.fact = undefined
  const dist = t.origin ? distance(ORIGINS[t.origin], p.coord) : null
  const approach =
    t.travelLimit && t.origin
      ? '按' +
        (t.walkOnly ? '步行' : '单程') +
        '粗估先留 ' +
        transit(ORIGINS[t.origin], p.coord, t).minutes +
        ' 分钟，实际还要看入口和绕路。'
      : ''
  const nearby =
    dist != null
      ? (t.near && dist > 3 ? '附近还没找到合适的，这处仍要走一段路。' : '') +
        '从' +
        t.origin +
        '到这儿直线' +
        distanceText(dist) +
        '。'
      : t.near && !t.origin
        ? '不知道你的起点，我先按到了能少走来挑。'
        : ''
  const misses = t.goals.filter(
    (k) =>
      ['water', 'art', 'green', 'food', 'read', 'sunset', 'picnic', 'run'].includes(k) && !p.tags.includes(k)
  )
  const shape = t.goals.find((k) => ['riverbank', 'lakeside'].includes(k))
  const caveat =
    shape && !p.tags.includes(shape)
      ? '不过这里' +
        (p.tags.includes('water') ? '是' + (p.tags.includes('lakeside') ? '湖畔' : '河岸') : '不临水') +
        '，和你想去的' +
        GOALS[shape] +
        '有区别。'
      : misses.length
        ? '这里没法兼顾「' + misses.map((k) => GOALS[k]).join('、') + '」，先给你留个备选。'
        : ''
  const intro =
    tool?.reply && !/哪儿都不去|先不出门|不用出去|等你|继续聊/.test(tool.reply)
      ? tool.reply
      : i.cues.intro
        ? i.cues.intro
        : i.cues.mixed
          ? '可以挑条有店铺的小街，避开人最挤的那段。'
          : i.skip
            ? '好，先替你挑一个。'
            : i.switchPlace
              ? '那就换个感觉。'
              : i.ask === 'rain'
                ? '下雨就把户外那段换掉。'
                : i.excluded.length
                  ? '好，刚才那处先放一边。'
                  : t.party === 'family'
                    ? '陪爸妈出来，留点歇脚的时间。'
                    : t.tired && t.short
                      ? '那就不用特意走一圈。'
                      : t.need === 'unwind'
                        ? '给自己留一小段没人催的时间。'
                        : t.need === 'energy'
                          ? '去看看街上的烟火气吧。'
                          : t.party === 'kids'
                            ? '给孩子留点自己玩的空当。'
                            : ''
  const suggestion = selected
    ? '就看看' + p.name + '吧。'
    : t.goals.includes('lively')
      ? '我会选' + p.name + '。'
      : t.need === 'rest' && p.tags.includes('sit')
        ? '去' + p.name + '坐坐吧。'
        : '可以试试' + p.name + '。'
  const short = t.tired || t.duration <= 45 || t.short
  const how = short ? p.how : p.tip
  const drink = /咖啡|奶茶|喝杯|喝茶|喝一杯/.test(text)
    ? '我能帮你选一带好走的街区，具体店铺有没有开门和空位，还得现场确认。'
    : ''
  const body = (intro ? intro + '\n' : '') + suggestion + nearby + approach + how + caveat + drink
  return emit('recommend', body, ['怎么去', '为什么适合我', '换个地方'], {
    subject: p.id,
    matches: explain(p, t),
    leadOnly: short
  })
}
export async function dialogue(input) {
  const { text = '', provider, ai, version } = input
  const first = setup(input, null)
  first.only = input.action?.only === true
  const initial = response(first, version)
  if (
    !ai ||
    !provider ||
    provider === 'local' ||
    !text.trim() ||
    first.type !== 'text' ||
    first.intent.resolvedChoice ||
    first.intent.cues.withdrawn ||
    first.intent.editError ||
    first.intent.memory.explicit ||
    first.intent.privacy ||
    (first.intent.ask && !['hello', 'rain'].includes(first.intent.ask)) ||
    first.intent.edit ||
    first.intent.reject
  ) {
    return {
      ...initial,
      meta: {
        provider: 'local',
        reason: first.intent.privacy ? '这句可能涉及隐私，只在本地处理。' : undefined
      }
    }
  }
  let insight
  try {
    insight = await ai.ask({
      id: provider,
      text: redact(text),
      state: first.before,
      trip: first.trip,
      hint: { slot: initial.slot, question: initial.question, kind: initial.kind, focus: initial.subject }
    })
  } catch {
    return { ...initial, meta: { provider: 'local', reason: '模型没有及时回应，先按本地资料继续。' } }
  }
  if (!insight?.tool) return { ...initial, meta: insight?.meta || { provider: 'local' } }
  const usable =
    insight.tool.act === 'listen' && ['recommend', 'plan'].includes(initial.kind)
      ? { ...insight.tool, reply: '', question: '' }
      : insight.tool
  const revised = setup(input, usable)
  revised.only = first.only
  const result = response(revised, version)
  return {
    ...result,
    meta: {
      ...insight.meta,
      usedVoice: !!(insight.tool.reply && result.body.includes(insight.tool.reply)),
      usedQuestion: !!(insight.tool.question && result.body.includes(insight.tool.question))
    }
  }
}
