import agencyLabels from '../data/agency-labels.json'

export type Dict = Record<string, string>
export type Source = { provider: string; relation: string; url: string; label: string; note: string }
export type VisitorRating = {
  provider: 'advisor' | 'trip'
  score: number
  count: number
  vintage: 'recent' | 'earlier' | 'older'
  url: string
}
export type Place = {
  reviews: { checked: string; scope?: string; reason?: string; scores: VisitorRating[] }
  id: string
  name: string
  area: string
  coord: [number, number]
  station: string
  min: number
  stay: number
  cost: number
  start: number
  end: number
  crowd: number
  tags: string[]
  aliases: string[]
  title: string
  tip: string
  how: string
  risk: string
  view: string
  sources: Source[]
  photo: { title: string; artist: string; source: string; terms: string; license: string }
}
export type City = {
  id: string
  name: string
  places: Place[]
  wide?: City['map']
  map: {
    z: number
    x: number
    y: number
    n: number
    km: number
    center: number[]
    labels: [string, number, number, number][]
  }
}
export type Trip = {
  goals: string[]
  avoid: string[]
  origin?: string
  area?: string
  party?: string
  people?: number
  pace?: string
  need?: string
  date?: string
  duration?: number
  budget?: number
  start?: number
  end?: number
  departureAt?: number
  radius?: number
  travelLimit?: number
  short?: boolean
  steps?: boolean
  rain?: boolean
  round?: boolean
  one?: boolean
  noParks?: boolean
  park?: boolean
  walkOnly?: boolean
  fewChanges?: boolean
  directRail?: boolean
  noRail?: boolean
  crowd?: boolean
  free?: boolean
  near?: boolean
  tired?: boolean
  localOnly?: boolean
  outside?: boolean
}
export type State = {
  decline?: boolean
  trip: Trip
  order: string[]
  changes: Record<string, number>
  city?: string
  focus?: string
  recommendations: string[]
  turn: number
  mode: 'trip' | 'listen'
  asked: string[]
  next?: string
  guesses: string[]
  strategy: string
}
export type RailJourney = {
  segments: {
    line: string
    color: string
    from: string
    to: string
    via: string[]
    direction: string
    minutes: number
  }[]
  from: string
  to: string
  firstKm: number
  lastKm: number
  changes: number
  stops: number
  access: number
  exit: number
  transfer: number
  boarding: number
  inTrain: number
  defaults: number
  minutes: number | null
  needsConnection: boolean
  outside: string[]
  fewer: boolean
  checked: string
}
export type Row = {
  rail?: RailJourney
  kind: 'stop' | 'meal' | 'transfer' | 'pause'
  id?: string
  label: string
  minutes: number
  start: number
  end: number
  mode?: string
  km?: number
  cost?: number
}
export type Plan = {
  ok: boolean
  order: string[]
  rows: Row[]
  start: number
  end: number
  total: number
  km: number
  ride: number
  meal: number
  cost: number
  warnings: string[]
  error?: string
}
export type Journey = { id: string; created: string; state: State }
export type Score = { n: number; sum: number }
export type Profile = {
  confirmed: string[]
  pending: string[]
  rejected: string[]
  blocked: string[]
  favorites: string[]
  preferred: string[]
  auto: boolean
  stats: Record<string, Score>
  weights: Record<string, number>
  nextStrategy: string
}
export type User = { name: string; role: 'personal' | 'studio' | 'partner'; id: string }
export type Account = { user: User | null; profile: Profile; journeys: Journey[] }
export type Model = { name: string; id: string; model: string; effort?: string }
export type Bootstrap = Account & {
  areas: Dict
  tags: Dict
  needs: Dict
  flags: Dict
  memories: Dict
  goals: Dict
  parties: Dict
  paces: Dict
  places: Place[]
  map: City['map']
  wide: City['map']
  origins: Record<string, [number, number]>
  originTips: string[]
  checkedOn: string
  info: {
    providers: Model[]
    defaultProvider: string
    realAgency: boolean
    limit: number
    webSearch: boolean
  }
  offline?: boolean
}
export type Weather = {
  day: string
  high: number
  low: number
  rain: number
  label: string
  url: string
  fetched: string
}
export type Consult = {
  validForMs?: number
  validUntil?: number
  city: string
  disabled?: boolean
  token: string
  name: string
  topic: string
  question: string
  demo: boolean
}
export type AgentReply = {
  answer: string
  demo: boolean
  ms: number
  city: string
  name: string
  cancelled?: boolean
}
export type Memory = { items: string[]; action: string; explicit: boolean; changed?: string[] }
export type Check = {
  items: { key: string; slot: string; value: string; raw: string; kind: string }[]
  missing?: string
}
export type Note = {
  provider: string
  model?: string
  tool?: string
  tokens?: number
  ms?: number
  reason?: string
  usedVoice?: boolean
  usedQuestion?: boolean
}
export type ResponseBody = {
  state: State
  effective: Trip
  body: string
  choices: string[]
  kind: string
  check: Check
  memory: Memory
  meta: Note
  plan?: Plan
  matches?: string[]
  leadOnly?: boolean
  previewOnly?: boolean
  slot?: string
  subject?: string
  fact?: string
  gallery?: { index: number; total: number }
  helpTopic?: string
  rail?: RailJourney
  reverse?: boolean
  profile?: Profile
  consent?: Consult
  ballot?: string
}
export type Turn = ResponseBody & { id: string; input: string; reply?: AgentReply; rated?: number }
export type Action = {
  type: string
  id?: string
  only?: boolean
  question?: string
  topic?: string
  key?: string
  raw?: string
  patch?: Partial<Trip>
  edit?: Record<string, unknown>
}
export type AgencyDraft = {
  city: string
  name: string
  endpoint: string
  tone: string
  rev: string
  demo: boolean
  time?: string
}
export type Agency = {
  draft: AgencyDraft | null
  tested: { rev: string; time: string; ms: number } | null
  live: AgencyDraft | null
  prior: AgencyDraft | null
  metrics?: Record<string, number>
}
export const TOPICS: Dict = agencyLabels
export const SOURCE: Dict = { official: '官方资料', trip: '携程 / Trip.com', advisor: 'Tripadvisor' }
export const STRATEGIES: Dict = { gentle: '听懂再问', scenes: '情境二选一' }
export const URL_APP = 'http://127.0.0.1:4282/'
export const fmt = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
export const lengthOf = (m: number) =>
  m < 60 ? m + ' 分钟' : Math.floor(m / 60) + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分钟' : '')
