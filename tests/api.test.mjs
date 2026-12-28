import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createApp } from '../server/main.mjs'
import { loadConfig } from '../server/config.mjs'

async function rig(
  t,
  overrides = {},
  mock = async () => {
    throw new Error('unexpected remote request')
  }
) {
  const config = loadConfig({
    WT_DATA_DIR: ':memory:',
    BUPT_API_KEY: '',
    ZHIPU_API_KEY: '',
    ENABLE_WEB_SEARCH: 'false',
    AGENCY_INVITE: '',
    AGENCY_ENDPOINTS: '',
    AGENCY_BEARER: '',
    ...overrides
  })
  const app = createApp({ config, fetcher: mock })
  const { server } = app
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).on('error', reject))
  t.after(
    () =>
      new Promise((r) => {
        server.closeAllConnections()
        server.close(r)
      })
  )
  const base = 'http://127.0.0.1:' + server.address().port
  function browser() {
    let cookie = '',
      page = randomUUID()
    const request = async (path, body, status = 200, extra = {}) => {
      const response = await fetch(base + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-Page': page, ...extra },
        body: body === undefined ? undefined : JSON.stringify(body)
      })
      const payload = await response.json()
      assert.equal(response.status, status, path + ' ' + (payload.error || ''))
      const next = response.headers.get('set-cookie')
      if (next) {
        assert.match(next, /HttpOnly; SameSite=Strict/)
        cookie = next.split(';')[0]
      }
      assert.match(response.headers.get('cache-control'), /no-store/)
      return payload
    }
    const post = (path, b = {}, status, opts) => request('/api/' + path, b, status, opts)
    const get = (path, status) => request('/api/' + path, undefined, status)
    const chat = (text, rest = {}) => post('chat', { text, ...rest })
    const register = (name) => post('register', { name, password: randomUUID() })
    return { get, post, chat, register, request }
  }
  return { browser, ...app, base }
}
test('访客不写库、不设置会话、拒绝匿名反馈和保存，页面外的密钥和数据库不可访问', async (t) => {
  const sentinel = 'local-test-' + randomUUID()
  const { browser, base, store } = await rig(t, { BUPT_API_KEY: sentinel })
  const r = await fetch(base + '/api/bootstrap')
  assert.equal(r.headers.get('set-cookie'), null)
  assert.ok(!(await r.text()).includes(sentinel))
  const a = browser()
  await a.chat('请记住我喜欢摄影和看水')
  const rec = await a.chat('我和父母游北京，安排一天，学号 202612345678')
  assert.ok(rec.plan)
  assert.equal(rec.ballot, undefined)
  assert.equal(rec.profile, undefined)
  await a.post('feedback', { process: 5, result: 5 }, 401)
  await a.post('preferences', { action: 'confirm', key: 'photo' }, 401)
  await a.post('trips/save', { state: rec.state }, 401)
  await a.get('agency', 404)
  await a.post('agency/draft', { city: 'haidian' }, 404)
  for (const path of [
    '/.env',
    '/.local/journey.sqlite',
    '/server/config.mjs',
    '/reports/campus-default.json',
    '/.gitignore'
  ])
    await a.request(path, undefined, 404)
  for (const table of ['users', 'journeys', 'sessions', 'feedback', 'agencies']) {
    assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM ' + table).get().n, 0)
  }
})
test('昵称与会话登录，注销后原账户的内容不可读取', async (t) => {
  const a = (await rig(t)).browser()
  const password = randomUUID(),
    name = '远行一号'
  const reg = await a.post('register', { name, password })
  assert.equal(reg.user.role, 'personal')
  await a.post('preferences', { action: 'favorite', key: 'bamboo' })
  await a.post('logout')
  assert.equal((await a.get('me')).user, null)
  await a.post('login', { name, password: 'unrelated-' + randomUUID() }, 401)
  const restored = await a.post('login', { name, password })
  assert.deepEqual(restored.profile.favorites, ['bamboo'])
  await a.post('chat', { text: '城市推荐' }, 403, { Origin: 'https://foreign.example' })
})
test('偏好先待确认，可拒绝、明确记住、纠正、撤销与清空，拒绝项不再建议', async (t) => {
  const { browser, store } = await rig(t)
  const a = browser()
  const who = await a.register('山海小队')
  assert.equal(who.profile.auto, false)
  const clean = await a.chat('我喜欢水边')
  assert.deepEqual(clean.profile?.pending || [], [])
  await a.post('preferences', { action: 'auto', value: true })
  const v = await a.chat('喜欢水边，想拍照，一个人')
  assert.ok(v.profile.pending.includes('water'))
  assert.deepEqual(v.profile.confirmed, [])
  await a.post('preferences', { action: 'reject', key: 'water' })
  await a.chat('又想看水了，今天去水边')
  const after = await a.get('me')
  assert.ok(after.profile.rejected.includes('water') && !after.profile.pending.includes('water'))
  const confirm = await a.chat('记住我喜欢看水')
  assert.ok(confirm.profile.confirmed.includes('water'))
  assert.ok((await a.chat('我一个人去')).effective.goals.includes('water'))
  const corrected = await a.post('preferences', { action: 'correct', key: 'water', value: 'food' })
  assert.deepEqual(corrected.confirmed, ['food'])
  const revoked = await a.post('preferences', { action: 'revoke', key: 'food' })
  assert.ok(revoked.pending.includes('food') && !revoked.confirmed.includes('food'))
  await a.post('preferences', { action: 'auto', value: false })
  await a.chat('想在河边坐一会儿，陪伴父母')
  assert.deepEqual((await a.get('me')).profile.pending, [])
  await a.chat('记住我喜欢吃小吃，病史、身份证 123456789098765432')
  const p = store.db.prepare('SELECT prefs FROM users WHERE id=?').get(who.user.id).prefs
  assert.ok(!p.includes('123456789') && !p.includes('病史') && !p.includes('喜欢吃'))
  const cleared = await a.post('preferences', { action: 'clear' })
  for (const k of ['pending', 'confirmed', 'rejected', 'preferred']) assert.deepEqual(cleared[k], [])
})
test('保存清单去重并剥离自由文本，跨账号删除与不存在返回一致', async (t) => {
  const { browser, store } = await rig(t)
  const a = browser(),
    b = browser()
  const u = await a.register('山巅')
  await b.register('海岸')
  const r = await a.chat('北京一日游，和爸妈慢慢走')
  const input = {
    state: {
      ...r.state,
      note: '不该写入',
      trip: { ...r.state.trip, raw: '不该写入', passport: '1111111111' }
    }
  }
  const [saved] = await a.post('trips/save', input)
  assert.equal((await a.post('trips/save', input)).length, 1)
  assert.doesNotMatch(
    store.db.prepare('SELECT snapshot FROM journeys WHERE uid=?').get(u.user.id).snapshot,
    /不该写入|111111/
  )
  assert.equal((await b.get('me')).journeys.length, 0)
  const wrong = await b.post('trips/remove', { id: saved.id, uid: u.user.id }, 404)
  const missing = await b.post('trips/remove', { id: randomUUID() }, 404)
  assert.deepEqual(wrong, missing)
  assert.equal((await a.get('me')).journeys.length, 1)
  assert.equal((await a.post('trips/remove', { id: saved.id })).length, 0)
})
test('评分凭证一次性绑定账号，过程 4 × 结果 5 记 80 分并改变下一轮选择', async (t) => {
  const { browser } = await rig(t)
  const a = browser(),
    b = browser()
  await a.register('白昼')
  await b.register('夜晚')
  const first = await a.chat('我喜欢美食，和朋友去北京，给我规划一天')
  assert.equal(first.state.strategy, 'scenes')
  const vote = { token: first.ballot, process: 4, result: 5, source: 'advisor', strategy: 'gentle' }
  await b.post('feedback', vote, 409)
  await a.post('feedback', { ...vote, result: 0 }, 400)
  const p = await a.post('feedback', vote)
  assert.equal(p.stats.scenes.sum, 80)
  assert.equal(p.weights.advisor, 1.07)
  assert.equal((await a.chat('周末出去走走')).state.strategy, 'scenes')
  const next = await a.chat('找个能看书的地方，直接给一个')
  const again = await a.post('feedback', { token: next.ballot, process: 1, result: 1 })
  assert.equal(again.stats.scenes.sum, 84)
  assert.equal(again.nextStrategy, 'gentle')
  assert.equal((await a.chat('我好累')).state.strategy, 'gentle')
  await a.post('feedback', vote, 409)
  const preferred = await a.post('preferences', { action: 'source', key: 'advisor' })
  assert.equal(preferred.weights.advisor, 1.37)
  const cleared = await a.post('preferences', { action: 'clear' })
  assert.equal(cleared.stats.scenes.n, 0)
  assert.equal(cleared.weights.advisor, 1)
})
test('外部服务每次授权、可取消、不可复用、地区关闭即时生效', async (t) => {
  const { browser } = await rig(t)
  const a = browser(),
    b = browser()
  await a.register('路人一')
  await b.register('路人二')
  const ask = '请问北京文旅局，紫竹院公园的无障碍入口在哪？我的号码13812345678'
  const r = await a.chat(ask)
  assert.ok(r.consent.demo && r.consent.question.includes('紫竹院公园'))
  assert.ok(!r.consent.question.includes('13812345678'))
  const body = { token: r.consent.token, approve: true }
  await b.post('consent', body, 409)
  const ok = await a.post('consent', body)
  assert.ok(ok.demo && ok.answer.includes('轮椅'))
  await a.post('consent', body, 409)
  const r2 = (await a.chat(ask)).consent
  assert.notEqual(r2.token, r.consent.token)
  assert.ok((await a.post('consent', { token: r2.token, approve: false })).cancelled)
  await a.post('consent', { token: r2.token, approve: true }, 409)
  const r3 = (await a.chat(ask)).consent
  await a.post('preferences', { action: 'block', key: 'haidian' })
  await a.post('consent', { token: r3.token, approve: true }, 409)
  assert.equal((await a.chat(ask)).consent.disabled, true)
  assert.ok(!(await a.chat('北京一日游')).consent)
})
test('机构升级保留账号，发布强制验证，改配置时上一版持续服务，模拟版只对自己可见', async (t) => {
  const { browser } = await rig(t)
  const a = browser()
  const init = await a.register('机构沙盒')
  await a.post('preferences', { action: 'confirm', key: 'green' })
  const u = await a.post('upgrade')
  assert.equal(u.user.id, init.user.id)
  assert.equal(u.user.role, 'studio')
  assert.deepEqual(u.profile.confirmed, ['green'])
  const c = { name: '紫竹院体验站', endpoint: 'demo://guide', city: 'haidian', tone: 'normal' }
  await a.post('agency/draft', { ...c, endpoint: 'https://partner.example/api' }, 403)
  const d = await a.post('agency/draft', c),
    rev = d.draft.rev
  await a.post('agency/publish', { rev }, 409)
  const test = await a.post('agency/test', { rev, question: '开放时间怎么看？', topic: 'hours' })
  assert.ok(test.response.demo)
  const live = await a.post('agency/publish', { rev })
  assert.equal(live.live.rev, rev)
  const changed = await a.post('agency/draft', { ...c, endpoint: 'demo://invalid' })
  assert.equal(changed.tested, null)
  await a.post('agency/test', { rev: changed.draft.rev, question: '紫竹院公园怎么走？' }, 502)
  await a.post('agency/publish', { rev: changed.draft.rev }, 409)
  assert.equal((await a.get('agency')).live.rev, rev)
  const ask = '请问海淀文旅部门紫竹院公园近期何时开放'
  assert.equal((await a.chat(ask)).consent.name, c.name)
  assert.notEqual((await browser().chat(ask)).consent.name, c.name)
  assert.equal((await a.post('agency/unpublish')).live, null)
})
test('已授权机构测试与访客转接分离，预览前零外发，变更服务版本撤销旧授权', async (t) => {
  const endpoint = 'https://verified.example/guide'
  const inv = randomUUID(),
    requests = []
  const { browser } = await rig(
    t,
    { AGENCY_INVITE: inv, AGENCY_ENDPOINTS: endpoint },
    async (url, config) => {
      assert.equal(url, endpoint)
      assert.equal(config.redirect, 'error')
      requests.push(JSON.parse(config.body))
      return Response.json({ answer: '建议当天向园区核对开放入口，以现场指示为准。' })
    }
  )
  const a = browser(),
    guest = browser()
  await a.register('测试机构')
  await a.post('upgrade', { invite: 'wrong' }, 403)
  await a.post('upgrade', { invite: inv })
  const cfg = { name: '湖区服务中心', city: 'haidian', endpoint }
  await a.post('agency/draft', { ...cfg, endpoint: 'https://elsewhere.example' }, 400)
  const publish = async (c) => {
    const {
      draft: { rev }
    } = await a.post('agency/draft', c)
    await a.post('agency/test', { rev, question: '节假日入口是否开放？' })
    await a.post('agency/publish', { rev })
  }
  await publish(cfg)
  const q = '我和室友三人要去北京，请文旅部门确认紫竹院公园无障碍入口，预算 315 元。'
  const old = await guest.chat(q)
  assert.equal(requests.length, 1)
  assert.equal(old.consent.demo, false)
  await publish({ ...cfg, tone: 'brief' })
  await guest.post('consent', { token: old.consent.token, approve: true }, 409)
  const now = await guest.chat(q)
  assert.equal(requests.length, 2)
  await guest.post('consent', {
    token: now.consent.token,
    approve: true,
    question: '自定义隐藏参数',
    profile: '个人资料'
  })
  assert.equal(requests.length, 3)
  assert.deepEqual(
    requests.map((v) => v.testing),
    [true, true, false]
  )
  assert.equal(requests.at(-1).question, now.consent.question)
  assert.doesNotMatch(JSON.stringify(requests.at(-1)), /室友|315|隐藏参数|个人资料/)
})
test('AI 须先同意，敏感原话不出站，额度用完和接口不可用时主流程仍可完成', async (t) => {
  let calls = 0
  const { browser, ai } = await rig(t, { BUPT_API_KEY: 'fake', AI_MAX_REQUESTS: 1 }, async () => {
    calls++
    return Response.json({ error: 'synthetic' }, { status: 429 })
  })
  const a = browser()
  await a.post('chat', { provider: 'bupt', text: '想旅行' }, 400)
  const settings = { provider: 'bupt', cloudConfirmed: true }
  await a.chat('我有高血压，想少走点台阶', settings)
  assert.equal(calls, 0)
  const v = await a.chat('陪爸妈去北京安排一天', settings)
  assert.equal(v.meta.provider, 'local')
  assert.ok(v.plan?.order.length > 0)
  assert.match(v.meta.reason, /繁忙/)
  assert.match((await a.chat('北京一日游', settings)).meta.reason, /上限/)
  assert.equal(ai.count(), 1)
  assert.equal(calls, 1)
})
test('匿名操作按服务端身份合并计数，伪造用户字段无法重置额度', async (t) => {
  const { browser } = await rig(t)
  for (let n = 0; n < 48; n++) await browser().chat('休息一下', { uid: randomUUID() })
  await browser().post('chat', { text: '想放松', uid: randomUUID() }, 429)
})

