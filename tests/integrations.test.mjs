import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createAI, makePayload, decodeTool, boundedJson } from '../server/ai.mjs'
import { loadConfig, publicInfo } from '../server/config.mjs'
import { cleanState } from '../server/understand.mjs'
import { dialogue } from '../server/dialogue.mjs'
import { createServices } from '../server/services.mjs'
import { openStore } from '../server/store.mjs'
const options = (overrides) =>
  loadConfig({
    AI_PROVIDER: 'bupt',
    BUPT_API_KEY: randomUUID(),
    ZHIPU_API_KEY: '',
    BUPT_MODEL: 'qwen4-35b-a3b',
    BUPT_EFFORT: 'low',
    ENABLE_WEB_SEARCH: 'false',
    AI_MAX_REQUESTS: 50,
    BUPT_BASE_URL: 'https://myai.bupt.edu.cn/llm-gw/v1',
    AGENCY_BEARER: '',
    ...overrides
  })
const call = (name, args) => ({
  type: 'function',
  id: 'sample',
  function: { name, arguments: JSON.stringify(args) }
})
const envelope = (...calls) => ({
  choices: [{ message: { role: 'assistant', tool_calls: calls } }],
  usage: { total_tokens: 825 }
})
const reply = (patch = {}) =>
  call('listen_beijing', { act: 'continue', reply: '今天的事先放一放。', ...patch })