export const dateBJ = (n = 0) => new Date(Date.now() + 28800000 + 86400000 * n).toISOString().slice(0, 10)
export const dayText = (s?: string) =>
  !s
    ? '出发时间'
    : s === dateBJ()
      ? '今天'
      : s === dateBJ(1)
        ? '明天'
        : Number(s.slice(5, 7)) + ' 月 ' + Number(s.slice(8)) + ' 日'
export const asset = (p: string) =>
  (globalThis as typeof globalThis & { __XY_FILES?: Dict }).__XY_FILES?.[p] || p
export const picture = (id: string) => asset('/images/' + id + '.webp')
export const errorText = (e: unknown) => (e instanceof Error ? e.message : '这一步没有完成，请稍后重试。')
export function sortedSources(p: Place, w: Record<string, number>) {
  return [...p.sources].sort((a, b) => (w[b.provider] || 1) - (w[a.provider] || 1))
}
export function gaode(p: Place) {
  return (
    'https://uri.amap.com/search?keyword=' +
    encodeURIComponent('北京 ' + (p.id === 'shahe' ? '未来科学城观鸟主题公园' : p.name.replace('·', ' '))) +
    '&city=北京&coordinate=gaode&callnative=0'
  )
}
export const categoryNames: Dict = {
  all: '全部',
  quiet: '安静放空',
  water: '沿水而行',
  local: '街巷烟火',
  green: '树下散步',
  indoor: '雨天室内',
  photo: '拍照看景',
  kids: '陪伴家人'
}
export const FIRST = [
  'lake',
  'river',
  'gulou',
  'bamboo',
  'art',
  'moon',
  'xi',
  'olympic',
  'beihai',
  'zone',
  'ditan',
  'library',
  'qian',
  'tao',
  'heaven',
  'imperial',
  'jingshan',
  'west',
  'chaoyang',
  'canal',
  'yuan',
  'yuyuan',
  'cap',
  'shahe',
  'hdpark',
  'yang',
  'natural',
  'ritan',
  'wudaoying',
  'tuanjie',
  'rending',
  'luxun',
  'haitang',
  'shuang',
  'stone',
  'wall',
  'forest',
  'architecture'
]
export function titleOf(p: Place) {
  return p.name.replace('·', ' · ')
}
