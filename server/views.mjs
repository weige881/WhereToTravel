import { PLACES, SPOTS } from './catalog.mjs'

// A place tag such as "lake" need not describe the photograph. Only match
// visible subjects. The licensed view caption remains the source of truth.
const subjects = [
  [/河边|河岸|小河|河畔|河道|河水|运河/, ['moon', 'river', 'canal']],
  [/湖边|湖面|湖畔|湖水/, ['chaoyang', 'tuanjie', 'rending', 'xi', 'west', 'lake']],
  [/水边|水面|看水|亲水|有水|水岸|水景/, ['moon', 'river', 'chaoyang', 'tuanjie', 'lake', 'xi', 'shahe']],
  [/胡同|小巷|老街|街景|街道/, ['wudaoying', 'yang', 'qian', 'zone']],
  [/树荫|树下|树林|花草|绿色|草木|森林|大树/, ['hdpark', 'forest', 'ditan', 'bamboo']],
  [/建筑|古迹|历史|古老|文物/, ['heaven', 'gulou', 'architecture', 'stone', 'yuan']],
  [/书馆|看书|读书|阅读/, ['library']],
  [/展览|看展|艺术|美术馆/, ['art', 'stone', 'zone']],
  [/公园/, ['bamboo', 'ditan', 'chaoyang', 'hdpark', 'yuyuan', 'jingshan', 'tuanjie', 'forest']]
]
export function selectView(text, intent, before) {
  if (intent.nextPhoto) return before.photoQueue || []
  if (intent.positive.length) return intent.positive
  const theme = subjects.find(([regex]) => regex.test(text))
  const previous = /这里|这儿|那里|那儿|这处|那处|这个地方|那个地方|刚才那个/.test(text)
  if (!theme && previous && !before.focus) return []
  if (
    !theme &&
    before.focus &&
    !/换一?张|其他的|别的|别处/.test(text) &&
    (previous ||
      /^(?:给我|我想|来|能|想|只想|先|看|一|张|有没有|你|能不能|请){0,12}(?:照片|图片|实景|实拍|相片)[吗呀啊呢？?吧。]*$/.test(
        text
      ))
  )
    return [before.focus]
  if (
    !theme &&
    !previous &&
    /(?:公园|广场|大街|中心|博物馆|故宫|景区|学校|校区|北邮|动物园|寺庙|湖畔|地铁|公司|酒店|海边|老家|街区|上海|杭州|成都|天津|长城|国外|我家)/.test(
      text
    )
  )
    return []
  const ids = theme?.[1] || PLACES.map((p) => p.id)
  const except = [...before.avoidIds, ...intent.excluded]
  const avoid = [...before.trip.avoid, ...intent.remove].filter((t) => !intent.add.includes(t))
  const seen = new Set()
  return ids.filter((id) => {
    const p = SPOTS.get(id)
    if (!p || except.includes(id) || seen.has(p.photo.source)) return false
    if (intent.patch.area && p.area !== intent.patch.area) return false
    if (avoid.some((k) => p.tags.includes(k))) return false
    seen.add(p.photo.source)
    return true
  })
}