test('两个同机访客不可共用预览，关闭当前页地区可撤销未用授权', async (t) => {
  const { browser } = await rig(t)
  const a = browser(),
    b = browser()
  const v = await a.chat('咨询北京文旅局，紫竹院公园的无障碍入口在哪')
  const request = { token: v.consent.token, approve: true }
  await b.post('consent', request, 409)
  await a.post('consent/discard', { city: 'haidian' })
  await a.post('consent', request, 409)
})

test('文旅预览按页面核销，改口后不可再发，迟到的放弃动作不会误伤新问题', async (t) => {
  const { browser } = await rig(t)
  const a = browser()
  await a.register('问路人')
  const text = '帮我问文旅局，紫竹院公园能不能带小狗，我从北邮过来'
  const open = await a.chat(text)
  const first = open.consent
  assert.equal(first.validForMs, 300000)
  assert.match(first.question, /宠物/)
  assert.doesNotMatch(first.question, /北邮|能不能带小狗|我从/)
  const sameAccountOtherTab = { 'X-Page': randomUUID() }
  const optin = { token: first.token, approve: true }
  await a.post('consent', optin, 409, sameAccountOtherTab)
  const other = await a.post('chat', { text: '请文旅部门核对紫竹院公园停车场' }, 200, sameAccountOtherTab)
  assert.match(other.consent.question, /停车/)
  const refusal = await a.chat('别把问题转给文旅局', { state: open.state })
  assert.equal(refusal.consent, undefined)
  await a.post('consent', optin, 409)
  const fresh = await a.chat(text)
  await a.post('consent/discard', { token: first.token })
  assert.ok((await a.post('consent', { token: fresh.consent.token, approve: true })).demo)
  await a.post('preferences', { action: 'block', key: 'haidian' })
  await a.post('preferences', { action: 'block', key: 'haidian' })
  await a.post('consent', { token: other.consent.token, approve: true }, 409, sameAccountOtherTab)
})

test('同一账户不同标签的普通聊天不撤销另一页的待确认问题，退出则全部作废', async (t) => {
  const { browser } = await rig(t)
  const a = browser()
  const login = { name: '同城旅人', password: randomUUID() }
  await a.post('register', login)
  const tab = { 'X-Page': randomUUID() }
  const get = async () =>
    (await a.post('chat', { text: '请问西城文旅局北海公园有行李寄存吗' }, 200, tab)).consent
  const first = await get()
  await a.chat('我好累')
  const reply = await a.post('consent', { token: first.token, approve: true }, 200, tab)
  assert.match(reply.answer, /寄存/)
  const last = await get()
  await a.post('logout')
  await a.post('login', login)
  await a.post('consent', { token: last.token, approve: true }, 409, tab)
})
