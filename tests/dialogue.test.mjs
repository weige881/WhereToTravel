import test from 'node:test'
import assert from 'node:assert/strict'
import { dialogue } from '../server/dialogue.mjs'
import { cleanTrip, cleanState, redact, localIntent, effective } from '../server/understand.mjs'
import { CITIES, PLACES, SPOTS, AREAS } from '../server/catalog.mjs'
import { DEFAULT_POLICY, chooseStrategy, checklist } from '../server/policy.mjs'
import { personas, holdout, persona } from '../experiments/personas.mjs'
import report from '../data/experiment.json' with { type: 'json' }

const today = '2026-12-26'
const chat = (text, state, options = {}) => dialogue({ state, text, today, provider: 'local', ...options })
const sequence = async (...lines) => {
  let state,
    out = []
  for (const line of lines) {
    const r = typeof line === 'string' ? await chat(line, state) : await chat('', state, { action: line })
    state = r.state
    out.push(r)
  }
  return out
}
test('同一句累先问一件事，站了一天已有动机，后续只缺大概的起点', async () => {
  const [one, two, three] = await sequence('今天好累', '站了一整天了，只想坐着', '北邮西土城校区')
  assert.equal(one.slot, 'need')
  assert.equal(one.state.focus, null)
  assert.equal(one.effective.need, undefined)
  assert.equal(one.effective.date, undefined)
  assert.match(one.body, /坐/)
  assert.doesNotMatch(one.body, /去哪[儿里]|地址|预算|时间|几个人/)
  assert.equal(two.slot, 'origin')
  assert.equal(two.effective.duration, undefined)
  assert.match(two.body, /跳过/)
  assert.equal(three.state.focus, 'moon')
  assert.equal(three.state.recommendations.length, 1)
  assert.equal(three.state.strategy, 'scenes')
  assert.match(three.body, /小月河/)
  assert.deepEqual(three.state.asked, ['need', 'origin'])
})
test('累可能想安静、热闹、陪伴，也可能没有出门意愿', async () => {
  const [one, rest, unwind] = await sequence('我太累了', '想出去走走，脑子里全是工作', '想在树下，不去水边')
  assert.equal(one.slot, 'need')
  assert.equal(rest.slot, 'scene')
  const p = SPOTS.get(unwind.subject)
  assert.ok(p.tags.includes('green') && !p.tags.includes('water'))
  const social = await chat('想找个有人气的地方', one.state)
  assert.equal(social.effective.need, 'energy')
  assert.ok(SPOTS.get(social.subject).tags.includes('lively'))
  const pair = await chat('想和男朋友边走边聊，看看水', one.state)
  assert.equal(pair.effective.party, 'pair')
  assert.equal(pair.effective.need, 'company')
  assert.ok(SPOTS.get(pair.subject).tags.includes('talk'))
  const stop = await chat('我不想出门，能先听我说吗', one.state)
  assert.equal(stop.kind, 'listen')
  assert.equal(stop.subject, undefined)
})
test('只想说话时没有景点推送，要求安静时没有催促按钮，主动提出后再恢复', async () => {
  const [r, s, p, quiet, next] = await sequence(
    '这周真的好累',
    '我不想听建议',
    '我在复习期末考试',
    '先安静一下吧',
    '还是想出去看看水'
  )
  for (const t of [s, p, quiet]) {
    assert.equal(t.kind, 'listen')
    assert.equal(t.state.mode, 'listen')
    assert.doesNotMatch(t.body, /推荐|建议|[？?]|先去哪|路线/)
    assert.equal(t.state.focus, null)
    assert.equal(t.plan, undefined)
  }
  assert.match(p.body, /考试/)
  assert.equal(quiet.choices.length, 0)
  assert.equal(r.slot, 'need')
  assert.equal(next.kind, 'recommend')
  assert.ok(SPOTS.get(next.subject).tags.includes('water'))
})
test('顺着上一轮说“别问了”“说不好”会立即收到一处建议，明确叫停不继续推荐', async () => {
  const first = await chat('我好累')
  for (const msg of ['别问了', '听你的', '我也不知道', '我不想再动脑了', '先不说位置', '只给一个，你定吧']) {
    const r = await chat(msg, first.state)
    assert.equal(r.kind, 'recommend', msg)
    assert.equal(r.state.recommendations.length, 1, msg)
    assert.doesNotMatch(r.body, /[？?]/)
  }
  for (const msg of [
    '别再推荐',
    '别再给我推荐了',
    '我不想听建议',
    '就想在家躺着',
    '只想说说话',
    '我只想被人听一听'
  ]) {
    const r = await chat(msg, first.state)
    assert.ok(['listen', 'pause'].includes(r.kind), msg)
    assert.equal(r.subject, undefined)
  }
})
test('明确说不想报位置后跳过，不把大概出发校区猜成精确住址', async () => {
  const [r, p, answer] = await sequence(
    '只想找个地方坐会儿，就近就好',
    '不用我的位置，帮我推荐一个就行',
    '走过去要多久'
  )
  assert.equal(r.slot, 'origin')
  assert.equal(p.effective.origin, undefined)
  assert.equal(p.kind, 'recommend')
  assert.equal(answer.fact, 'walkTime')
  assert.doesNotMatch(answer.body, /\d+ 分钟/)
})
test('小河与湖区分，负向条件与改口生效，不能用湖景冒充河流', async () => {
  const [river, other] = await sequence('我在国贸，给我推荐一段小河，不想去景区', '换一个')
  assert.equal(river.state.focus, 'river')
  assert.notEqual(other.state.focus, 'river')
  if (!SPOTS.get(other.state.focus).tags.includes('riverbank')) assert.match(other.body, /区别/)
  const lake = await chat('想在湖边坐会，不想去河边，你来选')
  assert.ok(SPOTS.get(lake.state.focus).tags.includes('lakeside'))
  const r = await chat('想沿着一条小河坐一会，别问了')
  const tree = await chat('不想去水边了，想去树下坐会儿', r.state)
  assert.ok(!SPOTS.get(tree.subject).tags.includes('water'))
  assert.ok(!tree.effective.goals.includes('riverbank'))
  assert.ok(tree.effective.avoid.includes('water'))
})
test('身体不累和社交疲惫可以并存，“换换脑子”不是拒绝当前位置', async () => {
  const [one, two] = await sequence('我今天好累', '腿不累，就是社交好累')
  assert.equal(one.slot, 'need')
  assert.equal(two.effective.need, 'unwind')
  assert.equal(two.effective.short, false)
  assert.equal(two.slot, 'scene')
  const a = await chat('我心里累，不是腿累，想换换脑子')
  assert.equal(a.slot, 'scene')
  assert.notEqual(a.effective.need, 'rest')
})
test('北邮两个校区就近结果不同，沙河不虚构五分钟可步行到达的水岸', async () => {
  const west = await chat('我在北邮西土城校区，想去附近看水')
  const north = await chat('我在北京邮电大学沙河校区，想在附近看看水和鸟')
  assert.equal(west.subject, 'moon')
  assert.equal(north.subject, 'shahe')
  assert.equal(north.state.city, 'changping')
  const tip = await chat('这个地方怎么去', north.state)
  assert.match(tip.body, /转乘/)
  const close = await chat('只想步行五分钟以内', north.state)
  assert.equal(close.kind, 'constraint')
  assert.ok(!close.state.recommendations.length)
  const back = await chat('不考虑距离，看看别处', close.state)
  assert.equal(back.effective.travelLimit, undefined)
})
test('预算、周一、下雨和少台阶都参与过滤，闭馆时不给虚假替代', async () => {
  const closed = await chat('我周一想去国家自然博物馆，带孩子看恐龙')
  assert.equal(closed.kind, 'constraint')
  assert.match(closed.body, /周一/)
  const no = await chat('周一，下雨，想在室内看展')
  assert.equal(no.kind, 'constraint')
  const inside = await chat('北京下雨，我陪妈妈，想在室内看看展')
  assert.ok(SPOTS.get(inside.state.focus).tags.includes('indoor'))
  const free = await chat('去公园放空，预算零元，别问了，不要门票')
  assert.equal(SPOTS.get(free.state.focus).cost, 0)
  const easy = await chat('我想看日落拍照，别让我爬台阶')
  assert.ok(!SPOTS.get(easy.state.focus).tags.includes('stairs'))
})
test('支持候选序号、单站承诺和对当前地点的直接替换', async () => {
  const [r, f, q, next] = await sequence(
    '想沿河看看',
    '第二个怎么去',
    '就去第二个',
    '我今天不想去这里，我想去朝阳公园'
  )
  assert.equal(f.subject, r.state.recommendations[1])
  assert.equal(f.fact, 'transit')
  assert.deepEqual(q.plan.order, [f.subject])
  assert.deepEqual(next.plan.order, ['chaoyang'])
})
test('下雨询问保留已有路线，通过后才改用备选，看不见的换站不静默执行', async () => {
  const [first, preview, apply] = await sequence(
    '从北邮出发陪爸妈走走，一日游，想看水',
    '如果下雨呢',
    '改用这条室内路线'
  )
  assert.ok(first.plan.order.length >= 2)
  assert.deepEqual(preview.state.order, first.state.order)
  assert.match(preview.body, /原路线/)
  assert.ok(!preview.effective.rain)
  assert.equal(apply.kind, 'plan')
  assert.ok(apply.plan.order.every((k) => SPOTS.get(k).tags.includes('indoor')))
  assert.ok(apply.effective.rain)
  const before = await chat('保留原路线', preview.state)
  assert.deepEqual(before.state.order, first.state.order)
})
test('同一对话开启另一次旅行时放下疲劳和旧时段，继续知道从哪儿来', async () => {
  const [a, b, c] = await sequence(
    '今天好累，只有半小时，北邮西土城就近找个水边坐坐',
    '就去这里吧',
    '周末带爸妈轻松玩一整天，想去水边，排条路线'
  )
  assert.ok(a.effective.tired)
  assert.equal(b.plan.order.length, 1)
  assert.ok(c.plan.order.length >= 2)
  assert.equal(c.effective.origin, '北邮西土城校区')
  assert.equal(c.effective.duration, 480)
  assert.ok(!c.effective.tired)
})
test('清单联动支持追问来源、当前客流诚实说明和文旅咨询主题切换', async () => {
  const [r, source, traffic, via] = await sequence(
    '我在北邮西土城校区，想去附近的河边',
    '推荐依据是什么',
    '那里现在人多吗',
    '帮我问下文旅局'
  )
  assert.equal(source.fact, 'sources')
  assert.equal(traffic.fact, 'crowd')
  assert.match(traffic.body, /看不到/)
  assert.equal(via.consult.city, r.state.city)
  assert.equal(via.consult.topic, 'event')
  for (const [q, topic] of [
    ['为什么选这里', 'hours'],
    ['一张票多少钱', 'cost'],
    ['怎么去', 'transit'],
    ['这里有什么故事', 'story'],
    ['有长椅吗', 'rest']
  ]) {
    const ans = await chat(q, r.state)
    const ask = await chat('文旅局怎么说', ans.state)
    assert.equal(ask.consult?.topic, topic, q)
  }
})
test('自主表达、偏好和推测有区分，手动删除可以压过既有偏好', async () => {
  const profile = { confirmed: ['water', 'short'] }
  const one = await chat('周末不知道去哪', undefined, { profile })
  assert.ok(one.check.items.some((x) => x.raw === 'water' && x.kind === '偏好'))
  const two = await chat('', one.state, { action: { type: 'clear', key: 'goals', raw: 'water' }, profile })
  assert.ok(!two.effective.goals.includes('water'))
  const no = effective({ goals: ['art'], avoid: ['water'] }, profile.confirmed)
  assert.deepEqual(no.trip.goals, ['art'])
  const chosen = await chat('', two.state, {
    action: { type: 'set', patch: { origin: '国贸', goals: ['riverbank', 'water'], need: 'move' } },
    profile
  })
  assert.equal(chosen.state.focus, 'river')
  assert.ok(!chosen.effective.short)
  assert.equal(checklist(chosen.effective).items.find((x) => x.key === 'need').kind, '推测')
})
test('地理范围、预约和无结果时如实提示，不拼出未收录的地名', async () => {
  for (const q of ['这周末去上海', '我想去故宫', '去长城吧']) {
    const r = await chat(q)
    assert.match(r.body, /北京/)
    assert.equal(r.subject, undefined)
  }
  const booking = await chat('帮我订票')
  assert.match(booking.body, /官方/)
  const limited = await chat('从北邮出发，来回只有10分钟，找个河边坐坐')
  assert.equal(limited.kind, 'constraint')
})
test('合成用例全量回放，确认默认策略每轮最多一个问题且最多两次引导', async () => {
  assert.equal(report.selected, DEFAULT_POLICY)
  assert.equal(report.winner, DEFAULT_POLICY)
  assert.equal(report.scores.length, 7)
  for (const [rows, metrics] of [
    [personas, report.scores.find((x) => x.version === DEFAULT_POLICY)],
    [holdout, report.holdout]
  ]) {
    let hit = 0,
      total = 0
    for (const row of rows) {
      const p = persona(row),
        slots = new Set()
      let line = p.line,
        state,
        r
      for (let k = 0; k < 4; k++) {
        r = await chat(line, state)
        state = r.state
        assert.ok((r.body.match(/[?？]/g) || []).length <= 1, p.id)
        if (r.kind !== 'ask') break
        assert.ok(!slots.has(r.slot), p.id)
        slots.add(r.slot)
        line = p.answers[r.slot] || '你来定吧'
      }
      assert.ok(slots.size <= 2 && r.kind !== 'ask', p.id)
      total += slots.size
      if (p.picks.includes(r.kind === 'listen' ? 'listen' : state.focus)) hit++
    }
    assert.equal(hit, metrics.hit)
    assert.equal(Number((total / rows.length).toFixed(2)), metrics.avg)
  }
})
test('冷启动、个人反馈和探索只在入围策略间选择', () => {
  assert.equal(chooseStrategy(), DEFAULT_POLICY)
  assert.equal(chooseStrategy({ scenes: { n: 1, sum: 4 } }), 'scenes')
  assert.equal(chooseStrategy({ scenes: { n: 2, sum: 40 } }), 'gentle')
  assert.equal(chooseStrategy({ scenes: { n: 5, sum: 500 }, gentle: { n: 0, sum: 0 } }), 'gentle')
  assert.equal(chooseStrategy({ gentle: { n: 8, sum: 12 }, scenes: { n: 8, sum: 800 } }), 'scenes')
})
test('输入状态只接受地点目录和约束白名单，私人文本无法进入摘要', () => {
  const r = cleanState({
    city: '北京',
    history: '家庭住址',
    order: ['moon', 'moon', 'unknown'],
    trip: {
      origin: '宿舍房间号',
      phone: '18888888888',
      need: '未知',
      goals: ['photo', '违规', 'water'],
      duration: 2
    }
  })
  assert.deepEqual(r.order, ['moon'])
  assert.deepEqual(r.trip, { goals: ['photo', 'water'], avoid: [] })
  assert.doesNotMatch(JSON.stringify(r), /房间号|家庭住址|18888/)
  assert.match(redact('2027-01-04 去水边'), /2027-01-04/)
  assert.doesNotMatch(redact('邮箱 tester@example.org 电话13811112222'), /tester|13811/)
  assert.equal(cleanTrip({ date: '2026-02-30' }).date, undefined)
  const intent = localIntent('记住我喜欢看水，学号 202612345678', cleanState(), today)
  assert.ok(intent.privacy && !intent.memory.items.length)
})

