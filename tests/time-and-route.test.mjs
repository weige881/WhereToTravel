import test from 'node:test'
import assert from 'node:assert/strict'
import { dialogue } from '../server/dialogue.mjs'

const today = '2026-12-28'
const at = (minuteOfDay, text, state, action) => dialogue({ text, state, today, minuteOfDay, action })
test('现在从某站出发和现在就走都按北京分钟向后留余量，不从过去开始', async () => {
  for (const s of [
    '现在从五道口出发去北海，排个行程',
    '现在就走，安排两小时在海淀放空',
    '刚下班好累，只想现在去北邮旁边的河边坐一坐'
  ]) {
    const a = await at(10 * 60 + 1, s)
    assert.equal(a.effective.start, 605, s)
    assert.equal(a.effective.date, today)
    if (a.plan) assert.ok(a.plan.start >= 605)
    const b = await at(21 * 60 + 2, s)
    assert.equal(b.kind, 'constraint', s)
    assert.equal(b.effective.start, 1265)
    assert.equal(b.plan, undefined)
  }
})
test('现在的情绪和别人的昨日经历不推断成马上出发，未来意图不被当前时刻覆盖', async () => {
  for (const text of ['我现在太累了，能陪我说说话吗', '我现在感觉心里很乱', '今天连续站了六个小时，好累']) {
    const d = await at(1380, text)
    assert.equal(d.effective.start, undefined)
    assert.equal(d.effective.duration, undefined)
  }
  const morning = await at(1380, '明天上午九点到十一点想去北海')
  assert.equal(morning.effective.date, '2026-12-29')
  assert.equal(morning.plan.start, 540)
  assert.ok(morning.plan.end <= 660)
})
test('晚间跨短句的返程不能落到上午，深夜无可用地点不追问', async () => {
  const a = await at(1050, '今晚从五道口去北海，11点前回来')
  assert.equal(a.effective.start, 1140)
  assert.equal(a.effective.end, 1380)
  assert.equal(a.effective.round, true)
  const b = await at(1050, '今晚十一点半出发去公园散步')
  assert.equal(b.kind, 'constraint')
  assert.equal(b.effective.start, 1410)
  assert.equal(b.question, undefined)
  assert.equal(b.plan, undefined)
})
test('出发倒计时、单程限制、停留时长各自独立，跨日按次日处理', async () => {
  const a = await at(570, '半小时后出发，想在北邮附近逛两个小时，帮我安排')
  assert.equal(a.effective.start, 600)
  assert.equal(a.effective.duration, 120)
  const b = await at(1424, '半小时后出发，走路二十分钟内想在北邮河边坐一会儿')
  assert.equal(b.effective.date, '2026-12-29')
  assert.equal(b.effective.start, 15)
  assert.equal(b.effective.travelLimit, 20)
  assert.equal(b.effective.duration, undefined)
  assert.equal(b.kind, 'constraint')
  assert.match(b.body, /时段/)
})
test('已错过指定时间先停下，选择改到明天同一时间才改日期，不能把同一时间听成一点', async () => {
  const a = await at(1023, '今天下午三点从北邮出发，去小月河坐坐，安排路线')
  assert.equal(a.kind, 'constraint')
  assert.match(a.body, /17:03.*15:00/)
  assert.equal(a.effective.date, today)
  assert.equal(a.effective.start, 900)
  const b = await at(
    1023,
    a.choices.find((x) => x.includes('明天')),
    a.state
  )
  assert.equal(b.effective.date, '2026-12-29')
  assert.equal(b.plan.start, 900)
  assert.equal(b.plan.order[0], 'moon')
  const end = await at(1220, '今天晚上八点前回宿舍，帮我安排行程')
  assert.equal(end.kind, 'constraint')
  assert.equal(end.effective.end, 1200)
  assert.ok(!end.choices.some((s) => s.includes('现在就出发')))
  const past = await at(1220, '2026-12-25从五道口出发，安排一天')
  assert.equal(past.kind, 'constraint')
  assert.match(past.body, /2026-12-25/)
})
test('地图预览、详情、直接说地名与否定加站都保留原路线，用户确认才能追加', async () => {
  const day = await at(660, '周末从北邮出发，带爸妈轻松玩一整天，想去水边，排条路线')
  assert.ok(day.plan && !day.plan.order.includes('bamboo'))
  for (const [s, action] of [
    ['紫竹院公园在哪'],
    ['紫竹院公园'],
    ['看看紫竹院'],
    ['先去看看紫竹院，别动原行程'],
    ['紫竹院公园评分如何'],
    ['紫竹院先不加进行程'],
    ['', { type: 'ask', id: 'bamboo', question: 'map' }],
    ['', { type: 'choose', id: 'bamboo' }]
  ]) {
    const p = await at(660, s, day.state, action)
    assert.equal(p.kind, 'answer', s)
    assert.equal(p.state.focus, 'bamboo', s)
    assert.deepEqual(p.state.order, day.plan.order, s)
    assert.deepEqual(p.state.changes, day.state.changes)
    assert.deepEqual(p.effective, day.effective)
    assert.equal(p.plan, undefined)
    const added = await at(660, '把这里也加进去', p.state)
    assert.deepEqual(added.plan.order, day.plan.order.concat('bamboo'))
  }
})
test('超时的预览地点加不进去仍保留上次可行时间与站序', async () => {
  const original = await at(480, '下午一点到晚上七点，只去北海公园，安排路线')
  const preview = await at(480, '看看景山公园', original.state)
  const add = await at(480, '把这个加进行程', preview.state)
  assert.equal(add.kind, 'constraint')
  assert.deepEqual(add.state.order, original.plan.order)
  assert.deepEqual(add.state.trip, original.state.trip)
  assert.match(add.body, /原来/)
})
