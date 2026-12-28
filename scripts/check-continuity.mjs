import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import previous from '../reports/strategy/continuity-2.1.json' with { type: 'json' }
import { runContinuity } from '../experiments/continuity.mjs'
const current = await runContinuity()
const questions = (r) => r.rows.map(({ id, group, lines, goals }) => ({ id, group, lines, goals }))
assert.deepEqual(questions(current), questions(previous), '追问对照的输入、分组或判据已变化')
writeFileSync(
  new URL('../reports/strategy/continuity.json', import.meta.url),
  JSON.stringify(current, null, 2) + '\n'
)
console.log(
  '多轮衔接回归（合成，含定向修复）',
  previous.passed + '/' + previous.count,
  '→',
  current.passed + '/' + current.count
)
for (const row of current.rows.filter((r) => r.misses.length)) console.error(row.id, row.misses.join(' / '))
if (current.passed !== current.count) process.exitCode = 1
