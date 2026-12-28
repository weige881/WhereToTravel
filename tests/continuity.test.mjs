import test from 'node:test'
import assert from 'node:assert/strict'
import { dialogue } from '../server/dialogue.mjs'
import { SPOTS } from '../server/catalog.mjs'
import { runContinuity } from '../experiments/continuity.mjs'
import prior from '../reports/strategy/continuity-2.1.json' with { type: 'json' }

const run = async (...lines) => {
  let out
  for (const text of lines) out = await dialogue({ text, state: out?.state, today: '2026-12-26' })
  return out
}

test('同题多轮回归，固定 2.1 的失败样例和通过判据，不混入独立留出集', async () => {
  const now = await runContinuity()
  const inputs = (report) => report.rows.map(({ id, group, lines, goals }) => [id, group, lines, goals])
  assert.deepEqual(inputs(now), inputs(prior))
  assert.equal(now.count, 30)
  assert.equal(prior.passed, 12)
  assert.deepEqual(
    now.rows.filter((r) => r.misses.length).map((r) => r.id),
    []
  )
})

test('倾听、收尾与知识查询不生成候选画像，也不把不想说话理解成同意调用模型', async () => {
  let n = 0
  const ai = {
    ask: async () => {
      n++
      throw Error('unexpected')
    }
  }
  const a = await run('从北邮去小月河')
  for (const text of [
    '我只是想找个人说几句话',
    '有没有人能理解我',
    '不想聊了',
    '我不想说话',
    '好吧',
    '这里能带孩子去吗，有台阶吗',
    '这里有座位吗'
  ]) {
    const b = await dialogue({ text, state: a.state, ai, provider: 'bupt' })
    assert.deepEqual(b.memory.items, [], text)
    assert.equal(b.state.focus, a.state.focus, text)
    assert.ok(['pause', 'listen', 'answer'].includes(b.kind), text)
  }
  assert.equal(n, 0)
  const r = await run('我好累', '我说不清，只想有人陪我一会儿', '嗯', '有没有安静又能喝杯咖啡的地方')
  assert.equal(r.kind, 'recommend')
  assert.ok(r.effective.goals.includes('food'))
  assert.ok(!r.effective.goals.includes('talk'))
})

test('拒绝说话时不推景点，主动寻求独处去处仍然能得到地点', async () => {
  for (const t of [
    '能陪我去小河边坐会儿吗，我不想说话',
    '我只想在外面坐着，不想开口',
    '我想出去，不过不想讲话，我就想晒会儿太阳'
  ]) {
    const d = await run('我好累', t)
    assert.ok(['ask', 'recommend'].includes(d.kind), t)
  }
  const a = await run('期末被同学说了，我现在想一个人去个没什么人的河边')
  assert.equal(a.effective.party, 'solo')
  const b = await run('我想去有点人流的地方走走，别太挤')
  assert.ok(b.effective.crowd && b.effective.goals.includes('lively'))
  assert.ok(SPOTS.get(b.subject).crowd < 3)
  const c = await run('我不想社交，但想看人来人往')
  assert.equal(c.effective.need, 'energy')
  assert.ok(SPOTS.get(c.subject).tags.includes('lively'))
})

test('时间词与数量词分开处理，晚上不把九点当作默认七点', async () => {
  for (const [s, start, end] of [
    ['今晚九点想去公园看灯', 1260],
    ['明晚八点到十点想出去走走', 1200, 1320],
    ['今天晚上八点左右去看夜景', 1200],
    ['明早八点想去公园散步', 480],
    ['明天中午十二点半去水边', 750],
    ['下午一点半到三点，带父母去树下坐坐', 810, 900]
  ]) {
    const x = await run(s)
    assert.equal(x.effective.start, start, s)
    assert.equal(x.effective.end, end, s)
  }
  assert.equal((await run('找一个安静一点的地方')).effective.start, undefined)
  assert.equal((await run('今晚九点想去公园看灯')).kind, 'constraint')
})

test('先保留单程边界，接受一键放宽后再筛，半小时也行不覆盖游玩时长', async () => {
  for (const s of [
    '从北邮走路五分钟内能到的河边',
    '从国贸出发单程15分钟内看水',
    '国贸出发，十分钟内能走到的安静公园'
  ]) {
    const a = await run(s)
    assert.equal(a.kind, 'constraint', s)
    assert.match(a.choices[0], /放宽到/)
    const b = await run(s, a.choices[0])
    assert.equal(b.kind, 'recommend', s)
    assert.ok(b.effective.travelLimit > a.effective.travelLimit)
    assert.equal(b.effective.walkOnly, a.effective.walkOnly)
    assert.equal(b.effective.origin, a.effective.origin)
  }
  const a = await run('北邮出发玩两小时，步行五分钟内到', '半小时也可以')
  assert.equal(a.effective.duration, 120)
  assert.equal(a.effective.travelLimit, 30)
  const b = await run('从北邮步行十五分钟内到', '我只有半小时')
  assert.equal(b.effective.duration, 30)
  assert.equal(b.effective.travelLimit, 15)
})

test('天气、同行、地貌修正不产生隐含的错误条件', async () => {
  const shade = await run('我怕晒，找个有遮阴的小公园', '北邮西土城')
  assert.ok(!shade.effective.rain)
  assert.ok(SPOTS.get(shade.subject).tags.includes('green'))
  assert.match(SPOTS.get(shade.subject).name, /公园/)
  const a = await run('想找个公园，我不想看见水')
  assert.ok(a.effective.avoid.includes('water'))
  assert.ok(a.state.recommendations.every((id) => !SPOTS.get(id).tags.includes('water')))
  const b = await run('想看看水，别给我推荐河边和湖边')
  assert.ok(b.effective.avoid.includes('water') && !b.effective.goals.includes('water'))
})
