export const TOPICS = {
  cost: '票务与收费',
  transit: '到达与交通',
  story: '历史与故事',
  rest: '歇脚与设施',
  access: '无障碍入口和少台阶走法',
  hours: '开放时段与临时闭馆',
  event: '临时活动与交通管控',
  pets: '宠物入园与限制',
  parking: '停车与落客',
  storage: '行李寄存',
  charging: '手机充电'
}
export const queries = {
  pets: '允许携带宠物进入哪些区域？有哪些牵引要求或禁入时段，请指明可核对的规定。',
  parking: '附近允许停车和临时落客的位置在哪里，如何核对停车收费和临时管制？',
  storage: '附近有没有行李寄存点，如何确认开放时段、可寄存尺寸和费用？',
  charging: '有供游客给手机充电的服务点吗？如何确认位置、时段及费用？',
  cost: '这里有哪几类门票或收费项目，应从哪里核对最新票价和减免条件？',
  transit: '有哪些公共交通到达方式，怎么查询开放入口和临时绕行提示？',
  story: '这里有什么历史故事，哪里可以查到原始资料？',
  rest: '游客可以在哪里坐下歇脚，最近的公共卫生间和饮水点如何查找？',
  access: '有哪些无障碍入口或少台阶的通行方式？',
  hours: '近期开放时间和临时闭馆安排如何确认？',
  event: '近期有无活动或临时交通管控，应查哪个公告？'
}
export const samples = {
  pets: '请先查看管理方的入园须知，确认禁入范围和牵引要求。不同园区可能有不同规定。',
  parking: '请查管理方公布的停车场和临时落客区信息，空位、收费及管制以当日现场提示为准。',
  storage: '请向游客服务中心核对行李寄存服务及尺寸限制。未确认前请勿把行李留在入口。',
  charging: '请在现场导览或服务台确认手机充电服务及计费方式。',
  cost: '请在管理方的购票或入园须知中核对当天票价、优惠证件和独立收费项目。普通入场和活动票可能分开。',
  transit: '请在北京市交通出行服务渠道查看换乘方案，并以管理方当天公布的开放入口为准。',
  story: '可以在当地文旅部门公布的历史街区和公园资料中查看沿革。具体年代、掌故请以现场说明牌和档案为准。',
  rest: '请在入口导览图上查看公共卫生间和服务站位置。长椅和饮水设施的可用情况需要现场确认。',
  access: '建议先向现场服务中心确认无障碍入口、电梯和轮椅借用情况。当天若有围挡，请按现场引导绕行。',
  hours: '请在出发当天核对场馆公告和最后入场时间。遇到临时闭馆，可请平台替换这一站。',
  event: '活动期间可能分流。出发前请查当地交管和场馆发布的通告，优先考虑公共交通。'
}

// Resolve a single, fixed topic locally. The original text is never the hand-off payload.
export const agencyTopics = Object.keys(TOPICS)
export function consultationTopic(s) {
  if (/停车|车位|泊车|落客|充电桩|开车.*停|车停哪/.test(s)) return 'parking'
  if (/寄存|存包|存行李|存柜|储物柜|行李柜|放行李/.test(s)) return 'storage'
  if (
    /宠物|遛[狗犬猫]|带(?:只|着|小|上|一只|我家|家里|自家|的){0,5}[狗猫犬]|[猫狗犬].{0,4}(?:进园|进馆|能进|让进|可以进|进去)/.test(
      s
    )
  )
    return 'pets'
  if (/充电|充电宝/.test(s)) return 'charging'
  if (/无障碍|轮椅|电梯|少台阶|入口怎么|台阶多|推车|坡道/.test(s)) return 'access'
  if (/儿童票|学生票|老人票|票价|票务|门票|收费|价格|多少钱|免费|买票/.test(s)) return 'cost'
  if (/活动|管制|管控|封路|施工|人流|客流|限行|人多/.test(s)) return 'event'
  if (/座位|椅子|有座|卫生间|厕所|饮水|歇脚|能坐|有长椅|有地方坐|洗手间|设施/.test(s)) return 'rest'
  if (/开放|预约|开馆|开门|关门|几点|闭园|闭馆|临时关闭|入园|入馆/.test(s)) return 'hours'
  if (/公共交通|怎么去|怎么走|地铁|公交|交通路线|入口|出口|换乘|打车/.test(s)) return 'transit'
  if (/历史|故事|典故|文化|来历|介绍|过去的事/.test(s)) return 'story'
}

export function relatedTopic(fact) {
  if (agencyTopics.includes(fact)) return fact
  if (fact === 'crowd') return 'event'
  if (fact === 'walkTime' || fact === 'map') return 'transit'
}

// Suggestions are only for unresolved questions. Even a suggested topic
// cannot mint a consent ticket; the user first has to choose to ask.
export function offerTopic(p, fact, blocked, declined) {
  if (declined || blocked?.includes(p.area)) return
  if (fact === 'cost' && !p.sources.some((s) => s.relation === '票价说法不同')) return
  if (
    ['hours', 'access', 'rest', 'pets', 'parking', 'storage', 'charging', 'cost', 'event', 'crowd'].includes(
      fact
    )
  )
    return relatedTopic(fact)
}
