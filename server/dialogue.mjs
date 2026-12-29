import { selectView } from './views.mjs'
import { agencyTopics, relatedTopic, offerTopic } from './agency-text.mjs'
import { reviewAnswer, sourceAnswer } from './reviews.mjs'
import { directions } from './directions.mjs'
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
  canFitAnyVisit,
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
  if (i.settled) return state
  if (i.memory.action === 'forget') {
    for (const k of i.memory.items)
      clear(t, has(GOALS, k) ? 'goals' : has(PARTIES, k) ? 'party' : has(PACES, k) ? 'pace' : k, k, state)
    return state
  }
  if (i.ask && i.ask !== 'rain' && i.ask !== 'hello') {
    if (['transit', 'walkTime'].includes(i.ask) && patch.origin && !state.order.length)
      t.origin = patch.origin
    if (
      i.ask === 'transit' &&
      !state.order.length &&
      typeof patch.noRail === 'boolean' &&
      !patch.directRail &&
      !patch.fewChanges
    ) {
      t.noRail = patch.noRail
      if (t.noRail) {
        delete t.fewChanges
        delete t.directRail
      }
    }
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
  if (
    patch.park === undefined &&
    (add.includes('indoor') ||
      patch.rain ||
      i.positive.length ||
      /(?:改成|换成|换个|改为)(?:小?河|街道|胡同|商场|展馆|美术馆|图书馆)/.test(text))
  )
    delete t.park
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
  if (
    /(?:不想|不|不要)坐(?![一两几]?站|车|船|公交|地铁|高铁|飞机|出租|大巴|巴士|班车|[0-9一二三四五六七八九十]+号线)/.test(
      text
    )
  ) {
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
function fact(p, q, t, others, weights) {
  const from = t.origin && ORIGINS[t.origin]
  const distanceLine = from
    ? '从' + t.origin + '到这里直线' + distanceText(distance(from, p.coord)) + '。'
    : ''
  const why = explain(p, t)
  const quote = p.sources.filter((s) => s.provider !== 'official')
  const reason = why.length ? '选' + p.name + '，主要考虑了' + why.join('、') + '。' : ''
  if (p.id === 'shahe' && q === 'map') return distanceLine + p.how + '图钉仅标出水库南岸的大致位置。'
  if (q === 'map')
    return p.name + '在' + AREAS[p.area] + '，可以从「' + p.station + '」站一带找过去。我把位置标在地图上了。'
  if (q === 'parking')
    return '我没核实到' + p.name + '附近的停车位置、空位或收费。开车前可以先看管理方公布的停车场和落客点。'
  if (q === 'pets')
    return '我还没核实' + p.name + '的宠物通行规定。带它一起出发前，先确认哪些区域可以进入、是否需要牵引。'
  if (q === 'storage')
    return '我没查到' + p.name + '有可用寄存柜的确切信息。行李较大时，先和服务台核实尺寸限制及取件时间。'
  if (q === 'charging') return '我没核实到' + p.name + '有可用的手机充电点。出发前可以先向服务台确认。'
  if (q === 'event')
    return '我没有' + p.name + '当天的活动和临时管控信息。出发前可以看管理方和交管部门的最新通知。'
  if (q === 'rest') return '我无法确认' + p.name + '当天的空座、卫生间位置和饮水设施。' + p.risk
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
  if (q === 'sources') return sourceAnswer(p, weights)
  if (q === 'reviews' || q === 'scores') return reviewAnswer(p, weights, q === 'scores')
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
  if (cues.pushed && cues.staying) return '刚才我说快了。先听你讲，不急着往出门上想。'
  if (cues.staying) return '那就先不出门。想歇一会儿，或者只说说今天的事，都行。'
  if (cues.stop) return '好，先停在这儿。'
  if (cues.sleep) return '困了就先歇会儿。今天的安排可以等睡醒再说。'
  if (cues.noQuestions) return '好，我先不问了。你不用解释。'
  if (cues.silence) return '好，安静待一会儿。'
  if (cues.needsCare) return '一直顾着别人，也会想有人照顾你一下。现在不用忙着回应谁，先歇一会儿。'
  if (cues.needsUnderstanding) return '想让人听懂，可能比听一句安慰更重要。我在听，不用一次把话说清楚。'
  if (cues.speakGently)
    return '那就听我说几句吧。今天有些事情没做完也没关系。这一会儿只留给自己，连回复都可以省了。'
  if (cues.intro && (cues.workload || cues.upset || cues.overloaded))
    return cues.intro + (cues.workload ? '今天先放下一小会儿也行。' : '你可以慢慢说，我在听。')
  if (/只想聊聊|只想说说话|就想聊聊/.test(text)) return '好，我们就聊聊。今天的事，想从哪儿说都行。'
  if (cues.care) return '好，我在。不用急着想去哪，也不用特意找话说。'
  if (/不想说|不想聊|不用安慰|安静|别问|不想再想|不想被问|不想解释/.test(text))
    return '好，那就安静待一会儿。想说话的时候，我还在。'
  if (/你会陪|陪陪我|有人听|先听我|你能先听|想被人听/.test(text))
    return '嗯，我在这儿。没想好从哪里说也没关系。'
  if (/压力|扛不住|来不及|做不完|拿不准/.test(text))
    return '有些事压在一起，连喘口气都不容易。在这里可以先不解决它们。'
  if (/社交|不想理人|回消息|应付人/.test(text)) return '今天已经说了很多话了吧。这里不用考虑怎么接话。'
  if (/答辩/.test(text)) return '答辩就在眼前，心里一直惦记着它，确实很难放松。你可以慢慢说，我在听。'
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
function setup({ state: incoming, profile = {}, text = '', action = {}, today, minuteOfDay }, tool) {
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
  const i = localIntent(raw, before, today, minuteOfDay)
  if (type === 'text' && i.patch.date && i.patch.date < today && !i.ask) i.patch.elapsed = 'date'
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
    if (before.order.length) i.ask = 'map'
    else i.skip = true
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
        'map',
        'cost',
        'why',
        'story',
        'how',
        'sources',
        'reviews',
        'scores',
        'access',
        'weather',
        'compare'
      ]) || 'why'
  }
  if (type === 'consult' && selected) {
    i.positive = [selected]
    i.consult = true
    i.ask = 'consult'
    i.topic = pick(action.topic, agencyTopics) || 'hours'
  }
  if (type === 'edit') i.edit = action.edit
  if (
    type === 'text' &&
    before.pendingFact &&
    i.positive.length &&
    !i.ask &&
    !i.plan &&
    !i.decline &&
    !i.switchPlace &&
    !i.reject &&
    !i.pause
  ) {
    i.ask = before.pendingFact
    if (i.ask === 'consult') {
      i.consult = true
      i.topic = before.pendingTopic
    }
  }
  if (i.cues.noPlan && i.cues.wantsPlace && !i.pause && type === 'text') {
    i.plan = false
    i.skip = true
    if (before.order.length && !i.ask) i.inspect = true
  }
  if (i.decline && !i.ask && !i.plan && !/直接推荐|帮我选|给我推荐/.test(raw)) i.ask = 'decline'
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
  if (listening || i.settled || i.reject || i.inspect || i.ask === 'photo' || (i.ask && !i.memory.explicit))
    i.memory = EMPTY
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
  if (i.pause || i.reject) s.mode = 'listen'
  else if (i.resume || i.positive.length || i.plan || type === 'set') s.mode = 'trip'
  if (i.skip && !i.settled && !listening) s.noMore = true
  s.strategy = s.strategy || chooseStrategy(profile.stats)
  const { trip: t, applied } = effective(s.trip, profile.confirmed, s.muted)
  if (i.excluded.length) s.avoidIds = unique([...s.avoidIds, ...i.excluded])
  if (i.switchPlace && s.focus) s.avoidIds = unique([...s.avoidIds, s.focus])
  if (i.positive.length) s.avoidIds = s.avoidIds.filter((id) => !i.positive.includes(id))
  return { before, state: s, trip: t, intent: i, type, raw, applied, tool, profile, minuteOfDay }
}
// Only describe a change here. Do not loosen a constraint until the user opts in.
// Check that the exact suggested limit has a non-conflicting candidate.
function travelAlternative(t, opts) {
  if (!(t.origin && t.travelLimit) || t.travelLimit >= 90) return
  const origin = ORIGINS[t.origin]
  const trial = {
    ...t,
    travelLimit: Math.min(90, Math.max(t.walkOnly && !t.short ? 45 : 30, 3 * t.travelLimit))
  }
  const fits = ranked(trial, opts)
    .filter(
      (item) =>
        !t.goals.some(
          (k) =>
            ['water', 'riverbank', 'lakeside', 'read', 'art', 'run', 'sit', 'green'].includes(k) &&
            !item.matches.includes(k)
        )
    )
    .map((item) => transit(origin, SPOTS.get(item.id).coord, t).minutes)
  const min = Math.min(...fits)
  if (!Number.isFinite(min) || min <= t.travelLimit || (t.walkOnly && min > (t.short ? 25 : 45))) return
  const label = t.walkOnly ? '步行' : '单程'
  return {
    text:
      '从' +
      t.origin +
      '出发，' +
      label +
      t.travelLimit +
      ' 分钟内还没找到符合条件的去处。按现有资料粗估，合适的选择' +
      label +
      '至少要预留 ' +
      min +
      ' 分钟。先保留你原来的范围。',
    choice: label + '放宽到 ' + min + ' 分钟'
  }
}

