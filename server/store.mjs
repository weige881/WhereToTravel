import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { BY_ID, SPOTS } from './catalog.mjs'
import {
  cleanMemory,
  cleanState,
  cleanTrip,
  knownMemory,
  PARTIES,
  PACES,
  has,
  SOURCE_KEYS,
  isSensitive
} from './understand.mjs'
import { planDay, unique } from './planner.mjs'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export const check = (ok, message = '请求内容不正确。', status = 400) => {
  if (!ok) throw new ApiError(status, message)
}
export const notFound = () => {
  throw new ApiError(404, '找不到这项内容。')
}
export const token = () => randomBytes(32).toString('hex')
export const digest = (s) => createHash('sha256').update(s).digest('hex')
const derive = promisify(scrypt)
const hash = (pw, salt) => derive(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
const stamp = () => new Date().toISOString()
const initial = () => ({
  confirmed: [],
  pending: [],
  rejected: [],
  blocked: [],
  favorites: [],
  preferred: [],
  auto: false
})
function confirmOne(m, k) {
  const conflicts = (v) => v === k || (has(PARTIES, k) && has(PARTIES, v)) || (has(PACES, k) && has(PACES, v))
  m.confirmed = [...m.confirmed.filter((v) => !conflicts(v)), k]
  m.pending = m.pending.filter((v) => !conflicts(v))
  m.rejected = m.rejected.filter((v) => v !== k)
}
export function openStore(dir) {
  if (dir !== ':memory:') mkdirSync(dir, { recursive: true })
  const db = new DatabaseSync(dir === ':memory:' ? dir : join(dir, 'journey.sqlite'))
  db.exec(
    'PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=4000;' +
      "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE NOT NULL, salt TEXT NOT NULL, hash BLOB NOT NULL, role TEXT NOT NULL DEFAULT 'personal', prefs TEXT NOT NULL);" +
      'CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users ON DELETE CASCADE, until INTEGER NOT NULL);' +
      'CREATE TABLE IF NOT EXISTS journeys(id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users ON DELETE CASCADE, created TEXT NOT NULL, snapshot TEXT NOT NULL);' +
      'CREATE TABLE IF NOT EXISTS feedback(uid TEXT REFERENCES users ON DELETE CASCADE, ballot TEXT NOT NULL, strategy TEXT NOT NULL, process INT, result INT, source TEXT, PRIMARY KEY(uid,ballot));' +
      'CREATE TABLE IF NOT EXISTS agencies(uid TEXT PRIMARY KEY REFERENCES users ON DELETE CASCADE, draft TEXT, tested TEXT, live TEXT, prior TEXT);' +
      'CREATE INDEX IF NOT EXISTS j_by_user ON journeys(uid);'
  )
  const run = (q, ...args) => db.prepare(q).run(...args)
  const one = (q, ...args) => db.prepare(q).get(...args)
  const all = (q, ...args) => db.prepare(q).all(...args)
  const transaction = (op) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const r = op()
      db.exec('COMMIT')
      return r
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  function userFromToken(s) {
    if (!/^[a-f0-9]{64}$/.test(s || '')) return null
    const x = one(
      'SELECT id,name,role FROM users JOIN sessions ON id=uid WHERE digest=? AND until>?',
      digest(s),
      Date.now()
    )
    return x ? { ...x } : null
  }
  async function authenticate(mode, name, pw) {
    name = typeof name === 'string' ? name.trim().normalize('NFC') : ''
    check(
      /^[a-zA-Z0-9_\-\p{Script=Han}]{2,20}$/u.test(name) && !isSensitive(name) && !/\d{7}/.test(name),
      '昵称用 2 至 20 个汉字、字母、短数字或下划线，请勿使用手机号。'
    )
    check(typeof pw === 'string' && pw.length >= 8 && pw.length <= 100, '密码长度应为 8 至 100 位。')
    const current = one('SELECT * FROM users WHERE name=? COLLATE NOCASE', name)
    const salt = current?.salt || token()
    const key = await hash(pw, salt)
    let id
    if (mode === 'register') {
      check(!current, '这个昵称无法使用，请换一个。', 409)
      id = randomUUID()
      try {
        run(
          'INSERT INTO users(id,name,salt,hash,prefs) VALUES(?,?,?,?,?)',
          id,
          name,
          salt,
          key,
          JSON.stringify(initial())
        )
      } catch {
        throw new ApiError(409, '这个昵称无法使用，请换一个。')
      }
    } else {
      check(current && timingSafeEqual(current.hash, key), '昵称或密码不正确。', 401)
      id = current.id
    }
    const session = token()
    run('DELETE FROM sessions WHERE until<=?', Date.now())
    run('INSERT INTO sessions VALUES(?,?,?)', digest(session), id, Date.now() + 7 * 86400000)
    return session
  }
  function stats(uid) {
    const stats = { gentle: { n: 0, sum: 0 }, scenes: { n: 0, sum: 0 } },
      weights = { official: 1, trip: 1, advisor: 1 }
    if (uid) {
      for (const row of all(
        'SELECT strategy,COUNT(*) n,SUM(process*result*4) total FROM feedback WHERE uid=? GROUP BY strategy',
        uid
      ))
        stats[row.strategy] = { n: Number(row.n), sum: Number(row.total) }
      for (const row of all(
        'SELECT source,SUM(process*result*4-50) benefit FROM feedback WHERE uid=? AND source IS NOT NULL GROUP BY source',
        uid
      ))
        if (SOURCE_KEYS.includes(row.source))
          weights[row.source] = Math.max(0.85, Math.min(1.4, 1 + row.benefit / 450))
    }
    return { stats, weights }
  }
  function profile(uid) {
    const p = uid ? JSON.parse(one('SELECT prefs FROM users WHERE id=?', uid).prefs) : initial()
    const scores = stats(uid)
    for (const key of p.preferred) scores.weights[key] += 0.3
    for (const key in scores.weights) scores.weights[key] = Math.round(scores.weights[key] * 100) / 100
    return { ...p, ...scores }
  }
  const setPrefs = (uid, p) =>
    run(
      'UPDATE users SET prefs=? WHERE id=?',
      JSON.stringify(Object.fromEntries(Object.keys(initial()).map((k) => [k, p[k]]))),
      uid
    )
  function remember(uid, { items, action }) {
    if (!uid) return []
    const m = profile(uid),
      changed = []
    for (const k of cleanMemory(items)) {
      if (action === 'forget') {
        m.confirmed = m.confirmed.filter((i) => i !== k)
        m.pending = m.pending.filter((i) => i !== k)
        m.rejected = unique([...m.rejected, k])
      } else if (action === 'confirm') confirmOne(m, k)
      else if (m.auto && !m.rejected.includes(k) && !m.confirmed.includes(k) && !m.pending.includes(k))
        m.pending.push(k)
      else continue
      changed.push(k)
    }
    if (changed.length) setPrefs(uid, m)
    return changed
  }
  function prefs(uid, b) {
    const m = profile(uid),
      k = b.key
    const toggle = (a, x) => (a.includes(x) ? a.filter((i) => i !== x) : [...a, x])
    switch (b.action) {
      case 'clear':
        m.confirmed = []
        m.pending = []
        m.rejected = []
        m.preferred = []
        run('DELETE FROM feedback WHERE uid=?', uid)
        break
      case 'auto':
        m.auto = !!b.value
        if (!m.auto) m.pending = []
        break
      case 'favorite':
        check(SPOTS.has(k))
        m.favorites = toggle(m.favorites, k)
        break
      case 'block':
        check(BY_ID.has(k))
        m.blocked = toggle(m.blocked, k)
        break
      case 'source':
        check(SOURCE_KEYS.includes(k))
        m.preferred = toggle(m.preferred, k)
        break
      case 'confirm':
        check(knownMemory(k))
        confirmOne(m, k)
        break
      case 'correct':
        check(knownMemory(k) && knownMemory(b.value))
        m.confirmed = m.confirmed.filter((i) => i !== k)
        m.pending = m.pending.filter((i) => i !== k)
        if (k !== b.value) m.rejected = unique([...m.rejected, k])
        confirmOne(m, b.value)
        break
      case 'reject':
      case 'delete':
      case 'revoke':
      case 'unmute':
        check(knownMemory(k))
        m.confirmed = m.confirmed.filter((i) => i !== k)
        m.pending = m.pending.filter((i) => i !== k)
        if (b.action === 'reject') m.rejected = unique([...m.rejected, k])
        else m.rejected = m.rejected.filter((i) => i !== k)
        if (b.action === 'revoke') m.pending.push(k)
        break
      default:
        throw new ApiError(400, '无法识别的设置。')
    }
    setPrefs(uid, m)
    return profile(uid)
  }
  function feedback(uid, ballot, strategy, { process: flow, result, source }) {
    check(
      ['gentle', 'scenes'].includes(strategy) &&
        [flow, result].every((v) => Number.isInteger(v) && v >= 1 && v <= 5),
      '请分别给过程与结果评分。'
    )
    run(
      'INSERT OR IGNORE INTO feedback(uid,ballot,strategy,process,result,source) VALUES(?,?,?,?,?,?)',
      uid,
      ballot,
      strategy,
      flow,
      result,
      SOURCE_KEYS.includes(source) ? source : null
    )
    return profile(uid)
  }
  function tripSnapshot(input) {
    const state = cleanState(input)
    check(state.city && state.order.length > 0, '请先生成可行行程。')
    const t = cleanTrip(input.effective || state.trip)
    delete t.tired
    delete t.cheer
    delete t.uncertain
    const plan = planDay(state.city, t, state.order, state.changes)
    check(plan.order.length > 0, '没有可保存的站点。')
    return { trip: t, city: state.city, order: plan.order, changes: plan.changes }
  }
  function journeys(uid) {
    return all(
      'SELECT id,created,snapshot FROM journeys WHERE uid=? ORDER BY created DESC LIMIT 100',
      uid
    ).map((v) => ({ id: v.id, created: v.created, state: JSON.parse(v.snapshot) }))
  }
  function save(uid, body) {
    const snapshot = JSON.stringify(tripSnapshot(body.state))
    const same = one('SELECT id FROM journeys WHERE uid=? AND snapshot=?', uid, snapshot)
    if (!same) {
      check(journeys(uid).length < 100, '个人行程已满，可以先删除不再需要的路线。')
      run('INSERT INTO journeys VALUES(?,?,?,?)', randomUUID(), uid, stamp(), snapshot)
    }
    return journeys(uid)
  }
  function remove(uid, id) {
    if (!run('DELETE FROM journeys WHERE id=? AND uid=?', String(id), uid).changes) notFound()
    return journeys(uid)
  }
  function upgrade(uid, verified = false) {
    const current = one('SELECT role FROM users WHERE id=?', uid)
    if (current.role !== 'partner')
      run('UPDATE users SET role=? WHERE id=?', verified ? 'partner' : 'studio', uid)
    run('INSERT OR IGNORE INTO agencies(uid) VALUES(?)', uid)
  }
  function agency(uid) {
    const row = one('SELECT draft,tested,live,prior FROM agencies WHERE uid=?', uid)
    if (!row) notFound()
    return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v ? JSON.parse(v) : null]))
  }
  function updateAgency(uid, patch) {
    const state = { ...agency(uid), ...patch }
    run(
      'UPDATE agencies SET draft=?,tested=?,live=?,prior=? WHERE uid=?',
      ...['draft', 'tested', 'live', 'prior'].map((k) => (state[k] ? JSON.stringify(state[k]) : null)),
      uid
    )
    return state
  }
  function published(uid) {
    const rows = all(
      "SELECT a.live,a.uid,u.role FROM agencies a JOIN users u ON a.uid=u.id WHERE a.live IS NOT NULL AND (u.role='partner' OR u.id=?)",
      uid || ''
    )
    return rows
      .map((r) => ({ config: JSON.parse(r.live), uid: r.uid, role: r.role }))
      .filter((r) => r.uid === uid || (r.role === 'partner' && !r.config.demo))
  }
  return {
    db,
    authenticate,
    userFromToken,
    logout: (s) => run('DELETE FROM sessions WHERE digest=?', digest(s || '')),
    profile,
    prefs,
    remember,
    feedback,
    journeys,
    save,
    remove,
    upgrade,
    agency,
    updateAgency,
    published,
    transaction,
    close: () => db.close()
  }
}
