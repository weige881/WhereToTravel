// The independent blind panel and the command-line tool validate the same CSV.
export function makeSummary(ids, VERSIONS) {
  const schema = '配对编号,情境,顺序,策略,过程,结果,综合分'
  const average = (arr) => Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2))
  // Only accept the fixed-format, seven-column files exported by the blind-rating UI.
  // In particular, do not log, evaluate or copy any unknown text fields.
  return function summarize(texts) {
    const batches = new Map()
    let duplicate = 0
    for (const text of texts) {
      const lines = text
        .replace(/^\uFEFF/, '')
        .trim()
        .split(/\r?\n/)
      if (lines.shift() !== schema) throw Error('表头不符。请使用行遇实验室直接导出的 CSV。')
      const pairs = new Map()
      for (const line of lines) {
        const values = line.split(',')
        const [id, scenario, side, version, process, outcome, score] = values
        if (
          values.length !== 7 ||
          !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ||
          !ids.has(scenario) ||
          !['甲', '乙'].includes(side) ||
          !Object.hasOwn(VERSIONS, version) ||
          !/^[1-5]$/.test(process) ||
          !/^[1-5]$/.test(outcome) ||
          String(Number(process) * Number(outcome) * 4) !== score
        )
          throw Error('发现格式错误的评分，未计入任何一组。')
        if (!pairs.has(id)) pairs.set(id, [])
        pairs.get(id).push({ scenario, version, side, process: +process, outcome: +outcome, score: +score })
      }
      for (const [id, group] of pairs) {
        group.sort((a, b) => a.side.localeCompare(b.side, 'zh-CN'))
        if (
          group.length !== 2 ||
          group[0].side === group[1].side ||
          group[0].scenario !== group[1].scenario ||
          group[0].version === group[1].version
        )
          throw Error('评分没有形成同题、异策略的一对。')
        if (batches.has(id)) {
          if (JSON.stringify(group) !== JSON.stringify(batches.get(id)))
            throw Error('同一个配对编号存在不同分数，请核对文件。')
          duplicate++
        } else batches.set(id, group)
      }
    }
    const groups = new Map()
    for (const pair of batches.values()) {
      const [a, b] = pair.sort((a, b) => a.version.localeCompare(b.version))
      const k = a.version + '-' + b.version
      if (!groups.has(k)) groups.set(k, { a: [], b: [] })
      const r = groups.get(k)
      r.a.push(a)
      r.b.push(b)
    }
    const summary = []
    for (const { a, b } of groups.values()) {
      const diff = a.map((v, i) => v.score - b[i].score)
      for (const [i, xs] of [a, b].entries()) {
        const signed = diff.map((v) => (i ? -v : v))
        summary.push({
          策略: VERSIONS[xs[0].version],
          对照: VERSIONS[(i ? a : b)[0].version],
          配对数: xs.length,
          情境数: new Set(xs.map((p) => p.scenario)).size,
          过程均分: average(xs.map((x) => x.process)),
          结果均分: average(xs.map((x) => x.outcome)),
          综合均分: average(xs.map((x) => x.score)),
          配对分差: average(signed),
          胜: signed.filter((x) => x > 0).length,
          平: signed.filter((x) => x === 0).length,
          负: signed.filter((x) => x < 0).length
        })
      }
    }
    return { pairs: batches.size, duplicate, summary }
  }
}