function response(ctx, version) {
  const { state: s, trip: t, intent: i, type, raw: text, applied, tool, profile, before } = ctx
  const previous = before.next
  s.next = null
  s.pendingFact = undefined
  s.pendingTopic = undefined
  if (i.decline && !i.gallery) s.decline = true
  if (i.consult) s.decline = false
  const selected = i.positive[0]
  const focus = SPOTS.get(
    selected || (i.returnTrip && s.order.at(-1)) || s.focus || s.order[0] || s.recommendations[0]
  )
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
  if (i.ask === 'clarifySubject')
    return emit('answer', '刚才那一处我还没对上。说个地名就行，原来的选择先留着。')
  if (i.ask === 'keepPlan' && before.order.length) {
    // Going back to an itinerary must not re-plan around the previewed pin.
    const original = before.routeFocus || before.order[0]
    s.focus = original
    s.city = SPOTS.get(original).area
    s.avoidIds = before.avoidIds
    s.noMore = before.noMore
    s.mode = 'trip'
    s.fact = s.previousFocus = s.photoHistory = s.photoQueue = undefined
    return emit('answer', '好，回到原来的行程。站点和时间都没改。', ['怎么去', '第一站多留 15 分钟'])
  }
  if (i.ask === 'photo') {
    if (i.gallery === 'stop') {
      s.fact = s.photoHistory = s.photoQueue = s.previousFocus = undefined
      s.mode = 'listen'
      s.next = 'listen'
      return emit('pause', '好，照片就看到这里。')
    }
    if (i.gallery === 'credit' || i.gallery === 'where') {
      const p = SPOTS.get(before.focus)
      const label =
        i.gallery === 'credit'
          ? '这张照片的作者是 ' +
            (p.photo.artist || 'Wikimedia Commons 所列作者') +
            '，许可为 ' +
            p.photo.license +
            '。原图链接在照片下方。'
          : '照片里是' +
            p.view +
            '。' +
            (p.view.includes('附近') || p.view.includes('周边')
              ? '这是周边的实景，和地点标记不一定重合。'
              : '它对应的是' + p.name + '，拍摄位置不一定就在地图标记处。')
      s.mode = before.mode
      s.next = before.next
      return emit('answer', label, [], { subject: p.id })
    }
    const back = i.gallery === 'previous'
    const history = [...(before.photoHistory || [])]
    const [pictureId, ...rest] = back
      ? [history.pop(), before.focus, ...(before.photoQueue || [])]
      : selectView(text, i, before)
    if (!pictureId && back) return emit('pause', '这是这组照片的第一张。')
    if (pictureId) {
      s.fact = 'photo'
      s.photoHistory = back ? history : i.nextPhoto ? [...history, before.focus] : []
      s.photoQueue = rest
    } else if (!i.nextPhoto) {
      s.fact = s.photoQueue = s.photoHistory = undefined
    }
    s.previousFocus = undefined
    if (!before.order.length || i.cues.staying || i.pause) {
      s.mode = 'listen'
      s.next = 'listen'
    }
    if (!pictureId)
      return emit(
        'pause',
        i.nextPhoto ? '这组实景照片已经看完了。' : '这次没找到范围吻合的照片，先不拿别处的画面代替。'
      )
    const picture = SPOTS.get(pictureId)
    s.focus = pictureId
    s.city = picture.area
    const caption = back
      ? '回到刚才这张。'
      : i.nextPhoto
        ? '再看看这张。'
        : i.pause || i.cues.staying
          ? '好，就看看风景。今天不必出门。'
          : '给你看一张北京的实景照片。'
    return emit('photo', caption, [], {
      subject: pictureId,
      gallery: { index: s.photoHistory.length + 1, total: s.photoHistory.length + rest.length + 1 }
    })
  }
  if (i.ask === 'decline') return emit('answer', '好，这次不转给文旅。我们留在这里聊。')
  if (i.settled)
    return emit(
      'pause',
      /随便|不知道|都行|都可以|无所谓/.test(text)
        ? '先留着这个选择，想去的时候再出发。'
        : s.order.length
          ? '好，就按这条路线来。'
          : '好，就先留着这处。'
    )
  if (i.reject) return emit('pause', '好，就先停在这儿。今天的时间是你的。')
  if (s.mode === 'listen') {
    s.next = 'listen'
    const quiet =
      (type === 'listen' && before.mode === 'listen') ||
      i.cues.withdrawn ||
      i.cues.staying ||
      i.cues.needsListener ||
      /只想聊|就想聊|先聊聊|安静|不想说|别问|不用安慰|不想解释|不想动|不想聊|^嗯/.test(text)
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

  if (i.patch.elapsed && !i.ask) {
    const missedEnd = i.patch.elapsed === 'end'
    const msg =
      i.patch.elapsed === 'date'
        ? '你说的 ' + t.date + ' 已经过了。'
        : '现在是北京时间 ' +
          clock(ctx.minuteOfDay) +
          '，已经过了你定的' +
          (missedEnd ? '结束时间 ' : '出发时间 ') +
          clock(missedEnd ? t.end : t.start) +
          '。'
    if (before.order.length) return rollback(msg + '原来的行程先留着，换个出发时间就能重算。')
    if (selected) {
      s.focus = selected
      s.city = SPOTS.get(selected).area
    }
    return emit('constraint', msg + '我先不排已经过去的时段。', [
      ...(!missedEnd && ctx.minuteOfDay < 1260 ? ['现在就出发，排个行程'] : []),
      t.start != null || t.end != null ? '改到明天同一时间，排个行程' : '改到明天，排个行程',
      '先不出门'
    ])
  }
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
    s.fact = s.previousFocus = s.photoHistory = s.photoQueue = undefined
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
  if (before.order.length && (i.ask === 'rain' || i.ask === 'applyRain')) {
    const base = effective(before.trip, profile.confirmed, before.muted)
    const alt = cleanTrip({
      ...base.trip,
      rain: true,
      park: false,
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
  if (i.inspect) {
    const pick = ranked(t, { ban: s.avoidIds, weights: profile.weights })[0]
    const p = pick && SPOTS.get(pick.id)
    const unchanged = effective(before.trip, profile.confirmed, before.muted)
    return {
      ...emit(
        'answer',
        p
          ? '先看看' + p.name + '。' + p.tip + '原来的行程没改。'
          : '没找到能兼顾这些条件的地方。原来的行程先留着。',
        [],
        p ? { subject: p.id, fact: 'map', previewOnly: true } : {}
      ),
      state: {
        ...before,
        turn: s.turn,
        focus: p?.id || before.focus,
        city: p?.area || before.city,
        fact: 'map'
      },
      effective: unchanged.trip,
      check: checklist(unchanged.trip, null, before.guesses, unchanged.applied, before.confirmedNeed)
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
    const topic = i.topic || (before.focus === focus.id && relatedTopic(before.fact)) || 'hours'
    if (before.focus && before.focus !== focus.id) s.previousFocus = before.focus
    s.fact = i.consult ? topic : i.ask
    s.photoHistory = s.photoQueue = undefined
    const consult = i.consult ? { city: focus.area, place: focus.id, topic } : null
    if (consult)
      return emit(
        'answer',
        '我可以帮你问' + AREAS[focus.area] + '的文旅助手。只会发出下面这一句，等你同意再发。',
        [],
        { consult, subject: focus.id }
      )
    if (['transit', 'walkTime'].includes(i.ask)) {
      const { body, rail, reverse } = directions(focus, t, i, text, s.noMore)
      let choices = ['那里人多吗', '排个行程']
      if (!t.origin && !i.patch.origin && !s.noMore) choices = ['北邮西土城校区', '西直门', '国贸']
      else if (rail && !reverse)
        choices = [...(rail.changes && !rail.fewer ? ['少换乘的方案'] : []), '怎么回去', '排个行程']
      return emit('answer', body, choices, {
        subject: focus.id,
        fact: i.ask,
        ...(rail ? { rail, reverse } : {})
      })
    }
    return emit(
      'answer',
      fact(focus, i.ask, t, others, profile.weights) +
        (i.ask === 'map' && s.order.length && !s.order.includes(focus.id) ? '先看看位置，原行程没变。' : ''),
      (i.cues.noPlan ? [] : ['怎么去', '那里人多吗', '排个行程']).filter(
        (x) =>
          !{ transit: '怎么去', crowd: '那里人多吗' }[i.ask] ||
          x !== { transit: '怎么去', crowd: '那里人多吗' }[i.ask]
      ),
      { subject: focus.id, fact: i.ask, helpTopic: offerTopic(focus, i.ask, profile.blocked, s.decline) }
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
    s.pendingFact = i.ask
    s.pendingTopic = i.topic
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
  // Do not keep asking for scenery preferences when no place offers
  // even its minimum visit inside the stated hours.
  if (
    (i.patch.start != null || i.patch.end != null || i.plan) &&
    (t.start != null || t.end != null) &&
    !canFitAnyVisit(t)
  ) {
    const msg =
      t.start != null && t.end != null && t.end <= t.start
        ? '这份行程按同一天计算，结束时间要在出发之后。'
        : '这个时段没有找到能留够停留时间的去处。我不确定现场还开放，先不让你白跑。'
    if (s.order.length) return rollback(msg + '先保留原来的安排。')
    if (selected) {
      s.focus = selected
      s.city = SPOTS.get(selected).area
    }
    return emit(
      'constraint',
      msg,
      t.end == null || t.end > 600 ? ['明天上午九点出发，排个行程', '先不出门'] : ['先不出门']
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
  if ((t.travelLimit || t.radius || t.directRail) && !t.origin && !s.order.length) {
    s.recommendations = []
    s.focus = null
    return emit(
      'constraint',
      t.directRail
        ? '缺少出发地，暂时没法确认是否有地铁直达。可以只说一个地铁站，也可以稍后再看。'
        : '没关系，不用说你在哪儿。我没法判断哪一处能在你说的范围内到达，就先不让你跑远了。',
      t.directRail ? ['换乘也行', '先聊聊'] : ['先聊聊', '不考虑距离，看看别处']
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
    const alternative = !alt && !s.order.length && travelAlternative(t, opts)
    const body = alternative
      ? alternative.text
      : t.near && t.origin && /沙河/.test(t.origin) && !alt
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
                  : t.travelLimit && t.origin
                    ? '从' +
                      t.origin +
                      '出发，按' +
                      (t.walkOnly ? '步行' : '单程') +
                      t.travelLimit +
                      ' 分钟来算，还没找到能兼顾你这些要求的去处。先不让你多跑。'
                    : t.park
                      ? '能查到的公园里，还没有同时满足这些条件的。我先不替你换成别的地方。'
                      : '目前这些地方没法同时满足刚才的条件。我先不替你放宽要求。'
    if (s.order.length) return rollback(body + ' 原来的行程还在。')
    s.recommendations = []
    s.focus = null
    s.city = null
    return emit(
      'constraint',
      body,
      alternative
        ? [alternative.choice, '先不出门']
        : alt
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
  s.fact = s.previousFocus = s.photoHistory = s.photoQueue = undefined
  const dist = t.origin ? distance(ORIGINS[t.origin], p.coord) : null
  const byTrain =
    (t.directRail || t.fewChanges) && t.origin ? transit(ORIGINS[t.origin], p.coord, t).rail : null
  const approach = byTrain
    ? '从「' +
      byTrain.from +
      '」站上车，' +
      (byTrain.changes
        ? '换乘 ' + byTrain.changes + ' 次'
        : '坐' + byTrain.segments[0].line + '直达「' + byTrain.to + '」站') +
      '，全程粗估预留 ' +
      byTrain.minutes +
      ' 分钟。'
    : t.travelLimit && t.origin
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
  const light =
    /有灯|有路灯|照明|天黑|黑漆漆|黑乎乎|怕黑/.test(text) &&
    (t.start >= 1020 || t.goals.includes('nightlife'))
      ? '我无法确认整段路的照明情况，出门前请再核对。'
      : ''
  const mismatch =
    /没有人(?:的地方|打扰)|没人的地方|一个人也没有|不想(?:碰到|遇见|遇到)熟人|不要遇到熟人|绝对没人|保证没人/.test(
      text
    )
      ? '我可以优先选清静的地方，但没法保证此刻没有其他人。'
      : t.goals.includes('quiet') && !p.tags.includes('quiet')
        ? '这里不一定清静，尤其要避开人多的时段。'
        : ''
  const body =
    (intro ? intro + '\n' : '') + suggestion + nearby + approach + how + caveat + drink + mismatch + light
  return emit('recommend', body, i.cues.noPlan ? [] : ['怎么去', '为什么适合我', '换个地方'], {
    previewOnly: i.cues.noPlan || undefined,
    subject: p.id,
    matches: explain(p, t),
    leadOnly: short
  })
}
export async function dialogue(input) {
  const { text = '', provider, ai, version } = input
  // One Beijing clock snapshot across local parsing and optional model refinement.
  // A fixed evaluation date has no invented "current" hour.
  if (!input.today) {
    const bj = new Date(Date.now() + 8 * 3600000)
    input = {
      ...input,
      today: bj.toISOString().slice(0, 10),
      minuteOfDay: bj.getUTCHours() * 60 + bj.getUTCMinutes()
    }
  }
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
    first.intent.settled ||
    first.intent.cues.needsListener ||
    first.intent.cues.withdrawn ||
    first.intent.editError ||
    first.intent.patch.elapsed ||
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
