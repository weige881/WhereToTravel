import { SPOTS } from './catalog.mjs'
import { agencyTopics } from './agency-text.mjs'

// Only a local question can carry over. In particular, a new place name
// never gives permission to contact a second organisation.
const repeatable = new Set([...agencyTopics, 'walkTime', 'crowd', 'reviews', 'scores', 'sources', 'photo'])

export function repeatQuestion(text, state, matches) {
  if (!state.focus || !repeatable.has(state.fact) || matches.length !== 1) return
  const { at, length } = matches[0]
  const before = text.slice(0, at).replace(/[，,]/g, '')
  const after = text.slice(at + length).replace(/[。！!~]/g, '')
  if (!/^(?:那|那么|还有|那如果是|如果是|如果换成|要是|要是换成|那换成|相比之下)?$/.test(before)) return
  // Requiring an elliptical question protects explicit choices such as "我想去小月河".
  if (/^(?:的呢|呢|哪|又如何|又怎么样|也一样吗|也是吗)[呀啊]?[？?]*$|^[？?]+$/.test(after)) return state.fact
}

// Resolve just one previous subject. Never keep raw chat or infer a mismatching
// river, park or lake from the current item.
export function previousSubject(text, state) {
  if (!repeatable.has(state.fact) || state.fact === 'photo' || !state.previousFocus) return
  const m = text.match(
    /^(?:还是|那就|先|再|请|帮我|那){0,3}(?:回到|回去看|返回|再看|换回|看回)(?:刚才|上一个|之前|前面)(?:的)?(?:那[个条座处片段家])?(河边|小河|河|河岸|湖|湖边|公园|地方|地点|去处)?[吧呢。？！!?]*$/
  )
  if (!m) return
  const p = SPOTS.get(state.previousFocus)
  if (!p || p.id === state.focus) return
  const name = m[1] || ''
  if (
    (name.includes('河') && !p.tags.includes('riverbank')) ||
    (name.includes('湖') && !p.tags.includes('lakeside')) ||
    (name === '公园' && !p.name.includes('公园'))
  )
    return null
  return p.id
}

// Interpret the scope of a refusal before parsing edits. In "别把亮马河加进去",
// neither "把…加进去" nor "别…" is a request to change a stop.
export function itineraryGuard(text, mentions) {
  let line = text
  for (const { at, length } of [...mentions].reverse())
    line = line.slice(0, at) + '这处' + line.slice(at + length)
  const parts = line.split(/[，,。！!?？、；;]/).filter(Boolean)
  const refusal =
    /(?:别|不用|不必|不要|不想|无需|禁止|不)(?:再|先|也|继续|给我|帮我|把|将|这处|这里|这一站|这站|这个地方|它|第[一二三四五六1-6]站|前两站|最后一站){0,6}(?:加(?!班|价|油|速|热)|添加|插入|放进|排进|删|移除|去掉|挪|对调|交换|调换|调序|改成|换成|替换|重排|重新排)/
  const unchanged =
    /(?:别|不用|不想|不要|不必|无需|不)(?:再|给我|帮我|先|重新|随便){0,3}(?:改[变动]?|调整|动|换)(?:我|的|原来|原|之前|刚才|刚刚|现有|这条|这份|当前|那条){0,4}(?:路线|行程|计划|安排|顺序|时间)/
  const original =
    /^(?:那|好|好的|就|我|咱们|我们|还是|先|请|给我|帮我){0,4}(?:按[照着]?|照着?|沿用|用|继续用|走|恢复|返回|回到|切回|换回|保留|维持|保持|接着|继续)?(?:原[来先本]?|之前|刚才|刚刚|最初|已有|现有)(?:的)?(?:那[条份个版]|这[条份个版])?(?:路线|行程|安排|计划|方案|线路)(?:就行|挺好|不变|来|走|继续|就好|为准|照旧|不动|[吧哦哈啊了])*$/u
  const restore = parts.some(
    (part) =>
      original.test(part) ||
      /^(?:那|就|还是|先)*(?:不改了|按原样|保留原样|不变了|还是原来那条|回到路线)[吧哈啊]*$/.test(part)
  )
  const declined = parts.some((part) => refusal.test(part) || unchanged.test(part))
  if (!declined && !restore) return
  // "看看紫竹院，别改行程" keeps the temporary pin. "按原路线" returns to the route.
  const requestedPin =
    /(?:看看|看一下|瞧瞧|查查|了解一下).{0,5}这处|这处(?:暂时|先|这次)?(?:先不|不|别)加/.test(line)
  return !restore && requestedPin && mentions.length === 1 ? 'map' : 'keepPlan'
}
