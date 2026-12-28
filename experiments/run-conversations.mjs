import { dialogue } from '../server/dialogue.mjs'
import { PLACES, SPOTS, distance, ORIGINS } from '../server/catalog.mjs'
import { samples } from './conversations.mjs'
export const date = '2026-12-26'
export async function runConversation(sample) {
  let state
  const trace = []
  const checks = []
  const slots = []
  const want = (ok, n) => {
    if (!ok) checks.push(n)
  }
  let result, prior
  for (const input of sample.lines) {
    prior = state
    result = await dialogue({ text: input, state, provider: 'local', today: date })
    state = result.state
    trace.push({
      input,
      kind: result.kind,
      slot: result.slot,
      body: result.body,
      focus: state.focus,
      order: state.order
    })
    if (result.kind === 'ask') slots.push(result.slot)
    want((result.body.match(/[?？]/g) || []).length <= 1, '单轮出现多个问题')
  }
  want(slots.length <= 2, '主动引导超过两次')
  want(slots.length === new Set(slots).size, '重复追问同一项')
  const { kind, slot, body, subject, choices, effective: t } = result,
    p = SPOTS.get(subject || state.focus)
  const c = sample.check
  want(c.kind.split('|').includes(kind), '未执行预期动作')
  if (c.echo) want(new RegExp(c.echo).test(body), '缺少必要的回应或说明')
  if (c.notSlot) want(c.notSlot !== slot, '重新询问已知动机')
  if (c.quiet) want(!choices.length && !subject && !body.includes('？'), '未停止推送')
  if (c.one) want(state.recommendations.length === 1, '未缩减为一个建议')
  if (c.noSubject) want(!subject, '指向没有明确选中的地点')
  if (c.fromList) want(subject && subject === prior.recommendations[c.fromList - 1], '未正确引用候选序号')
  if (c.samePlan)
    want(prior.order.length && JSON.stringify(prior.order) === JSON.stringify(state.order), '未保留原计划')
  if (c.area) want(p?.area === c.area, '区域不符')
  if (c.cost !== undefined) want(p?.cost === c.cost, '门票条件不符')
  if (c.notPlace) want(p?.id !== c.notPlace, '没有换掉原地点')
  if (c.avoidPark) want(!/公园|园·|圆明园/.test(p?.name || ''), '仍在推荐公园')
  if (c.maxCrowd) want(p?.crowd <= c.maxCrowd, '人群风险过高')
  for (const [k, v] of Object.entries(c.fields || {})) want(t[k] === v, '字段 ' + k + ' 不符')
  for (const k of c.absent || []) want(t[k] == null, '擅自推断 ' + k)
  for (const k of c.withoutTrue || []) want(t[k] !== true, '擅自开启 ' + k)
  for (const k of c.goals || []) want(t.goals.includes(k), '缺少目标 ' + k)
  for (const k of c.avoid || []) want(t.avoid.includes(k), '漏掉否定 ' + k)
  for (const k of c.tags || [])
    want(p && (k.startsWith('!') ? !p.tags.includes(k.slice(1)) : p.tags.includes(k)), '地点标签不符 ' + k)
  if (c.noFarther && kind === 'recommend') {
    const o = ORIGINS[prior.trip.origin],
      prev = SPOTS.get(prior.focus)
    want(
      o &&
        prev &&
        p &&
        (distance(o, p.coord) < distance(o, prev.coord) || /更远|更近的|还要走|仍要|没有更近/.test(body)),
      '替代地点更远且未说明'
    )
  }
  return { id: sample.id, group: sample.group, expect: sample.expect, trace, pass: !checks.length, checks }
}
export async function runSuite() {
  const rows = []
  for (const s of samples) rows.push(await runConversation(s))
  return { date, places: PLACES.length, count: rows.length, passed: rows.filter((r) => r.pass).length, rows }
}