test('选择安静陪伴后不再连续给选项，明确想出门时再恢复', async () => {
  const [open, silent, resume] = await sequence(
    '我好累，今天不想出门，只想聊一会儿',
    { type: 'listen' },
    { type: 'resume' }
  )
  assert.equal(open.kind, 'listen')
  assert.equal(silent.kind, 'listen')
  assert.deepEqual(silent.choices, [])
  assert.equal(silent.state.mode, 'listen')
  assert.equal(resume.state.mode, 'trip')
  assert.equal(resume.kind, 'recommend')
})
test('亲手确认的动机保留明确标记，改变意思后不沿用旧确认', async () => {
  const [a, b, c] = await sequence(
    { type: 'set', patch: { need: 'unwind', goals: ['green'], origin: '安定门' } },
    '为什么选这里',
    '不想安静了，想去热闹的老街'
  )
  for (const r of [a, b]) assert.equal(r.check.items.find((x) => x.key === 'need')?.kind, '明确')
  assert.notEqual(c.effective.need, 'unwind')
  assert.equal(c.state.confirmedNeed, null)
  assert.equal(cleanTrip({ noParks: true, park: true }).park, false)
  assert.equal(cleanTrip({ walkOnly: true }).near, true)
  assert.equal(cleanState({ trip: { need: 'rest' }, confirmedNeed: {} }).confirmedNeed, null)
})
