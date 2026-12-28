/**
 * Station order is a static snapshot. Graph edges are rides on one service,
 * not road distances, walking directions, train times or live operations.
 * Compute both variants from the fixed public destination set up front.
 * Nothing about a guest's queries or departure point is cached.
 */
import rail from '../data/rail.json' with { type: 'json' }
import { PLACES, ORIGINS, distance } from './catalog.mjs'

export const RAIL_INFO = { checked: rail.checked, sources: rail.sources, lines: rail.lines.length }
const network = new Map()
const outsideChange = new Set(['木樨地', '巴沟'])
const linePaths = rail.lines.map(({ stations, ...line }) => ({ ...line, stops: stations.split(' ') }))

// minutes[i] stores an estimate to i+1, including the ring closure.
// 0 means insufficient directional agreement, never a zero-minute ride.
function interval(line, index, steps) {
  const n = line.stops.length
  const fallback = line.name === '西郊线' ? 5 : 3
  let minutes = 0,
    defaults = 0
  for (let k = 0; k < Math.abs(steps); k++) {
    const pos = steps > 0 ? (index + k) % n : (index - k - 1 + n) % n
    const span = line.minutes[pos]
    if (!span) defaults++
    minutes += span || fallback
  }
  return { steps, minutes, defaults }
}
for (const line of linePaths) {
  const { stops, loop } = line
  for (const [i, name] of stops.entries()) {
    const edges = network.get(name) || []
    for (const [j, dest] of stops.entries()) {
      if (name === dest) continue
      const steps = j - i
      let ride = interval(line, i, steps)
      if (loop) {
        const other = interval(line, i, steps - Math.sign(steps) * stops.length)
        if (
          other.minutes < ride.minutes ||
          (other.minutes === ride.minutes && Math.abs(other.steps) < Math.abs(steps))
        )
          ride = other
      }
      edges.push({ to: dest, line, index: i, ...ride })
    }
    network.set(name, edges)
  }
}
RAIL_INFO.stations = network.size

// One initial boarding per path, then the same positive transfer penalty at
// each interchange. This lets one node per station suffice (through rides
// are a single edge). No unnecessary split of a ride can reduce its cost.
const rideMinutes = (edge) => edge.minutes
const changeBuffer = (name) => (outsideChange.has(name) ? 16 : 9)
function toward(destination, fewer) {
  const cost = new Map([[destination, 0]])
  const pending = new Set([destination])
  const next = new Map()
  while (pending.size) {
    let at,
      min = Infinity
    for (const s of pending) {
      const value = cost.get(s)
      if (value < min) {
        at = s
        min = value
      }
    }
    pending.delete(at)
    const transfer = at === destination ? 0 : changeBuffer(at) + (fewer ? 10000 : 0)
    for (const edge of network.get(at)) {
      const val = min + transfer + rideMinutes(edge)
      if ((cost.get(edge.to) ?? Infinity) <= val) continue
      cost.set(edge.to, val)
      next.set(edge.to, edge)
      pending.add(edge.to)
    }
  }
  return next
}
const precomputed = new Map()
for (const { station } of PLACES) {
  if (!network.has(station) || precomputed.has(station)) continue
  precomputed.set(station, [toward(station, false), toward(station, true)])
}

function segment(edge, reverse) {
  const { line, index, steps } = edge
  const { name, color, loop, stops } = line
  const n = stops.length
  const count = Math.abs(steps)
  const offset = reverse ? index + steps : index
  const direction = Math.sign(steps) * (reverse ? -1 : 1)
  const via = Array.from({ length: count }, (_, i) => stops[(offset + (i + 1) * direction + n * 2) % n])
  return {
    line: name,
    color,
    from: stops[(offset + n) % n],
    to: via.at(-1),
    via,
    direction: loop ? '下一站 ' + via[0] : (direction > 0 ? stops.at(-1) : stops[0]) + '方向',
    minutes: rideMinutes(edge),
    defaults: edge.defaults
  }
}

export function stationPath(from, to, fewer = false) {
  if (!network.has(from) || !network.has(to)) return null
  if (from === to) return []
  const backwards = !precomputed.has(to) && precomputed.has(from)
  const end = backwards ? from : to
  const tree = precomputed.get(end)?.[fewer ? 1 : 0] || toward(end, fewer)
  const result = []
  let at = backwards ? to : from
  while (at !== end) {
    const edge = tree.get(at)
    if (!edge || result.length >= rail.lines.length) return null
    result.push(segment(edge, !backwards))
    at = edge.line.stops[edge.index]
  }
  return backwards ? result.reverse() : result
}

