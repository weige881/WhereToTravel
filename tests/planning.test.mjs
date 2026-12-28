import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { ROOT } from '../server/config.mjs'
import {
  CITIES,
  MAP,
  WIDE,
  PLACES,
  SPOTS,
  ORIGINS,
  distance,
  sortedSources,
  referenceScore
} from '../server/catalog.mjs'
import { buildDay, planDay, editDay, ranked, transit, conflict } from '../server/planner.mjs'
import { cleanTrip } from '../server/understand.mjs'
import { dialogue } from '../server/dialogue.mjs'
async function trip(...messages) {
  let result = [],
    state
  for (const text of messages) {
    const r = await dialogue({ text, state, today: '2026-12-26' })
    result.push(r)
    state = r.state
  }
  return result
}
test('北京 5 区 38 处，地点、坐标、图片许可与多源摘记完整可追溯', () => {
  assert.equal(CITIES.length, 5)
  assert.equal(SPOTS.size, 38)
  assert.equal(PLACES.length, SPOTS.size)
  assert.ok(Object.keys(ORIGINS).length >= 300)
  for (const city of CITIES) assert.ok(city.places.every((p) => p.area === city.id) && city.places.length)
  const atlas = (map, p) => {
    const [lon, lat] = p.coord
    const z = 2 ** map.z
    const u = ((lon / 360 + 0.5) * z - map.x) / map.n
    const v = (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * z - map.y) / map.n
    assert.ok(u > 0 && u < 1 && v > 0 && v < 1, p.name)
  }
  const unique = new Set()
  for (const p of PLACES) {
    assert.ok(!unique.has(p.name))
    unique.add(p.name)
    assert.ok(p.start + p.min <= p.end && p.min <= p.stay && p.cost >= 0)
    assert.ok(p.title && p.tip && p.how && p.risk && p.view)
    assert.ok(ORIGINS[p.station], p.station)
    assert.ok(
      p.photo.artist &&
        p.photo.license &&
        p.photo.title &&
        p.photo.source.startsWith('https://commons.wikimedia.org/')
    )
    assert.equal(
      readFileSync(resolve(ROOT, 'public/images/' + p.id + '.webp')).toString('ascii', 8, 12),
      'WEBP'
    )
    atlas(WIDE, p)
    if (p.id !== 'shahe') atlas(MAP, p)
    assert.ok(p.sources.length >= 2)
    assert.ok(p.sources.some((s) => s.provider === 'official'))
    assert.ok(p.sources.some((s) => ['advisor', 'trip'].includes(s.provider)))
    for (const s of p.sources) {
      assert.equal(new URL(s.url).protocol, 'https:')
      assert.ok(s.label && s.note && s.relation)
    }
  }
  for (const f of ['jing', 'jingwide']) assert.ok(existsSync(resolve(ROOT, 'public/maps/' + f + '.webp')))
})
test('只改变主观来源的优先顺序，原始出处、反例和硬限制都要保留', () => {
  const place = SPOTS.get('moon'),
    weights = { advisor: 1.35, official: 1, trip: 0.85 }
  const ordered = sortedSources(place, weights)
  assert.equal(ordered[0].provider, 'advisor')
  assert.equal(place.sources[0].provider, 'official')
  assert.deepEqual(new Set(ordered), new Set(place.sources))
  assert.ok(referenceScore(place, weights) > 0)
  const inside = ranked({ rain: true }, { weights })
  assert.ok(inside.length && inside.every((item) => SPOTS.get(item.id).tags.includes('indoor')))
})
function verify(plan, t) {
  assert.ok(plan.ok)
  assert.equal(plan.order.length, new Set(plan.order).size)
  assert.ok(plan.order.length >= 1 && plan.order.length <= 6)
  assert.equal(plan.end - plan.start, plan.total)
  assert.ok(plan.end <= plan.until && plan.end <= 1439)
  if (t.end != null) assert.ok(plan.end <= t.end)
  if (t.duration) assert.ok(plan.total <= t.duration)
  if (t.budget != null) assert.ok(plan.cost <= t.budget)
  if (t.free) assert.equal(plan.cost, 0)
  let at = plan.start,
    cost = 0,
    ride = 0,
    meals = 0,
    stops = []
  for (const r of plan.rows) {
    assert.ok(r.minutes > 0)
    assert.equal(r.start, at)
    assert.equal(r.end - r.start, r.minutes)
    at = r.end
    assert.ok(['stop', 'pause', 'meal', 'transfer'].includes(r.kind))
    if (r.kind === 'transfer') {
      ride += r.cost
      assert.ok(r.km >= 0)
      continue
    }
    if (r.kind === 'meal') {
      meals++
      continue
    }
    if (r.kind !== 'stop') continue
    const p = SPOTS.get(r.id)
    assert.ok(p)
    if (t.steps) assert.ok(!p.tags.includes('stairs'))
    if (t.rain) assert.ok(p.tags.includes('indoor'))
    if (t.outside) assert.ok(!p.tags.includes('indoor'))
    if (t.date === '2026-12-28') assert.ok(!p.tags.includes('mon'))
    if (t.crowd) assert.ok(p.crowd < 3)
    if (t.area) assert.equal(p.area, t.area)
    assert.ok(r.start >= p.start && r.end <= p.end && r.minutes >= p.min)
    assert.equal(r.cost, p.cost)
    stops.push(r.id)
    cost += r.cost
  }
  assert.equal(at, plan.end)
  assert.deepEqual(stops, plan.order)
  assert.equal(cost, plan.cost)
  assert.equal(plan.ride, ride)
  assert.ok(meals <= 1)
  assert.equal(plan.meal, meals * 30)
  if (t.round && t.origin) {
    assert.equal(plan.rows.at(-1).kind, 'transfer')
    assert.match(plan.rows.at(-1).label, /回到/)
  }
  if (t.origin) {
    const a = plan.rows[0]
    assert.equal(a.kind, 'transfer')
    if (t.travelLimit) assert.ok(a.minutes <= t.travelLimit)
  }
  const recreated = planDay(null, t, plan.order, plan.changes)
  assert.deepEqual(recreated.rows, plan.rows)
}
test('5,472 种指定首站、时间、日期、同行方式与门票预算组合，逐段验算', (t) => {
  let pass = 0,
    blocked = 0
  for (const p of PLACES)
    for (const date of ['2026-12-26', '2026-12-28', '2027-01-12'])
      for (const mode of [
        {},
        { party: 'family', steps: true, round: true, origin: '北邮西土城校区' },
        { party: 'kids', crowd: true, short: true, origin: p.station }
      ])
        for (const [start, duration] of [
          [480, 90],
          [570, 460],
          [840, 180],
          [1080, 150]
        ])
          for (const budget of [0, 15, 40, 100]) {
            const pref = { date, ...mode, start, duration, budget }
            const a = buildDay(pref, p.id)
            if (!a.ok) {
              assert.ok(a.error && !a.order.length && !a.rows.length)
              blocked++
              continue
            }
            assert.equal(a.order[0], p.id)
            verify(a, pref)
            pass++
          }
  assert.equal(pass + blocked, PLACES.length * 3 * 3 * 4 * 4)
  assert.ok(pass > 500 && blocked > 500)
  t.diagnostic(pass + ' 组可行，' + blocked + ' 组被拒绝')
})
test('排序、行程和往返约束一致，步行、地铁估时有区别，超范围不假装很近', () => {
  const a = ORIGINS.北邮西土城校区,
    b = SPOTS.get('moon').coord
  assert.ok(distance(a, b) < 1)
  assert.equal(transit(a, b).mode, '步行')
  assert.notEqual(transit(a, b, { short: true }).mode, '步行')
  for (const area of CITIES) {
    for (const opts of [
      { area: area.id, steps: true, round: true, duration: 180 },
      { rain: true },
      { near: true, travelLimit: 30 },
      { radius: 2 },
      { crowd: true, walkOnly: true, short: true }
    ]) {
      const t = cleanTrip({ ...opts, origin: area.places[0].station })
      const source = ranked(t)
      for (const { id } of source) {
        assert.equal(conflict(SPOTS.get(id), t), '')
        const p = buildDay(t, id, { only: true })
        assert.ok(p.ok, id + ' ' + p.error)
        verify(p, t)
      }
    }
  }
  assert.ok(ranked({ origin: '北邮沙河校区', walkOnly: true, near: true, travelLimit: 5 }).length === 0)
})
test('同一日不同限制的通勤、停留、预算不能相互覆盖', async () => {
  const [r] = await trip('周末从北邮出发，半天，步行十五分钟内，给个安排')
  assert.equal(r.effective.travelLimit, 15)
  assert.equal(r.effective.duration, 210)
  assert.ok(r.effective.walkOnly)
  verify(r.plan, r.effective)
  const [p] = await trip('从北邮出发，我有2个小时，单程最多15分钟，北邮附近，想去看水，帮我安排')
  assert.equal(p.effective.duration, 120)
  assert.equal(p.effective.travelLimit, 15)
  const [money] = await trip('早上九点从西直门出发，带朋友游北京，下午四点要回学校，一日游，人均预算八十块')
  assert.equal(money.effective.start, 540)
  assert.equal(money.effective.end, 960)
  assert.equal(money.effective.budget, 80)
  assert.equal(money.effective.round, true)
  verify(money.plan, money.effective)
})
test('中文总价换算人均，日期跨年，中文点钟与明确日期均生效', async () => {
  const [base, v] = await trip('我陪爸妈在北京慢慢逛，三人共 ¥540，别爬楼梯', '1月2日安排一天，下午三点要走')
  assert.equal(base.effective.people, 3)
  assert.equal(base.effective.budget, 180)
  assert.equal(base.effective.steps, true)
  assert.equal(v.effective.date, '2027-01-02')
  assert.equal(v.effective.end, 900)
  assert.equal(v.effective.start, undefined)
  verify(v.plan, v.effective)
  const [s] = await trip('2027年1月3日北京一日游，上午9点半到16点')
  assert.equal(s.effective.date, '2027-01-03')
  assert.deepEqual([s.effective.start, s.effective.end], [570, 960])
})
test('火车与航班提前预留，不声称算入机场换乘，手动改截止时间清掉旧班次', async () => {
  const [r, earlier] = await trip('一日游，下午四点的高铁，从北邮出发', '改为下午两点半前结束')
  assert.equal(r.effective.departureAt, 960)
  assert.equal(r.effective.end, 900)
  assert.ok(r.plan.warnings.some((m) => m.includes('未计入')))
  assert.equal(earlier.effective.end, 870)
  assert.ok(!earlier.effective.departureAt)
  const [air] = await trip('明天一日游，晚上7点飞机')
  assert.deepEqual([air.effective.departureAt, air.effective.end], [1140, 1020])
  assert.ok(air.plan.end <= 1020)
})
test('指令中的多项改动作用在眼前这版清单，任意一项失败保留原样', async () => {
  const [first, second] = await trip('陪爸妈北京一日游', '把第二站换到最后，再删掉第一站')
  assert.ok(first.plan.order.length === 3)
  const [a, b, c] = first.plan.order
  assert.deepEqual(second.plan.order, [c, b])
  const send = (text) => dialogue({ text, state: first.state, today: '2026-12-26' })
  const updated = await send('第一站多留半小时，第二站停留一小时')
  assert.equal(updated.plan.changes[a], first.plan.rows.find((r) => r.id === a).minutes + 30)
  assert.equal(updated.plan.changes[b], 60)
  for (const invalid of [
    '删除第一站，接着删除第二站，再删掉第三站',
    '把第二站移到最后，再删除第五站',
    '去掉第九站',
    '去掉第一站，第二站多留十小时',
    '去掉第一站，第二站换成没收录的店'
  ]) {
    const res = await send(invalid)
    assert.equal(res.kind, 'constraint', invalid)
    assert.deepEqual(res.state.order, first.state.order)
    assert.deepEqual(res.state.changes, first.state.changes)
  }
})
test('改序、交换、移除、添加、替换和停留时长都重新排时，拒绝重复点位与无效标识', () => {
  const t = { duration: 500, start: 540 }
  const ids = ['moon', 'bamboo', 'library']
  const attempt = (op) => editDay('haidian', t, op, ids, {})
  for (const [op, want] of [
    [{ type: 'reorder', order: ['library', 'moon', 'bamboo'] }, ['library', 'moon', 'bamboo']],
    [{ type: 'swap', id: 'moon', other: 'library' }, ['library', 'bamboo', 'moon']],
    [{ type: 'move', id: 'moon', index: 2 }, ['bamboo', 'library', 'moon']],
    [{ type: 'remove', id: 'bamboo' }, ['moon', 'library']],
    [{ type: 'append', id: 'west' }, [...ids, 'west']],
    [{ type: 'replace', old: 'bamboo', id: 'west' }, ['moon', 'west', 'library']],
    [{ type: 'duration', id: 'moon', minutes: 35 }, ids]
  ]) {
    const p = attempt(op)
    assert.deepEqual(p.order, want, p.error)
    verify(p, t)
  }
  assert.deepEqual(ids, ['moon', 'bamboo', 'library'])
  for (const op of [
    { type: 'reorder', order: ['moon', 'moon', 'library'] },
    { type: 'remove', id: 'x' },
    { type: 'append', id: 'moon' },
    { type: 'duration', id: 'moon', minutes: 600 },
    { type: 'replace', old: 'library', id: 'void' },
    { type: 'sequence', operations: [] }
  ]) {
    assert.equal(attempt(op).ok, false)
  }
})
test('时间窗过短、明显超预算、周一闭馆和重复站点无效，跨区不被静默接受', () => {
  for (const [args, list] of [
    [{ start: 720, end: 710 }, ['moon']],
    [{ budget: 5 }, ['lake']],
    [{ date: '2026-12-28' }, ['art']],
    [{}, ['moon', 'moon']],
    [{ area: 'haidian' }, ['river']],
    [{ round: true, duration: 30, origin: '北邮西土城校区' }, ['lake']],
    [{ rain: true }, ['west']],
    [{ steps: true }, ['jingshan']]
  ]) {
    const plan = planDay(null, args, list)
    assert.ok(!plan.ok && plan.error)
  }
})
