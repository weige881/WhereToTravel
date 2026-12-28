import { reviewScope } from './reviews.mjs'
import places from '../data/beijing.json' with { type: 'json' }
import refs from '../data/evidence.json' with { type: 'json' }
import pics from '../data/photos.json' with { type: 'json' }
import maps from '../data/maps.json' with { type: 'json' }
import wide from '../data/wide.json' with { type: 'json' }
import stations from '../data/stations.json' with { type: 'json' }

export const CHECKED_ON = '2026-12-28'
export const AREAS = {
  haidian: '海淀区',
  xicheng: '西城区',
  dongcheng: '东城区',
  chaoyang: '朝阳区',
  changping: '昌平区'
}
export const MAP = maps.jing
export const WIDE = wide.jingwide
export const PLACES = places.map((p) => ({
  ...p,
  tags: [
    ...new Set([
      ...p.tags,
      ...(p.tags.includes('water')
        ? ['river', 'moon', 'canal', 'haitang'].includes(p.id)
          ? ['riverbank']
          : ['lakeside']
        : [])
    ])
  ],
  photo: pics[p.id],
  reviews: reviewScope(p.id),
  sources: refs[{ canal: 'bamboo', west: 'xi' }[p.id] || p.id]
}))
export const SPOTS = new Map(PLACES.map((p) => [p.id, p]))
export const CITIES = Object.entries(AREAS).map(([id, name]) => {
  const spots = PLACES.filter((p) => p.area === id)
  return { id, name, places: spots, map: { center: spots[0].coord } }
})
export const BY_ID = new Map(CITIES.map((p) => [p.id, p]))
export function findPlace(city, id) {
  return city?.places.find((p) => p.id === id)
}
export const ORIGINS = {
  北邮西土城校区: [116.3524, 39.9618],
  北邮沙河校区: [116.28333, 40.15608],
  清华大学: [116.3215, 40.0025],
  北京大学: [116.303, 39.9917],
  北师大: [116.3606, 39.9618],
  北京交通大学: [116.337, 39.95],
  三里屯: [116.449, 39.935],
  后海: [116.379, 39.94],
  西二旗: stations.西二旗,
  望京: stations.望京,
  ...Object.fromEntries(
    Object.entries(stations).filter(
      ([k]) =>
        ![
          '北京',
          '朝阳',
          '北京东',
          '北京南',
          '北京北',
          '北京朝阳',
          '丰台站地铁',
          '南信号',
          '广安门'
        ].includes(k)
    )
  ),
  北京北站: stations.北京北,
  北京朝阳站: stations.北京朝阳,
  北京丰台站: stations.北京丰台
}
export const ORIGIN_SHORTCUTS = [
  '北邮西土城校区',
  '北邮沙河校区',
  '西土城',
  '中关村',
  '望京',
  '西直门',
  '国贸',
  '五道口',
  '东直门',
  '亮马桥',
  '西单',
  '北京南站',
  '安定门'
]
export function distance([x1, y1], [x2, y2]) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((y1 - y2) * rad) / 2) ** 2 +
    Math.cos(y1 * rad) * Math.cos(y2 * rad) * Math.sin(((x1 - x2) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
export function distanceText(d) {
  return d < 0.1
    ? '约 100 米内'
    : d < 1
      ? '约 ' + Math.max(100, Math.round(d * 10) * 100) + ' 米'
      : '约 ' + d.toFixed(1) + ' 公里'
}
export const TAGS = {
  water: '亲水',
  green: '树荫',
  sit: '能歇脚',
  quiet: '清静',
  easy: '短程',
  walk: '散步',
  local: '街坊日常',
  talk: '适合聊天',
  photo: '拍照',
  art: '艺术',
  culture: '人文',
  read: '阅读',
  history: '历史',
  indoor: '室内',
  sunset: '傍晚',
  nightlife: '夜色',
  kids: '亲子',
  picnic: '野餐',
  lively: '热闹',
  food: '美食',
  run: '跑步',
  stairs: '有台阶',
  mon: '周一慎选'
}
export function referenceScore(p, weights = {}) {
  let sums = {}
  for (const { provider } of p.sources) sums[provider] = (weights[provider] || 1) - 1
  return Object.values(sums).reduce((a, b) => a + b, 0)
}
export function sortedSources(p, weights = {}) {
  return p.sources.slice().sort((a, b) => (weights[b.provider] || 1) - (weights[a.provider] || 1))
}
