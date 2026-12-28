import test from 'node:test'
import assert from 'node:assert/strict'
import rail from '../data/rail.json' with { type: 'json' }
import { ORIGINS, PLACES, SPOTS } from '../server/catalog.mjs'
import { stationPath, railJourney, railGate, RAIL_INFO } from '../server/rail.mjs'
import { dialogue } from '../server/dialogue.mjs'
import { buildDay, editDay, transit, planDay } from '../server/planner.mjs'

const lines = new Map(rail.lines.map((l) => [l.name, { ...l, stops: l.stations.split(' ') }]))
const stations = new Set(Array.from(lines.values()).flatMap((l) => l.stops))
const labels = (p) => p.map((x) => x.line + ' ' + x.from + '→' + x.to)
const chat = async (...lines) => {
  let d
  for (const text of lines) d = await dialogue({ text, state: d?.state, today: '2026-12-26' })
  return d
}

test('站序核验，剔除暂不停车、未运营及未收录的区间，不制造换乘点', () => {
  assert.equal(stations.size, 407)
  assert.equal(RAIL_INFO.lines, 25)
  assert.equal(RAIL_INFO.stations, stations.size)
  for (const l of lines.values()) {
    assert.equal(l.stops.length, new Set(l.stops).size)
    assert.equal(l.minutes.length, l.stops.length - (l.loop ? 0 : 1))
    assert.ok(l.minutes.every((m) => Number.isInteger(m) && m >= 0 && m <= 7))
    assert.match(l.color, /^#[0-9A-F]{6}$/)
  }
  for (const p of PLACES) {
    assert.ok(stations.has(p.station), p.name)
    assert.equal(railGate(p.coord).station, p.station)
    assert.equal(new Set(p.tags).size, p.tags.length)
  }
  const durations = rail.lines.flatMap((l) => l.minutes)
  assert.equal(durations.length, 496)
  assert.equal(durations.filter(Boolean).length, 414)
  assert.ok(!lines.get('14号线').stops.includes('高家园'))
  assert.ok(!lines.get('17号线').stops.includes('广渠门外'))
  assert.equal(railGate(ORIGINS.八角游乐园), null)
  assert.equal(stationPath('八角游乐园', '复兴门'), null)
  assert.equal(stationPath('并不存在的车站', '复兴门'), null)
  assert.deepEqual(stationPath('西直门', '西直门'), [])
})

test('所有站名到所有目的站，逐段核对站序和换乘，少换乘与独立广度优先搜索一致', (t) => {
  let count = 0
  const adjacent = new Map([...stations].map((a) => [a, new Set()]))
  for (const l of lines.values()) for (const a of l.stops) for (const b of l.stops) adjacent.get(a).add(b)
  function validate(from, to, path) {
    let here = from,
      last
    const seen = new Set([from])
    for (const seg of path) {
      assert.equal(here, seg.from)
      assert.notEqual(last, seg.line)
      last = seg.line
      const l = lines.get(seg.line)
      const n = l.stops.length
      let i = l.stops.indexOf(here)
      let dir = 0,
        minutes = 0,
        missing = 0
      for (const x of seg.via) {
        assert.ok(!seen.has(x), '重复经过 ' + x)
        seen.add(x)
        const j = l.stops.indexOf(x)
        assert.ok(j >= 0 && i >= 0)
        const d = j - i
        const move = l.loop && Math.abs(d) === n - 1 ? -Math.sign(d) : d
        assert.equal(Math.abs(move), 1)
        assert.equal(dir || move, move)
        dir = move
        const span = l.minutes[dir > 0 ? i : j]
        if (!span) missing++
        minutes += span || (l.name === '西郊线' ? 5 : 3)
        i = j
      }
      assert.equal(seg.to, seg.via.at(-1))
      assert.equal(seg.minutes, minutes)
      assert.equal(seg.defaults, missing)
      assert.equal(
        seg.direction,
        l.loop ? '下一站 ' + seg.via[0] : (dir > 0 ? l.stops.at(-1) : l.stops[0]) + '方向'
      )
      here = seg.to
    }
    assert.equal(here, to)
  }
  const refs = new Set(PLACES.map((p) => p.station))
  for (const to of refs) {
    const rides = new Map([[to, 0]])
    const queue = [to]
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i]
      for (const x of adjacent.get(node))
        if (!rides.has(x)) {
          rides.set(x, rides.get(node) + 1)
          queue.push(x)
        }
    }
    assert.equal(rides.size, stations.size)
    for (const from of stations) {
      const normal = stationPath(from, to)
      const fewer = stationPath(from, to, true)
      assert.equal(fewer.length, rides.get(from))
      assert.ok(fewer.length <= normal.length)
      validate(from, to, normal)
      validate(from, to, fewer)
      validate(to, from, stationPath(to, from))
      count++
    }
  }
  assert.equal(count, stations.size * refs.size)
  t.diagnostic(count + ' 对出发站和目的站')
})

test('环线首尾、上下行、站外换乘提示，远端接驳不冒充估算全程', () => {
  for (const [a, b] of [
    ['积水潭', '西直门'],
    ['巴沟', '火器营'],
    ['西直门', '积水潭'],
    ['火器营', '巴沟']
  ]) {
    const [leg] = stationPath(a, b)
    assert.deepEqual(leg.via, [b])
    assert.equal(leg.direction, '下一站 ' + b)
  }
  const city = railJourney(ORIGINS.国贸, SPOTS.get('river').coord)
  assert.equal(city.stops, 5)
  assert.equal(city.changes, 0)
  assert.equal(city.segments[0].via[0], '金台夕照')
  const lake = railJourney(ORIGINS.海淀黄庄, SPOTS.get('lake').coord)
  assert.deepEqual(lake.outside, ['巴沟'])
  assert.ok(lake.transfer >= 16)
  const north = railJourney(ORIGINS.西土城, SPOTS.get('shahe').coord)
  assert.equal(north.needsConnection, true)
  assert.equal(north.minutes, null)
  const different = railJourney(ORIGINS.北邮西土城校区, SPOTS.get('ditan').coord, { fewChanges: true })
  assert.equal(different.from, '北太平庄')
  assert.equal(different.changes, 1)
  assert.ok(different.access > 0 && different.exit > 0)
  const explicit = railJourney(ORIGINS.蓟门桥, SPOTS.get('ditan').coord, { fewChanges: true })
  assert.equal(explicit.from, '蓟门桥')
})