// Named campuses and areas are approximate anchors, never GPS readings.
// The non-station endpoints below use a nearby reference entrance area.
// Remaining unsupported names (including skipped stations) have no rail route.
const gateways = {
  北邮西土城校区: '蓟门桥',
  北邮沙河校区: '沙河',
  北师大: '北太平庄',
  北京大学: '北京大学东门',
  清华大学: '清华东路西口',
  北京交通大学: '西直门',
  三里屯: '工人体育场',
  后海: '北海北',
  北京北站: '西直门',
  北京朝阳站: '朝阳站',
  北京丰台站: '丰台站',
  北京丰台: '丰台站',
  丰台: '丰台站',
  角門東: '角门东'
}
const byCoord = new Map()
function addGate(coord, station, name, stationCoord) {
  if (!network.has(station) || !stationCoord) return
  byCoord.set(coord, { station, name, km: Math.round(distance(coord, stationCoord) * 100) / 100 })
}
for (const [name, coord] of Object.entries(ORIGINS)) {
  const station = gateways[name] || name
  addGate(coord, station, name, ORIGINS[station] || coord)
}
for (const p of PLACES) addGate(p.coord, p.station, p.name, ORIGINS[p.station])

export const railGate = (coord) => byCoord.get(coord) || null

// Only named districts/campuses offer a second nearby station. A station
// provided by the traveller is never moved to a different boarding point.
const alternatives = {
  北邮西土城校区: ['北太平庄', '大钟寺'],
  北邮沙河校区: ['沙河高教园'],
  北师大: ['蓟门桥'],
  三里屯: ['团结湖', '农业展览馆'],
  北京大学: ['圆明园'],
  后海: ['什刹海', '鼓楼大街']
}
function gates(coord, t) {
  const gate = railGate(coord)
  if (!gate) return []
  if (!(t.fewChanges || t.directRail) || t.short || t.steps) return [gate]
  return [
    gate,
    ...(alternatives[gate.name] || [])
      .map((station) => ({
        station,
        name: gate.name,
        km: Math.round(distance(coord, ORIGINS[station]) * 100) / 100
      }))
      .filter((x) => x.km <= 1.3)
  ]
}
export function railJourney(a, b, t = {}) {
  if (t.walkOnly || t.noRail || railGate(a)?.station === railGate(b)?.station) return null
  let best = null
  for (const start of gates(a, t))
    for (const end of gates(b, t)) {
      const r = ride(start, end, t)
      if (!r) continue
      if (!best || r.changes < best.changes || (r.changes === best.changes && r.minutes < best.minutes))
        best = r
    }
  return best
}
const minutesOnFoot = (gate, slow) =>
  gate.km ? Math.max(5, Math.ceil((gate.km * (slow ? 23 : 19)) / 5) * 5) : 0
function ride(start, end, t) {
  if (start.station === end.station) return null
  const segments = stationPath(start.station, end.station, t.fewChanges || t.directRail)
  if (!segments?.length) return null
  const changes = segments.length - 1
  const interchange = segments.slice(1).map((v) => v.from)
  const outside = interchange.filter((x) => outsideChange.has(x))
  const slow =
    t.short || t.steps || t.pace === 'slow' || ['family', 'kids'].includes(t.party) || t.need === 'rest'
  const access = minutesOnFoot(start, slow)
  const exit = minutesOnFoot(end, slow)
  const needsConnection = Math.max(start.km, end.km) > 2
  const stops = segments.reduce((n, v) => n + v.via.length, 0)
  const inTrain = segments.reduce((n, v) => n + v.minutes, 0)
  const defaults = segments.reduce((n, v) => n + v.defaults, 0)
  const transfer = interchange.reduce((n, v) => n + changeBuffer(v) + (slow ? 3 : 0), 0)
  const boarding = slow ? 12 : 8
  const minutes = needsConnection ? null : 5 * Math.ceil((access + exit + boarding + transfer + inTrain) / 5)
  return {
    segments,
    stops,
    changes,
    access,
    exit,
    from: start.station,
    to: end.station,
    firstKm: start.km,
    lastKm: end.km,
    transfer,
    boarding,
    inTrain,
    minutes,
    defaults,
    needsConnection,
    outside,
    fewer: !!(t.fewChanges || t.directRail),
    checked: RAIL_INFO.checked
  }
}