test('模型只提交本轮内容与必要摘要，固定校内端点和参数，密钥不可回传', async () => {
  const config = options()
  assert.throws(() => options({ BUPT_BASE_URL: 'https://example.org' }))
  const ai = createAI(config, async (url, opt) => {
    assert.equal(url, 'https://myai.bupt.edu.cn/llm-gw/v1/chat/completions')
    assert.equal(opt.redirect, 'error')
    assert.equal(opt.headers.Authorization, 'Bearer ' + config.models.bupt.key)
    const p = JSON.parse(opt.body)
    assert.equal(p.model, 'qwen4-35b-a3b')
    assert.equal(p.chat_template_kwargs.reasoning_effort, 'low')
    assert.equal(p.tools[0].function.name, 'listen_beijing')
    assert.equal(p.messages.length, 2)
    assert.doesNotMatch(opt.body, /上一轮原话|出发点测试|账号资料|18212345678|临时备注/)
    return Response.json(envelope(reply({ question: '更想坐一会儿，还是换换脑子、出去走走？' })))
  })
  const r = await dialogue({
    text: '今天好累',
    state: {
      text: '上一轮原话',
      history: ['账号资料'],
      trip: { origin: '出发点测试', note: '临时备注', phone: '18212345678' }
    },
    ai,
    provider: 'bupt'
  })
  assert.equal(r.slot, 'need')
  assert.equal(r.meta.provider, 'bupt')
  assert.equal(r.meta.tokens, 825)
  assert.equal(r.meta.usedQuestion, true)
  assert.ok(!JSON.stringify([r, publicInfo(config)]).includes(config.models.bupt.key))
  const p = makePayload({ ...config.models.bupt, model: 'another' }, '周末想活动活动', cleanState(), {}, {})
  assert.equal(p.chat_template_kwargs, undefined)
})
test('单次工具约束和白名单屏蔽错误参数、虚构地点、命令与多问', async () => {
  for (const r of [
    null,
    {},
    envelope(),
    envelope(call('other', {})),
    envelope(reply(), reply()),
    envelope(reply({ reply: null })),
    envelope(reply({ act: 'authorize' })),
    envelope({ function: { name: 'listen_beijing', arguments: '{' } })
  ])
    assert.equal(decodeTool(r), null)
  const v = decodeTool(
    envelope(
      reply({
        reply: '保证去紫竹院公园一定能好。',
        question: '为什么不说？还有预算多少？',
        need: 'alien',
        goals: ['unknown', 'water', 'water', 'walk', 'photo', 'art'],
        avoid: 'not list',
        party: 0,
        route: ['made-up'],
        approve: true
      })
    )
  )
  assert.equal(v.reply, '')
  assert.equal(v.question, '')
  assert.equal(v.need, null)
  assert.deepEqual(v.goals, ['water', 'walk', 'photo'])
  assert.deepEqual(v.avoid, [])
  assert.equal(v.approve, undefined)
  assert.equal(v.route, undefined)
  await assert.rejects(boundedJson(new Response('12345'), 3))
  await assert.rejects(boundedJson(new Response('[]', { status: 500 })))
})
test('普通疲惫不被工具强行画像，明确排除的水边不会被工具加回来', async () => {
  const ai = createAI(options(), async () =>
    Response.json(
      envelope(reply({ need: 'rest', goals: ['water', 'sit'], party: 'family', question: '从哪里出发？' }))
    )
  )
  let r = await dialogue({ text: '好累', provider: 'bupt', ai })
  assert.equal(r.slot, 'need')
  assert.equal(r.state.trip.party, undefined)
  assert.deepEqual(r.state.trip.goals, [])
  assert.equal(r.meta.usedQuestion, false)
  r = await dialogue({ state: r.state, text: '安静的树荫，别去水边', provider: 'bupt', ai })
  assert.ok(r.effective.avoid.includes('water'))
  assert.ok(!r.effective.goals.includes('water'))
  assert.equal(r.consent, undefined)
})
test('未知工具、繁忙、超额和网络异常保留本地应答，余额按实际请求扣减', async () => {
  const config = options({ AI_MAX_REQUESTS: 3 })
  let n = 0
  const ai = createAI(config, async () => {
    n++
    if (n === 1) return Response.json(envelope(call('other', {})))
    if (n === 2) return Response.json({}, { status: 429 })
    throw new Error('network error')
  })
  for (const match of [/有效/, /繁忙/, /超时/, /上限/]) {
    const r = await dialogue({ ai, provider: 'bupt', text: '我好累' })
    assert.equal(r.slot, 'need')
    assert.equal(r.meta.provider, 'local')
    assert.match(r.meta.reason, match)
  }
  assert.equal(ai.count(), 3)
})
test('同一时刻仅允许两次在线请求，其余交给本地处理', async () => {
  let unblock
  const gate = new Promise((resolve) => {
    unblock = resolve
  })
  const ai = createAI(options(), async () => {
    await gate
    return Response.json(envelope(reply()))
  })
  const chat = () => dialogue({ text: '我好累', ai, provider: 'bupt' })
  const first = chat(),
    second = chat(),
    third = await chat()
  assert.equal(third.meta.provider, 'local')
  unblock()
  for (const r of await Promise.all([first, second])) assert.equal(r.meta.provider, 'bupt')
  assert.equal(ai.count(), 2)
})
test('天气由日期和城市坐标查询，超范围、空结果、网络错误不生成虚假预报', async () => {
  const today = new Date(Date.now() + 28800000).toISOString().slice(0, 10)
  let times = 0
  const s = createServices(options(), {}, async (url) => {
    assert.equal(url.origin, 'https://api.open-meteo.com')
    assert.equal(url.searchParams.get('timezone'), 'Asia/Shanghai')
    times++
    if (times === 2) return Response.json({ daily: { time: [] } })
    if (times === 3) throw Error('offline')
    return Response.json({
      daily: {
        time: [today],
        weather_code: [61],
        temperature_2m_max: [14.8],
        temperature_2m_min: [9.2],
        precipitation_probability_max: [75]
      }
    })
  })
  const v = await s.weather('haidian', today)
  assert.equal(v.label, '有雨')
  assert.deepEqual([v.high, v.low, v.rain], [15, 9, 75])
  await assert.rejects(s.weather('haidian', '2001-03-03'), { status: 400 })
  await assert.rejects(s.weather('haidian', today), { status: 503 })
  await assert.rejects(s.weather('haidian', today), { status: 503 })
})
test('搜索默认关闭，启用后只取不同 HTTPS 政府域名且查询不含用户原话', async () => {
  const fetcher = async (url, o) => {
    assert.equal(url, 'https://open.bigmodel.cn/api/paas/v4/web_search')
    assert.equal(JSON.parse(o.body).search_engine, 'search_std')
    return Response.json({
      search_result: [
        { link: 'https://a.gov.cn/new', title: '出行公告', content: '示例提醒' },
        { link: 'https://a.gov.cn/old', title: '同站忽略' },
        { link: 'http://b.gov.cn/public', title: '忽略' },
        { link: 'https://b.gov.cn.example/public', title: '忽略' },
        { link: 'https://c.gov.cn/test', title: '开放时间示例' }
      ]
    })
  }
  await assert.rejects(createServices(options(), {}, fetcher).latest('haidian', 'hours'), { status: 503 })
  const enabled = options({ ENABLE_WEB_SEARCH: 'true', ZHIPU_SEARCH_API_KEY: randomUUID() })
  const docs = await createServices(enabled, {}, fetcher).latest('haidian', 'hours')
  assert.deepEqual(
    docs.links.map((r) => r.label),
    ['出行公告', '开放时间示例']
  )
})
test('相同草稿的并发探测中，旧的成功结果不得覆盖更新的失败结果', async (t) => {
  const store = openStore(':memory:')
  t.after(() => store.close())
  const session = await store.authenticate('register', '机构联调', randomUUID())
  store.upgrade(store.userFromToken(session).id, true)
  const user = store.userFromToken(session)
  const endpoint = 'https://test.example/agency'
  let release
  const first = new Promise((resolve) => {
    release = resolve
  })
  let counter = 0
  const svc = createServices(options({ AGENCY_ENDPOINTS: endpoint }), store, async () =>
    ++counter === 1 ? first : Response.json({ answer: '' })
  )
  const {
    draft: { rev }
  } = svc.draft(user, { name: '北京服务站', city: 'haidian', endpoint })
  const req = { rev, question: '服务台几点开放？' }
  const old = svc.test(user, req)
  await assert.rejects(svc.test(user, req), { status: 502 })
  release(Response.json({ answer: '开放时间以现场公告为准。' }))
  await assert.rejects(old, { status: 409 })
  assert.equal(store.agency(user.id).tested, null)
  assert.throws(() => svc.publish(user, rev), { status: 409 })
})

