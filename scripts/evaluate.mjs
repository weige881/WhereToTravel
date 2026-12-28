import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dialogue } from '../server/dialogue.mjs'
import { SPOTS } from '../server/catalog.mjs'
import { VERSIONS, DEFAULT_POLICY } from '../server/policy.mjs'
import { processScore, sensitivity } from '../experiments/scoring.mjs'
import { personas, holdout, persona } from '../experiments/personas.mjs'

const round = (x) => Number(x.toFixed(2))
const mean = (xs) => round(xs.reduce((a, b) => a + b, 0) / xs.length)
const count = (a, b) => a.filter(b).length
export async function runCase(row, version) {
  const test = persona(row),
    turns = [],
    asked = []
  let state,
    result,
    line = test.line
  for (let step = 0; step < 6; step++) {
    const r = await dialogue({ text: line, version, state, today: '2026-12-26', provider: 'local' })
    state = r.state
    turns.push({ input: line, body: r.body, slot: r.slot, kind: r.kind })
    result = r
    if (r.kind !== 'ask') break
    asked.push(r.slot)
    line = test.answers[r.slot] || '你来定吧'
  }
  const id = result.kind === 'listen' ? 'listen' : state.focus
  const place = SPOTS.get(id),
    n = asked.length
  const excess = Math.max(0, n - test.limit)
  const duplicate = n - new Set(asked).size
  const multi = count(turns, (t) => (t.body.match(/？/g) || []).length > 1)
  const fit = Number(test.picks.includes(id))
  const matches = test.targets.filter(
    (k) => place && (k.startsWith('!') ? !place.tags.includes(k.slice(1)) : place.tags.includes(k))
  )
  const ratio = test.targets.length ? matches.length / test.targets.length : fit
  const process = processScore({ n, excess, duplicate, multi })
  const outcome = id ? round(60 * ratio + 40 * fit) : 0
  return {
    id: test.id,
    label: test.label,
    turns,
    asked,
    n,
    excess,
    duplicate,
    multi,
    fit,
    process,
    outcome,
    total: round((process * outcome) / 100),
    result: id || null,
    missed: test.targets.filter((t) => !matches.includes(t)),
    ideal: test.picks
  }
}
async function run(version, set) {
  const rows = []
  for (const r of set) rows.push(await runCase(r, version))
  const summary = {
    version,
    name: VERSIONS[version],
    count: rows.length,
    questions: rows.reduce((sum, row) => sum + row.n, 0),
    avg: mean(rows.map((x) => x.n)),
    excess: count(rows, (r) => r.excess),
    repeat: count(rows, (r) => r.duplicate),
    hit: count(rows, (r) => r.fit),
    exact: count(rows, (r) => r.outcome === 100),
    flow: mean(rows.map((r) => r.process)),
    outcome: mean(rows.map((r) => r.outcome)),
    total: mean(rows.map((r) => r.total))
  }
  console.log(
    version,
    summary.avg,
    summary.excess,
    summary.hit,
    summary.exact,
    summary.flow,
    summary.outcome,
    summary.total
  )
  return { summary, rows }
}
const all = []
for (const v of Object.keys(VERSIONS)) all.push(await run(v, personas))
// Keep every score visible. Screen on observed pressure across all personas,
// not on the names of the two versions that happened to pass last time.
const finals = all.filter((x) => x.rows.every((r) => !r.excess && !r.duplicate && !r.multi))
if (!finals.length) throw Error('没有问法通过低压力检查')
const eligible = finals.map((x) => x.summary.version)
const winner = finals.sort((a, b) => b.summary.total - a.summary.total)[0].summary.version
const check = await run(DEFAULT_POLICY, holdout)
const costs = sensitivity(all, DEFAULT_POLICY)
const report = {
  costs,
  title: '北京出行策略回放',
  date: '2026-12-28',
  selected: DEFAULT_POLICY,
  winner,
  eligible,
  variants: all,
  check
}
const out = fileURLToPath(new URL('../reports/strategy/', import.meta.url))
mkdirSync(out, { recursive: true })
writeFileSync(out + 'simulation.json', JSON.stringify(report, null, 2))
const examples = personas.map((row) => row[0])
const compact = {
  costs,
  nonHits: all
    .find((a) => a.summary.version === DEFAULT_POLICY)
    .rows.filter((r) => !r.fit)
    .map((r) => ({ id: r.id, result: r.result, ideal: r.ideal, missed: r.missed })),
  winner,
  eligible,
  selected: DEFAULT_POLICY,
  scores: all.map((v) => v.summary),
  holdout: check.summary,
  examples: examples.map((id) => ({
    id,
    versions: Object.fromEntries(all.map((v) => [v.summary.version, v.rows.find((r) => r.id === id)]))
  }))
}
writeFileSync(new URL('../data/experiment.json', import.meta.url), JSON.stringify(compact, null, 1))
for (const batch of [all.find((a) => a.summary.version === DEFAULT_POLICY), check]) {
  for (const r of batch.rows.filter((r) => r.outcome < 100 || r.excess))
    console.log(r.id, r.result, 'target', r.ideal.join('/'), 'missed', r.missed.join('/'), r.asked.join('/'))
}
