import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { summarize } from '../scripts/score-blind.mjs'
const batch = (id = randomUUID()) =>
  '\uFEFF配对编号,情境,顺序,策略,过程,结果,综合分\r\n' +
  id +
  ',A01,甲,gentle,4,4,64\r\n' +
  id +
  ',A01,乙,scenes,5,4,80\r\n'
test('盲评按同一情境的两个版本配对，重复导出不重复计分', () => {
  const a = batch()
  const r = summarize([a, a, batch()])
  assert.deepEqual([r.pairs, r.duplicate], [2, 1])
  const w = r.summary.find((row) => row.综合均分 === 80)
  assert.equal(w.胜, 2)
  assert.equal(w.配对分差, 16)
})
test('拒绝只打一边、不同题、同一策略以及乘积分错误的记录', () => {
  const a = batch()
  for (const s of [
    a.split('\r\n').slice(0, -2).join('\n'),
    a.replace('A01', 'A02'),
    a.replace('scenes', 'gentle'),
    a.replace(',80', ',20')
  ])
    assert.throws(() => summarize([s]))
  assert.throws(() => summarize([a, a.replace('4,4,64', '5,4,80')]))
})

import sim from '../reports/strategy/simulation.json' with { type: 'json' }
import { processScore, sensitivity } from '../experiments/scoring.mjs'
test('成本试算重跑逐题评分，标准倍率复现原榜单，零倍率只看结果', () => {
  const r = sensitivity(sim.variants, sim.selected)
  assert.deepEqual(r, sim.costs)
  assert.equal(r.scales.length, 41)
  assert.equal(r.differences.length + r.ties, sim.variants[0].rows.length)
  assert.deepEqual(
    r.scales[0].scores,
    sim.variants.map((v) => v.summary.outcome)
  )
  assert.deepEqual(
    r.scales[20].scores,
    sim.variants.map((v) => v.summary.total)
  )
  for (let i = 1; i < r.scales.length; i++)
    for (let v = 0; v < sim.variants.length; v++) {
      const n = r.scales[i].scores[v]
      assert.ok(n >= 0 && n <= r.scales[i - 1].scores[v])
    }
  assert.equal(processScore({ n: 5, excess: 5, duplicate: 2, multi: 1 }, 2), 0)
  assert.throws(() => processScore({ n: 1 }, -1))
})

test('入围必须由实际压力判据决定，七种问法同题，不按名称指定赢家', () => {
  const eligible = sim.variants.filter((v) => v.rows.every((r) => !r.excess && !r.multi && !r.duplicate))
  assert.deepEqual(
    sim.eligible,
    eligible.map((v) => v.summary.version)
  )
  assert.deepEqual(sim.eligible, ['gentle', 'scenes'])
  assert.equal(sim.winner, eligible.sort((a, b) => b.summary.total - a.summary.total)[0].summary.version)
  assert.equal(sim.selected, sim.winner)
  for (const v of sim.variants)
    assert.deepEqual(
      v.rows.map((r) => r.turns[0].input),
      sim.variants[0].rows.map((r) => r.turns[0].input)
    )
})
