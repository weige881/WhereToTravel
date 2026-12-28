import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLACES, SPOTS } from '../server/catalog.mjs'
import snapshots from '../data/review-snapshots.json' with { type: 'json' }
import { dialogue } from '../server/dialogue.mjs'
import labels from '../data/agency-labels.json' with { type: 'json' }
import { agencyTopics, queries, samples } from '../server/agency-text.mjs'

const chat = (text, state, profile) => dialogue({ text, state, profile, today: '2026-12-28' })

test('每一条游客评分都和对象范围、独立平台、评价数量、原页、资料时间绑定', () => {
  assert.equal(PLACES.length, 38)
  assert.deepEqual(
    [...Object.keys(snapshots.rows), ...Object.keys(snapshots.unavailable)].sort(),
    PLACES.map((x) => x.id).sort()
  )
  const counts = [0, 0, 0]
  for (const { reviews: r, id } of PLACES) {
    assert.match(r.checked, /^\d{4}-\d{2}-\d{2}$/)
    const providers = new Set()
    assert.ok(r.scores.length <= 2, id)
    counts[r.scores.length]++
    if (!r.scores.length) {
      assert.ok(r.reason.length >= 12, id)
      continue
    }
    assert.ok(r.scope, id)
    for (const s of r.scores) {
      const u = new URL(s.url)
      assert.equal(u.protocol, 'https:')
      assert.ok(s.score > 0 && s.score <= 5 && Number.isFinite(s.score))
      assert.ok(Number.isSafeInteger(s.count) && s.count > 0)
      assert.ok(['older', 'earlier', 'recent'].includes(s.vintage))
      assert.ok(['trip', 'advisor'].includes(s.provider))
      assert.match(u.hostname, s.provider === 'advisor' ? /\.tripadvisor\.com$/ : /\.(trip|ctrip)\.com$/)
      assert.ok(!providers.has(s.provider))
      providers.add(s.provider)
    }
  }
  assert.deepEqual(counts, [9, 10, 19])
})

test('问评分优先看偏好的平台，也看得到另一平台的分数，不改写原始顺序或偏好', async () => {
  const profile = { weights: { advisor: 2, trip: 0.8 } }
  const q = await chat('紫竹院公园评分如何', undefined, profile)
  assert.equal(q.fact, 'scores')
  assert.match(q.body, /Tripadvisor 4\.3 分（111 条）.+Trip\.com 4\.7 分（844 条）/)
  assert.doesNotMatch(q.body, /平均分|综合得分/)
  assert.equal(q.helpTopic, undefined)
  assert.deepEqual(q.memory.items, [])
  assert.equal(SPOTS.get('bamboo').reviews.scores[0].provider, 'trip')
  const q2 = await chat('口碑怎么样', q.state)
  assert.equal(q2.fact, 'reviews')
  assert.match(q2.body, /个别游客/)
  assert.equal(q2.subject, q.subject)
  const q3 = await chat('鲁迅故居几分')
  assert.match(q3.body, /6 条.+点评数量少/)
})

test('不能拿公园、景区、游船评分替代具体河段，票价分歧必须保留两方', async () => {
  for (const name of ['小月河', '亮马河', '南长河']) {
    const a = await chat(name + '评分多少')
    assert.equal(a.fact, 'scores', name)
    assert.equal(a.body, snapshots.unavailable[a.subject])
    assert.doesNotMatch(a.body, /\d\.\d 分/)
  }
  const cost = await chat('双秀公园收费吗')
  assert.equal(cost.helpTopic, 'cost')
  const q = await chat('出处是什么', cost.state)
  assert.match(q.body, /收费.+两角.+免费.+公示/)
  assert.equal(q.helpTopic, undefined)
  assert.equal(
    new Set(
      SPOTS.get('shuang')
        .sources.filter((s) => s.label.includes('收费') || s.relation.startsWith('票价'))
        .map((s) => s.url)
    ).size,
    3
  )
  const transit = await chat('从五道口到北海要几分钟')
  assert.equal(transit.fact, 'transit')
  assert.ok(transit.rail)
  assert.equal(transit.helpTopic, undefined)
})

test('收到一个地点或停问信号不会主动转接，无障碍、宠物、停车等追问保留自己的主题', async () => {
  for (const matrix of [queries, samples, labels])
    assert.deepEqual([...agencyTopics].sort(), Object.keys(matrix).sort())
  const q = await chat('我好累')
  assert.equal(q.consult, undefined)
  const rest = await chat('真的不想再被问问题了', q.state)
  assert.equal(rest.kind, 'listen')
  assert.equal(rest.choices.length, 0)
  assert.equal(rest.helpTopic, undefined)
  const base = await chat('想去紫竹院公园')
  assert.equal(base.helpTopic, undefined)
  for (const [text, topic] of [
    ['无障碍入口在哪', 'access'],
    ['能带小狗吗', 'pets'],
    ['这里的猫可以进去吗', 'pets'],
    ['停车费多少钱', 'parking'],
    ['附近车位好找吗', 'parking'],
    ['有行李寄存柜吗', 'storage'],
    ['手机能充电吗', 'charging'],
    ['最近的厕所在哪里', 'rest'],
    ['最近有活动吗', 'event'],
    ['周一开门吗', 'hours']
  ]) {
    const a = await chat(text, base.state)
    assert.equal(a.helpTopic, topic, text)
    assert.equal(a.consult, undefined)
    assert.deepEqual(a.memory.items, [])
    const b = await chat('帮我问下文旅局', a.state)
    assert.equal(b.consult?.topic, topic, text)
    assert.equal(b.consult.place, base.subject)
    assert.equal(b.consult.city, base.state.city)
  }
})

test('问题在前，地点在后，记住这一次需要核对的事项；换话题不会继承待确认的转接', async () => {
  const a = await chat('可以带狗吗')
  assert.equal(a.consult, undefined)
  const b = await chat('紫竹院公园', a.state)
  assert.equal(b.helpTopic, 'pets')
  assert.equal(b.consult, undefined)
  const c = await chat('想让文旅局帮我核对寄存')
  assert.equal(c.consult, undefined)
  assert.equal((await chat('紫竹院公园', c.state)).consult.topic, 'storage')
  assert.equal((await chat('紫竹院几点关门', c.state)).consult, undefined)
  assert.equal((await chat('算了不问文旅局', c.state)).consult, undefined)
  const d = await chat('两个平台的评分是多少')
  assert.equal((await chat('紫竹院公园', d.state)).fact, 'scores')
})

test('明确拒绝后停止提议，保留当地信息问答；只有重新提出文旅咨询才恢复预览', async () => {
  const a = await chat('问问海淀区文旅局紫竹院公园是否能带狗')
  for (const text of [
    '别把问题转给文旅局',
    '先不问',
    '不用帮我问文旅局了',
    '别发出去',
    '不要转发',
    '取消咨询'
  ]) {
    const b = await chat(text, a.state)
    assert.equal(b.state.decline, true, text)
    assert.equal(b.consult, undefined, text)
    assert.equal(b.helpTopic, undefined)
    assert.deepEqual(b.choices, [])
    const c = await chat('停车场在哪', b.state)
    assert.equal(c.fact, 'parking')
    assert.equal(c.helpTopic, undefined)
    assert.equal(c.consult, undefined)
    const d = await chat('现在想问一下文旅局', c.state)
    assert.equal(d.consult.topic, 'parking')
    assert.equal(d.state.decline, false)
  }
  const muted = await chat('紫竹院能带狗吗', undefined, { blocked: ['haidian'] })
  assert.equal(muted.helpTopic, undefined)
})
