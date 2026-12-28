import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VERSIONS } from '../server/policy.mjs'
import { personas } from '../experiments/personas.mjs'

import { makeSummary } from '../experiments/ratings.mjs'
const ids = new Set(personas.map((row) => row[0]))
export const summarize = makeSummary(ids, VERSIONS)
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2)
  if (!names.length) console.log('用法  node scripts/score-blind.mjs 文件1.csv 文件2.csv')
  else
    try {
      const result = summarize(names.map((f) => readFileSync(f, 'utf8')))
      console.log('有效配对 ' + result.pairs + ' 组，跳过重复配对 ' + result.duplicate + ' 组。')
      console.table(result.summary)
      console.log('每组为一次同题配对评分。无法由此确认独立人数，不作显著性推断。')
    } catch (e) {
      console.error(e.code ? '无法读取输入文件，请检查路径和权限。' : e.message)
      process.exitCode = 1
    }
}
