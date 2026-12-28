import { ORIGINS, distance, distanceText } from './catalog.mjs'
import { transit } from './planner.mjs'
import { railJourney, railGate } from './rail.mjs'

// Advice is a preview. The origin can be supplied on a following turn, and a
// request for a different transport option must not silently edit an itinerary.
export function directions(place, trip, intent, text, noMore) {
  const reverse = intent.returnTrip === true
  const origin = intent.patch.origin || trip.origin
  const t = { ...trip, origin }
  for (const k of ['walkOnly', 'noRail', 'directRail', 'fewChanges']) {
    if (typeof intent.patch[k] === 'boolean') t[k] = intent.patch[k]
  }
  const from = ORIGINS[origin]
  const station = place.station
  const nearLine = '可先查「' + station + '」站。'
  const last = railGate(place.coord)
  const lastLine = last?.km ? '从「' + station + '」站到参考点直线' + distanceText(last.km) + '。' : ''
  const isRemote = place.id === 'shahe'
  const remote = isRemote ? place.how : ''
  if (!from) {
    const missing = reverse
      ? '还没有出发地，暂时算不出回程。'
      : intent.ask === 'walkTime' || t.walkOnly
        ? '还不知道从哪里出发，没法估步行时间。'
        : t.noRail
          ? '先按地面交通考虑，还缺一个大概的出发地。'
          : isRemote
            ? remote
            : lastLine || nearLine
    return { body: missing + (noMore ? '' : '愿意的话，说个出发的地铁站或校区就够了。') }
  }

  const a = reverse ? place.coord : from
  const b = reverse ? from : place.coord
  const d = distance(a, b)
  const head = reverse ? '从' + place.name + '回' + origin : '从' + origin + '到' + place.name
  const distanceLine = head + '直线' + distanceText(d) + '。'
  const leg = transit(a, b, t)
  const requested = /地铁|换乘|轨道|倒车|几站|直达|坐几|哪个站|哪条线/.test(text)
  const same = railGate(a)?.station && railGate(a)?.station === railGate(b)?.station
  if (intent.ask === 'walkTime' || t.walkOnly || (leg.mode === '步行' && !requested)) {
    const walk = transit(a, b, { ...t, walkOnly: true })
    const caution = d > 2 ? '全程走会比较远。' : ''
    return {
      body:
        distanceLine +
        caution +
        '步行粗估先留 ' +
        walk.minutes +
        ' 分钟，过街和绕路另有影响。' +
        (isRemote ? remote : '')
    }
  }
  if (t.noRail || (/公交|打车|骑行|骑车/.test(text) && !requested)) {
    return {
      body:
        distanceLine +
        (t.noRail ? '按你的要求避开地铁。' : '') +
        '目前没接入实时公交、骑行或打车路线，建议在地图里核对用时和费用。' +
        remote
    }
  }
  if (same) {
    if (isRemote) return { body: distanceLine + remote }
    return {
      body:
        distanceLine +
        '两头都靠近「' +
        station +
        '」站，不需要坐地铁。' +
        (t.short
          ? '如果想少走路，先查一下短途接驳。'
          : '步行先留约 ' + transit(a, b, { ...t, walkOnly: true }).minutes + ' 分钟，实际以导航为准。')
    }
  }
  const directQuestion = /直达|不换|不要换|不想换|能不换/.test(text)
  const rail = railJourney(a, b, { ...t, fewChanges: t.fewChanges || directQuestion })
  if (!rail) return { body: distanceLine + (remote || nearLine) + '这段没有完整的乘车资料，建议用导航核对。' }
  const lead = reverse
    ? '回程从「' + rail.from + '」站出发。'
    : rail.access
      ? '从' + origin + '先到「' + rail.from + '」站。'
      : '从「' + rail.from + '」站上车。'
  const transfer = rail.changes
    ? (directQuestion || t.directRail ? '现有线路里没找到直达。' : '') +
      (rail.fewer ? '按这两个站最少换乘 ' + rail.changes + ' 次，' : '换乘 ' + rail.changes + ' 次，')
    : '坐' + rail.segments[0].line + '，不用换乘，'
  const body =
    lead +
    transfer +
    '共 ' +
    rail.stops +
    ' 站，到「' +
    rail.to +
    '」站下车。' +
    (rail.minutes
      ? '全程粗估预留 ' + rail.minutes + ' 分钟，含进出站和接驳。'
      : '地铁以外还需转乘，整段用时请另查导航。') +
    (isRemote ? remote : '') +
    (t.travelLimit && rail.minutes && rail.minutes > t.travelLimit ? '这个走法超出你的单程上限。' : '') +
    (t.steps ? '电梯和无障碍通道需向车站核实。' : '')
  return { body, rail, reverse }
}
