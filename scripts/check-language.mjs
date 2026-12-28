import { writeFileSync, mkdirSync } from 'node:fs'
import before from '../reports/strategy/language-before.json' with { type: 'json' }
import revised from '../reports/strategy/language-revised-30.json' with { type: 'json' }
import { runSuite } from '../experiments/run-conversations.mjs'
const report = await runSuite()
const folder = new URL('../reports/strategy/', import.meta.url)
mkdirSync(folder, { recursive: true })
writeFileSync(new URL('language.json', folder), JSON.stringify(report, null, 2) + '\n')
console.log('口语复核', report.passed + '/' + report.count, '地点数', report.places)
for (const r of report.rows.filter((r) => !r.pass))
  console.log(r.id, r.trace.at(-1).kind, r.checks.join(' / '))
const groups = [...new Set(before.rows.map((row) => row.group))]
if (before.places !== revised.places || before.count !== revised.count || report.count !== before.count)
  throw Error('样本版本不匹配')
for (let i = 0; i < before.count; i++) {
  const lines = (r) => JSON.stringify([r.id, r.group, r.expect, r.trace.map((t) => t.input)])
  if ([revised, report].some((r) => lines(r.rows[i]) !== lines(before.rows[i])))
    throw Error('口语题目发生变化，不能放入相同对照组')
}
const selection = ['S01', 'S03', 'S11', 'S14', 'S22', 'S30', 'S33', 'S34']
const counts = (suite, name) => suite.rows.filter((r) => r.group === name && r.pass).length
const comparison = {
  before: before.passed,
  after: revised.passed,
  count: before.count,
  places: before.places,
  current: report.passed,
  currentPlaces: report.places,
  groups: groups.map((name) => ({
    name,
    total: before.rows.filter((r) => r.group === name).length,
    before: counts(before, name),
    after: counts(revised, name),
    examples: before.rows
      .filter((r) => r.group === name && selection.includes(r.id))
      .map((r) => {
        const newRow = revised.rows.find((v) => v.id === r.id)
        return {
          id: r.id,
          goal: r.expect,
          lines: r.trace.map((t) => t.input),
          prompt: r.id === 'S22' ? r.trace[0].body : '',
          old: r.trace.at(-1).body,
          now: newRow.trace.at(-1).body
        }
      })
  }))
}
writeFileSync(new URL('../data/language.json', import.meta.url), JSON.stringify(comparison, null, 2) + '\n')
if (report.count !== report.passed) process.exitCode = 1
