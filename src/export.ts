import { fmt, asset, type Bootstrap, type Plan, type Trip } from './model'

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 15000)
}
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&')
export function calendar(plan: Plan, data: Bootstrap, date: string) {
  const rows = plan.rows
  const city = { name: '北京' }
  const utc = (v: string) =>
    new Date(date + 'T' + v + ':00+08:00')
      .toISOString()
      .replaceAll('-', '')
      .replaceAll(':', '')
      .replace('.000', '')
  const time = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WhereToTravel//Day Plan//ZH',
    'CALSCALE:GREGORIAN'
  ]
  for (const r of rows) {
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + crypto.randomUUID() + '@where-to-travel.local',
      'DTSTAMP:' + time,
      'DTSTART:' + utc(fmt(r.start)),
      'DTEND:' + utc(fmt(r.end)),
      'SUMMARY:' + esc(city.name + ' · ' + r.label),
      'LOCATION:' + esc(city.name + (r.id ? ' ' + r.label : '')),
      'DESCRIPTION:' +
        esc(
          (data.places.find((p) => p.id === r.id)?.how || r.mode || '休整时间') +
            '\n' +
            '时长为估算，请核对当日实际开放安排。'
        ),
      'BEGIN:VALARM',
      'TRIGGER:-PT5M',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + esc(r.label),
      'END:VALARM',
      'END:VEVENT'
    )
  }
  lines.push('END:VCALENDAR')
  const encoder = new TextEncoder()
  const folded = lines.map((line) => {
    let s = '',
      size = 0
    for (const c of line) {
      const n = encoder.encode(c).length
      if (size + n > 73) {
        s += '\r\n '
        size = 1
      }
      s += c
      size += n
    }
    return s
  })
  download(
    new Blob([folded.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }),
    city.name + '-一日行程.ics'
  )
}

function image(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(Error('没有加载到插画，请稍后重试。'))
    el.src = src
  })
}
export async function postcard(plan: Plan, data: Bootstrap, t?: Trip) {
  await document.fonts.ready
  const cover = await image(asset('/lake.webp'))
  const bird = await image(asset('/favicon.svg'))
  const canvas = document.createElement('canvas')
  const w = 940
  const height =
    410 + plan.rows.reduce((n, r) => n + (r.kind === 'stop' ? 216 : 68), 0) + 252 + plan.warnings.length * 62
  canvas.width = Math.round(w * 1.5)
  canvas.height = Math.round(height * 1.5)
  const c = canvas.getContext('2d')!
  c.scale(1.5, 1.5)
  const ink = '#123f42',
    teal = '#007970',
    dim = '#55716d'
  const print = (text: string, x: number, y: number, sz = 24, weight = 460, color = ink, max = 840) => {
    c.font = weight + ' ' + sz + 'px Travels, "Microsoft Yahei", sans-serif'
    c.fillStyle = color
    c.fillText(text, x, y, max)
  }
  const flow = (
    text: string,
    x: number,
    y: number,
    width: number,
    sz: number,
    spacing: number,
    color: string
  ) => {
    c.font = '440 ' + sz + 'px Travels, "Microsoft Yahei", sans-serif'
    let line = ''
    for (const ch of text) {
      if (c.measureText(line + ch).width > width && line) {
        print(line, x, y, sz, 440, color, width)
        line = ''
        y += spacing
      }
      line += ch
    }
    print(line, x, y, sz, 440, color, width)
  }
  c.fillStyle = '#f3f9f6'
  c.fillRect(0, 0, w, height)
  c.drawImage(cover, 0, 0, w, 354)
  c.drawImage(bird, 44, 40, 55, 50)
  print('行遇', 108, 79, 34, 770)
  c.textAlign = 'center'
  print('我的北京慢游手记', 470, 157, 46, 720)
  print(
    (t?.date || '北京') +
      '   ·   ' +
      fmt(plan.start) +
      ' – ' +
      fmt(plan.end) +
      '   ·   ' +
      plan.order.length +
      ' 站',
    470,
    210,
    24,
    550
  )
  c.textAlign = 'left'
  let y = 390
  for (const r of plan.rows) {
    const p = data.places.find((v) => v.id === r.id)
    if (!p) {
      print(
        fmt(r.start) + '   ' + (r.mode ? r.mode + ' · ' : '') + r.label + '   ' + r.minutes + ' 分钟',
        100,
        y + 31,
        22,
        500,
        dim,
        720
      )
      y += 68
    } else {
      c.fillStyle = '#fff'
      c.beginPath()
      c.roundRect(35, y, 870, 201, 24)
      c.fill()
      c.fillStyle = teal
      c.beginPath()
      c.arc(91, y + 50, 24, 0, 2 * Math.PI)
      c.fill()
      c.textAlign = 'center'
      print(String(plan.order.indexOf(p.id) + 1), 91, y + 59, 25, 600, '#fff')
      c.textAlign = 'left'
      print(p.name, 132, y + 62, 31, 675, ink, 440)
      print(fmt(r.start) + ' – ' + fmt(r.end), 675, y + 60, 24, 570, teal, 210)
      flow(p.how, 72, y + 111, 785, 22, 31, dim)
      print(
        '地铁 ' + p.station + '站   ·   ' + r.minutes + ' 分钟   ·   门票预留 ' + p.cost + ' 元',
        72,
        y + 178,
        20,
        520,
        teal,
        780
      )
      y += 216
    }
  }
  y += 48
  print('人均预留约 ' + (plan.cost + plan.ride + plan.meal) + ' 元', 54, y, 29, 660)
  y += 45
  print(
    '门票 ' + plan.cost + ' 元     交通 ' + plan.ride + ' 元     正餐 ' + plan.meal + ' 元',
    54,
    y,
    22,
    490,
    dim
  )
  for (const msg of plan.warnings) {
    y += 54
    flow(msg, 54, y, 815, 20, 27, dim)
  }
  y += 74
  flow(
    '票费、交通与停留时间均为估算。出门前记得核对当天的开放、预约与天气，未列出的返程和自选消费请另行考虑。',
    54,
    y,
    830,
    21,
    32,
    dim
  )
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) throw Error('长图生成失败，请稍后再试。')
  download(blob, '行遇-北京慢游手记.png')
}