test('问路线、补起点、问回程与几站，均跟随原地点，不产生新画像或行程', async () => {
  const a = await chat('想去亮马河', '怎么去')
  assert.equal(a.fact, 'transit')
  assert.equal(a.rail, undefined)
  const b = await chat('想去亮马河', '怎么去', '国贸')
  assert.equal(b.kind, 'answer')
  assert.equal(b.subject, 'river')
  assert.equal(b.rail.from, '国贸')
  assert.deepEqual(b.memory.items, [])
  const c = await chat('想去亮马河', '怎么去', '国贸', '回程怎么坐')
  assert.equal(c.rail.to, '国贸')
  assert.equal(c.rail.from, '亮马桥')
  assert.equal(c.reverse, true)
  const d = await chat('从国贸出发坐地铁去亮马河，几站？')
  assert.equal(d.rail.stops, 5)
  assert.match(d.body, /5 站/)
  for (const s of [
    '从五道口去北海公园怎么坐地铁',
    '五道口去北海，能不换乘吗',
    '从五道口出发直达北海公园吗',
    '从五道口出发去北海公园，地铁路线'
  ]) {
    const r = await chat(s)
    assert.equal(r.kind, 'answer', s)
    assert.equal(r.rail.changes, 2, s)
    assert.equal(r.rail.stops, 6)
    assert.equal(r.plan, undefined)
    if (/直达|不换乘/.test(s)) assert.match(r.body, /没找到直达/)
    assert.deepEqual(labels(r.rail.segments), [
      '13号线 五道口→西直门',
      '4号线大兴线 西直门→平安里',
      '6号线 平安里→北海北'
    ])
  }
  const bad = await chat('从八角游乐园去北海怎么走')
  assert.equal(bad.rail, undefined)
  assert.match(bad.body, /没有完整/)
})

test('限制交通方式时重算，明确不坐地铁保留当前地点，未确认不改行程', async () => {
  const n = await chat('我在北邮沙河校区想去小月河', '怎么去', '不想坐地铁')
  assert.equal(n.subject, 'moon')
  assert.equal(n.rail, undefined)
  assert.equal(n.effective.noRail, true)
  const a = await chat('我在国贸，想去地铁直达的水边，别问了')
  assert.equal(a.kind, 'recommend')
  assert.match(a.body, /直达/)
  assert.equal(a.effective.directRail, true)
  for (const id of a.state.recommendations) {
    assert.equal(railJourney(ORIGINS.国贸, SPOTS.get(id).coord, a.effective).changes, 0)
  }
  const limit = await chat('我在五道口，半小时车程内看看水')
  assert.equal(limit.kind, 'recommend')
  assert.equal(limit.subject, 'moon')
  const ride = railJourney(ORIGINS.五道口, SPOTS.get('moon').coord)
  assert.equal(ride.inTrain, 8)
  assert.equal(ride.minutes, 30)
  const b = await chat('我在五道口，25分钟车程内看看水')
  assert.equal(b.kind, 'constraint')
  assert.match(b.choices[0], /放宽到/)
  const c = await chat('我在五道口，25分钟车程内看看水', b.choices[0])
  assert.equal(c.effective.travelLimit, 30)
  assert.equal(c.kind, 'recommend')
  assert.ok(!transit(ORIGINS.西单, SPOTS.get('river').coord, { noRail: true }).rail)
  assert.ok(!transit(ORIGINS.西单, SPOTS.get('river').coord, { walkOnly: true }).rail)
  assert.ok(!planDay('xicheng', { origin: '五道口', directRail: true }, ['beihai']).ok)
})

test('路线预留按两端步行、进出站、车内和换乘合算，改序后全程重新核算', async () => {
  const t = { origin: '国贸', round: true, start: 540, duration: 690 }
  const plan = planDay(null, t, ['river', 'beihai'])
  assert.equal(plan.ok, true)
  const moved = editDay(null, t, { type: 'swap', id: 'river', other: 'beihai' }, plan.order, {})
  assert.ok(moved.ok)
  assert.notEqual(plan.rows[0].rail.to, moved.rows[0].rail.to)
  for (const p of [plan, moved]) {
    const transfers = p.rows.filter((r) => r.rail)
    assert.equal(transfers.length, 3)
    assert.equal(transfers.at(-1).rail.to, t.origin)
    for (const r of transfers) {
      const x = r.rail
      assert.equal(x.minutes, Math.ceil((x.access + x.exit + x.inTrain + x.transfer + x.boarding) / 5) * 5)
      assert.equal(r.end - r.start, x.minutes)
    }
  }
  const s = await chat('周末从北邮出发，带父母看水，安排一天')
  const r = await dialogue({ text: '从五道口坐地铁去北海怎么走', state: s.state, today: '2026-12-26' })
  assert.deepEqual(s.state.order, r.state.order)
  assert.equal(s.state.trip.origin, r.state.trip.origin)
  assert.equal(r.rail.from, '五道口')
  assert.equal(buildDay(t, 'river', { only: true }).rows[0].rail.changes, 0)
})
