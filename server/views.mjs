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
// Only interpret terse replies as navigation while a real photograph is open.
// Do not treat photography as a request to display an image or override a refusal.
export function galleryAction(text, state) {
  if (state.fact !== 'photo' || !state.focus) return
  const s = text
    .replace(/[，,。！!?？~～]/g, '')
    .replace(/(?:谢谢你?|行吗|好吗|可以吗|好不好|[吧呢呀嘛吗啊啦哈哦])+$/, '')
  if (
    /^(?:我|今天|暂时|先|还是|咱们|能不能|就|那|请){0,4}(?:别|不要|不想|不用|不|停止)(?:再|继续|给我|多){0,3}(?:看|给|换|发|显示|发给我|给我看|给我发)(?:图片?|照片|这些|别的|下一张|风景|了)*$/.test(
      s
    ) ||
    /^(?:就|先)?(?:看到这里|到这儿|够了|看够了|看完了|先不看了)$/.test(s)
  )
    return 'stop'

  const question = s
    .replace(/^(?:请问|那我想问|想知道|我想知道|告诉我|请告诉我)/, '')
    .replace(
      /^(?:刚才这|刚才那|这|那)?(?:一?张)?(?:照片|图[片中]?|相片|个地方|风景|画面)?(?:里|上|中|儿|边)?(?:拍的|的)?/,
      ''
    )
  if (
    /^(?:是|在|是[在从]|拍于|拍自|拍摄于)?(?:哪[里儿]?|哪[个一]?(?:地方|条河|个公园|片水域)|什么地方|什么位置|什么公园)(?:拍摄的?|拍的?|照的|拍出来的|的照片)?$/.test(
      question
    )
  )
    return 'where'
  if (
    /^(?:是由?|由)?(?:谁拍的|谁拍摄的|谁的作品|出自哪里|来自哪里|版权|许可|作者|来源|出处|原图)(?:是什么|是谁|在哪|在哪里|在哪儿|怎么写|归谁)?$/.test(
      question
    )
  )
    return 'credit'

  const request = s.replace(
    /^(?:好[的啊]?|再|那就|另外|也|想|请|我想|能不能|能|可不可以|可以|麻烦|帮我|给我){1,5}/,
    ''
  )
  if (
    /^(?:还是|看看|回到|换回|返回|换成|看|回去看){0,3}(?:上一?张|前一?张|刚才那张)(?:图|照片|图片)?$/.test(
      request
    )
  )
    return 'previous'
  if (
    /^(?:下[一1]?张|其[他它]的|别的|还有|还有没有|有别的|有其[他它]的|还有别的|看看别的|看看其[他它]的|换个看看|换一张看看)$/.test(
      request
    ) ||
    /^(?:换|来|看|给我?|发给我|发我?|看看|看下|还有|有没有|展示|给我看|给我发|接着看|继续看)?(?:另外|另|下|其他的?|别的)?[一1]?张(?:照片|图片|图|实景|实拍|风景|看看)?$/.test(
      request
    )
  )
    return 'next'
}

// "小月河的照片呢" and "河边照片有吗" name a subject but omit a verb.
export function asksForView(text, matches) {
  const subject =
    matches.length === 1
      ? text.slice(0, matches[0].at) + '景物' + text.slice(matches[0].at + matches[0].length)
      : text
  return /^(?:那|有|给我|我想要|想要|能看看|想看看|请发|我想看|来|发我|可以看|能看|看){0,3}(?:一?张)?(?:景物|公园|河边|河岸|小河|湖边|水边|街景|胡同|这里|这边|那边|那里|这儿|那儿|景物河边)(?:的)?(?:实景|实拍|风景)?(?:照片|图片|实拍|实景|相片)(?:有吗|有么|有没有|可以吗|呢|吗|哪|呀|[。？?！!])*$/u.test(
    subject
  )
}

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