test('含本人姓名或联系方式的整轮按本地处理，时间表达不会被当成号码', async () => {
  let requests = 0
  const ai = createAI(options(), async () => {
    requests++
    throw Error('mock')
  })
  for (const text of [
    '我的名字是测试甲，帮我记住喜欢水边',
    '我叫示例，去北京安排一天',
    '证件号 987654321012345678，周六想去北京'
  ]) {
    const r = await dialogue({ text, ai, provider: 'bupt' })
    assert.equal(r.meta.provider, 'local')
    assert.match(r.meta.reason, /隐私/)
    assert.deepEqual(r.memory.items, [])
    assert.doesNotMatch(JSON.stringify(r), /测试甲|我叫示例|987654321012345678/)
  }
  assert.equal(requests, 0)
  const valid = await dialogue({ text: '2027-01-08 去北京玩一天', ai, provider: 'bupt' })
  assert.equal(valid.effective.date, '2027-01-08')
  assert.equal(requests, 1)
})

test('真实回归样例中“特别”的“别”不能中断用户已经说清的出行意图', async () => {
  const ai = createAI(options(), async () =>
    Response.json(
      envelope(
        reply({ act: 'listen', goals: ['green', 'sit'], avoid: ['water'], reply: '不必选了，你只管跟着走。' })
      )
    )
  )
  for (const text of [
    '我今天特别累，想在树荫下坐坐，不要水边，不想再动脑了',
    '心里有些累，想在树下坐坐，别去水边，不要再问'
  ]) {
    const r = await dialogue({ text, ai, provider: 'bupt' })
    assert.equal(r.kind, 'recommend')
    assert.equal(r.meta.usedVoice, false)
    assert.ok(r.effective.avoid.includes('water'))
  }
  const stop = await dialogue({ text: '不出门，我只想有人听', ai, provider: 'bupt' })
  assert.equal(stop.kind, 'listen')
})
