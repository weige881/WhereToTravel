import test from 'node:test'
import assert from 'node:assert/strict'
import { dialogue } from '../server/dialogue.mjs'
import { ORIGINS, SPOTS, distance } from '../server/catalog.mjs'
import { transit } from '../server/planner.mjs'
import { runSuite } from '../experiments/run-conversations.mjs'
import comparison from '../data/language.json' with { type: 'json' }
import snapshot from '../reports/strategy/language.json' with { type: 'json' }

async function run(...lines) {
  let d
  for (const text of lines)
    d = await dialogue({ state: d?.state, text, provider: 'local', today: '2026-12-26' })
  return d
}
test('口语复核可复现，固定的前后版本使用同一批句子', async () => {
  let next = JSON.parse(JSON.stringify(await runSuite()))
  assert.deepEqual(next, snapshot)
  assert.equal(next.passed, next.count)
  assert.equal(next.passed, comparison.current)
  assert.equal(next.places, comparison.currentPlaces)
  assert.equal(
    comparison.groups.reduce((s, g) => s + g.before, 0),
    comparison.before
  )
  assert.equal(
    comparison.groups.reduce((s, g) => s + g.after, 0),
    comparison.after
  )
})
test('只想停下时不发任何卡片或追问，明确想出门仍然可以恢复', async () => {
  for (const line of ['好累，什么都不想干', '啥都不想做', '今天一点都不想动了', '别跟我说话了']) {
    const d = await run('我好累', line)
    assert.equal(d.kind, 'listen', line)
    assert.deepEqual(d.choices, [], line)
    assert.equal(d.subject, undefined)
    assert.doesNotMatch(d.body, /去看看|想去|[？?]/)
  }
  const r = await run('我好累', '好累，什么都不想干', '现在想去北邮旁边的小河边透口气')
  assert.equal(r.kind, 'recommend')
})
test('限制单程步行的几种说法，不能用去回路程或游玩时长代替', async () => {
  for (const [line, minutes] of [
    ['只能走10分钟', 10],
    ['走路最多一刻钟', 15],
    ['走十五分钟能到的', 15],
    ['走过去不超过十分钟', 10],
    ['步行5分钟内能到吗', 5],
    ['只想走三分钟以内', 3],
    ['最多走半小时', 30]
  ]) {
    const d = await run('北邮沙河校区出发，想找个小河边，' + line + '，直接给一个')
    assert.equal(d.effective.walkOnly, true, line)
    assert.equal(d.effective.travelLimit, minutes, line)
    assert.equal(d.effective.duration, undefined, line)
    assert.equal(d.kind, 'constraint', line)
    assert.ok(!d.subject && !d.plan)
  }
  const r = await run('从北邮西土城校区出发，走二十五分钟内能到的，想在河边待一小时')
  assert.equal(r.effective.duration, 60)
  assert.equal(r.effective.travelLimit, 25)
  assert.equal(r.kind, 'recommend')
  assert(
    r.state.recommendations.every(
      (id) => transit(ORIGINS[r.effective.origin], SPOTS.get(id).coord, r.effective).minutes <= 25
    )
  )
  const a = await run('我想在河边慢慢走四十分钟')
  assert.equal(a.effective.duration, 40)
  assert.equal(a.effective.travelLimit, undefined)
})
test('半径按米和小数公里约束，明确说不看距离可以解除', async () => {
  for (const line of ['500米内', '方圆五百米', '半径0.5公里', '半公里以内', '最多500米']) {
    const d = await run('从北邮沙河校区找个水边，' + line + '，别问了')
    assert.equal(d.effective.radius, 0.5, line)
    assert.equal(d.kind, 'constraint', line)
  }
  const d = await run('北邮西土城校区出发，一千米内去河边坐一会儿')
  assert.equal(d.effective.radius, 1)
  assert.equal(d.subject, 'moon')
  assert(
    d.state.recommendations.every((id) => distance(ORIGINS[d.effective.origin], SPOTS.get(id).coord) <= 1)
  )
  const r = await run('北邮沙河校区出发，500米内想看水，直接给我推荐', '不考虑距离，看看别处')
  assert.equal(r.effective.radius, undefined)
  assert.equal(r.kind, 'recommend')
})
test('拒绝起点和要求近距离同时出现时，尊重两项约束', async () => {
  const a = await run('帮我找个步行十五分钟内能到的水边')
  assert.equal(a.slot, 'origin')
  const b = await run('帮我找个步行十五分钟内能到的水边', '不想说位置，别问了')
  assert(!b.subject && !b.plan && !b.state.recommendations.length)
  assert.equal(b.kind, 'constraint')
  assert.doesNotMatch(b.body, /？/)
})
test('否定的是公园类别，不把带有修饰语的拒绝当成同意或聊天叫停', async () => {
  for (const line of [
    '别再给我推荐公园了',
    '不要总给我推荐公园',
    '不想再去公园了',
    '别带我去公园',
    '公园就不考虑了'
  ]) {
    const d = await run('出去走走，' + line + '，你帮我挑一个')
    assert.equal(d.effective.noParks, true, line)
    assert.equal(d.kind, 'recommend')
    assert(d.state.recommendations.every((id) => !/公园|园·|圆明园/.test(SPOTS.get(id).name)))
  }
  const r = await run('我想出去，别再给我推荐公园了，给自己找个地方发呆', '改主意了，公园也可以')
  assert(!r.effective.noParks)
  assert(!(await run('我去公园也行，不一定非要去公园')).effective.noParks)
})
test('问具体去处收费与筛选免费的地方是两种意图', async () => {
  for (const line of [
    '双秀公园不是免费的吗',
    '双秀公园免费吗',
    '双秀公园要不要门票？',
    '双秀公园要钱吗',
    '双秀公园免票不'
  ]) {
    const d = await run(line)
    assert.equal(d.kind, 'answer', line)
    assert.equal(d.fact, 'cost')
    assert.match(d.body, /0.2|两角/)
    assert.match(d.body, /分歧|不同说法|也有|不一致/)
    assert(!d.effective.free && d.effective.budget == null)
  }
  let d = await run('想去免费公园坐一会儿，北邮西土城校区出发，不用问')
  assert(d.effective.free)
  assert(d.state.recommendations.every((id) => !SPOTS.get(id).cost))
})
test('怎么走优先给出到达建议，步行时间单独回答', async () => {
  const r = await run('从西土城到人定湖怎么走')
  assert.equal(r.fact, 'transit')
  assert.match(r.body, /安德里北街/)
  const a = await run('从西土城走到人定湖要多久')
  assert.equal(a.fact, 'walkTime')
  assert.match(a.body, /步行/)
})
test('地点类别和问法选项需要符合已经拒绝的内容', async () => {
  for (const line of [
    '不想去水边，想出去转转',
    '别推荐水边，我不知道去哪儿',
    '我今天不想看水，只想放松一下'
  ]) {
    const d = await run(line)
    if (d.kind === 'ask') assert.doesNotMatch([d.body, ...d.choices].join(' '), /河岸|岸边|水声|河边|水边/)
    for (const id of d.state.recommendations) assert(!SPOTS.get(id).tags.includes('water'))
  }
})
