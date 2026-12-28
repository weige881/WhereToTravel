import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Crosshair, Expand, Minus, Plus, X } from 'lucide-react'
import { asset, type City, type Place } from './model'

type Point = { x: number; y: number }
function project(c: City, p: Place): Point {
  const f = 2 ** c.map.z
  return {
    x: ((p.coord[0] / 360 + 0.5) * f - c.map.x) / c.map.n,
    y: (((1 - Math.asinh(Math.tan((p.coord[1] * Math.PI) / 180)) / Math.PI) / 2) * f - c.map.y) / c.map.n
  }
}
const bound = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
type Props = {
  city: City
  ids: string[]
  point?: string
  select?: (id: string) => void
  expand?: () => void
  compact?: boolean
  full?: boolean
  route?: boolean
}

export function JourneyMap({
  city: input,
  ids,
  point,
  select,
  expand,
  compact = false,
  full = false,
  route = true
}: Props) {
  const outside = input.places.some((p) => {
    if (p.id !== point && !ids.includes(p.id)) return false
    const { x, y } = project(input, p)
    return Math.min(x, y, 1 - x, 1 - y) < 0.04
  })
  const city =
    input.wide && (outside || ids.length === 0) ? { ...input, id: 'jingwide', map: input.wide } : input
  const el = useRef<HTMLDivElement>(null)
  const [size, resize] = useState({ w: 500, h: 340 })
  const [extra, change] = useState({ zoom: 1, x: 0, y: 0 })
  const [drag, moving] = useState(false)
  const [picked, pick] = useState('')
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const marks = (ids.length ? ids : city.places.map((p) => p.id))
    .map((i) => city.places.find((p) => p.id === i))
    .filter((p): p is Place => !!p)
  if (point && !marks.some((p) => p.id === point)) {
    const extra = city.places.find((p) => p.id === point)
    if (extra) marks.push(extra)
  }
  const geo = marks.map((p) => project(city, p))
  const xs = geo.map((g) => g.x),
    ys = geo.map((g) => g.y)
  const a = Math.min(...xs),
    b = Math.max(...xs),
    d = Math.min(...ys),
    e = Math.max(...ys)
  const { w, h } = size,
    base = Math.max(w, h)
  const limit = Math.min((w - 54) / Math.max(0.04, b - a), (h - 60) / Math.max(0.04, e - d))
  const minimum = Math.min(base, Math.max(1, limit))
  const fit = bound(
    Math.min(
      (w - (compact ? 70 : w < 420 ? 142 : 150)) / Math.max(0.075, b - a),
      (h - (compact ? 58 : 118)) / Math.max(0.08, e - d)
    ),
    minimum,
    base * 4.6
  )
  const span = bound(fit * extra.zoom, minimum, base * 8)
  const center = { x: (a + b) / 2, y: (d + e) / 2 }
  const origin = {
    x: span < w ? w / 2 - center.x * span + extra.x : bound(w / 2 - center.x * span + extra.x, w - span, 0),
    y: span < h ? h / 2 - center.y * span + extra.y : bound(h / 2 - center.y * span + extra.y, h - span, 0)
  }
  const screen = (p: Point) => ({ x: p.x * span + origin.x, y: p.y * span + origin.y })
  const points = geo.map(screen)
  const selected = marks.find((p) => p.id === (point || picked))
  const active = point || picked
  const signature = city.id + '|' + String(route) + '|' + ids.join('.')
  const reset = () => {
    change({ zoom: 1, x: 0, y: 0 })
    pick('')
  }
  useLayoutEffect(() => {
    if (!el.current) return
    const update = () => {
      const box = el.current!.getBoundingClientRect()
      if (box.width && box.height) resize({ w: box.width, h: box.height })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    reset()
  }, [signature])
  const focus = (id: string) => {
    const at = marks.findIndex((p) => p.id === id)
    if (at < 0) return
    const width = bound(fit * 1.27, base, base * 8)
    change({ zoom: width / fit, x: (center.x - geo[at].x) * width, y: (center.y - geo[at].y) * width })
    pick(id)
  }
  useEffect(() => {
    if (point && !compact && (!route || !ids.includes(point))) focus(point)
    else if (route) change({ zoom: 1, x: 0, y: 0 })
  }, [point, signature, w, h])
  function zoom(factor: number) {
    change((v) => {
      const width = bound(span * factor, minimum, base * 8)
      return { zoom: width / fit, x: (v.x * width) / span, y: (v.y * width) / span }
    })
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a') || compact || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = {
      px: e.clientX,
      py: e.clientY,
      x: origin.x - w / 2 + center.x * span,
      y: origin.y - h / 2 + center.y * span
    }
    moving(true)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const a = start.current
    if (a) change({ zoom: extra.zoom, x: a.x + e.clientX - a.px, y: a.y + e.clientY - a.py })
  }
  const done = () => {
    start.current = null
    moving(false)
  }
  const line = points
    .slice(0, ids.length)
    .map((p) => p.x + ',' + p.y)
    .join(' ')
  const labels: { x: number; y: number; width: number; name: string; type: number }[] = []
  if (!compact) {
    for (const [name, x, y, type] of city.map.labels) {
      const p = screen({ x, y })
      if (p.x < 20 || p.x > w - 20 || p.y < 20 || p.y > h - 18 || marks.some((m) => m.name === name)) continue
      if (
        points.some((b) => Math.abs(b.x - p.x) < 65 && Math.abs(b.y - p.y) < 35) ||
        labels.some((l) => Math.abs(l.x - p.x) < Math.max(80, l.width + 10) && Math.abs(l.y - p.y) < 42)
      )
        continue
      labels.push({ ...p, name, type, width: name.length * 12 })
    }
  }
  const used: { x: number; y: number; w: number }[] = []
  const placements = [...marks.keys()]
    .sort((i, j) => Number(marks[j].id === active) - Number(marks[i].id === active))
    .map((i) => {
      const p = points[i],
        m = marks[i],
        mw = m.name.length * 12.6 + 18
      const shifts = [
        [0, -39],
        [0, 39],
        [mw / 2 + 21, 0],
        [-mw / 2 - 21, 0],
        [mw / 2 - 10, -39],
        [-mw / 2 + 10, -39]
      ]
      let pos
      for (const [dx, dy] of shifts) {
        const r = { x: p.x + dx, y: p.y + dy, w: mw }
        if (r.x < mw / 2 + 2 || r.y < 15 || r.x > w - mw / 2 - 4 || r.y > h - 34) continue
        if (used.some((u) => Math.abs(u.x - r.x) < (u.w + mw) / 2 + 4 && Math.abs(u.y - r.y) < 28)) continue
        if (points.some((b) => Math.abs(b.x - r.x) < mw / 2 + 15 && Math.abs(b.y - r.y) < 26)) continue
        pos = r
        used.push(r)
        break
      }
      return { p, i, m, pos }
    })
  const bar = [0.1, 0.2, 0.5, 1, 2, 5].filter((k) => (k / city.map.km) * span < 85).at(-1) || 0.1
  return (
    <div
      className={'journey-map ' + (compact ? 'compact ' : '') + (drag ? 'drag ' : '') + (full ? 'full' : '')}
      ref={el}
      role="region"
      aria-label={city.name + '离线地图，连线只表示顺序'}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={done}
      onPointerCancel={done}
      onLostPointerCapture={done}
    >
      <img
        draggable={false}
        className="map-tile"
        src={asset('/maps/' + city.id + '.webp')}
        alt=""
        style={{ left: origin.x, top: origin.y, width: span, height: span }}
      />
      {labels.map((l) => (
        <span key={l.name} className={'street-name kind-' + l.type} style={{ left: l.x, top: l.y }}>
          {l.name}
        </span>
      ))}
      {route && ids.length > 1 && (
        <svg className="trace" width={w} height={h} viewBox={'0 0 ' + w + ' ' + h}>
          <polyline
            points={line}
            fill="none"
            stroke="#fff"
            strokeWidth={compact ? 5 : 7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={line}
            fill="none"
            stroke="#00867c"
            strokeWidth={compact ? 2.6 : 3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="7 5"
          />
        </svg>
      )}
      {placements.map(({ p, i, m, pos }) => {
        const choose = () => {
          if (!route) focus(m.id)
          else pick(m.id)
          select?.(m.id)
        }
        return (
          <div key={m.id} className={'pin-wrap ' + (active === m.id ? 'selected' : '')}>
            <button
              className={'map-marker ' + (i >= ids.length ? 'optional' : '')}
              title={m.name}
              aria-label={'定位' + m.name}
              onClick={choose}
              style={{ left: p.x, top: p.y }}
            >
              {i < ids.length ? i + 1 : '+'}
            </button>
            {!compact && pos && (
              <button className="marker-label" onClick={choose} style={{ left: pos.x, top: pos.y }}>
                {m.name}
              </button>
            )}
          </div>
        )
      })}
      {!compact && (
        <>
          {expand && (
            <button className="map-ctrl expand" onClick={expand} aria-label="展开地图">
              <Expand size={17} />
            </button>
          )}
          <div className="map-buttons">
            <button aria-label="查看全程" onClick={reset}>
              <Crosshair />
            </button>
            <button aria-label="放大地图" onClick={() => zoom(1.35)}>
              <Plus />
            </button>
            <button aria-label="缩小地图" onClick={() => zoom(1 / 1.35)}>
              <Minus />
            </button>
          </div>
          <span className="scale" style={{ width: (bar / city.map.km) * span }}>
            {bar < 1 ? bar * 1000 + ' m' : bar + ' km'}
          </span>
          {selected && full && !route && (
            <div className="map-info">
              <b>{selected.name}</b>
              <span>{selected.tip}</span>
            </div>
          )}
        </>
      )}
      <span className="attribution">
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{' '}
        ·{' '}
        <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
          © OpenMapTiles
        </a>{' '}
        ·{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
      </span>
    </div>
  )
}
