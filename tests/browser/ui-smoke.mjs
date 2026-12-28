import { createRequire } from 'node:module'
import { testJourneys } from './journeys.mjs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createApp } from '../../server/main.mjs'
import { loadConfig } from '../../server/config.mjs'
import { randomUUID } from 'node:crypto'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const config = loadConfig({
  WT_DATA_DIR: ':memory:',
  BUPT_API_KEY: 'offline-e2e-placeholder',
  BUPT_MODEL: 'qwen4-35b-a3b',
  ZHIPU_API_KEY: '',
  AI_PROVIDER: 'bupt',
  ENABLE_WEB_SEARCH: 'false',
  AGENCY_ENDPOINTS: '',
  AGENCY_INVITE: '',
  AI_MAX_REQUESTS: '120'
})
let modelCalls = 0
const noRemote = async (url) => {
  if (String(url).endsWith('/chat/completions')) modelCalls++
  throw new Error('network disabled in browser checks')
}
const { server } = createApp({ config, fetcher: noRemote })
let browser
let errors = []
const dir = path.resolve('artifacts/browser')
fs.mkdirSync(dir, { recursive: true })
const standalone = pathToFileURL(path.resolve('行遇-离线体验.html')).href
const attempts = []
const shot = async (p, name, extra = {}) => {
  await p.waitForTimeout(550)
  await p.screenshot({ path: path.join(dir, name + '.png'), ...extra })
}
const capture = async (p, selector, name) => {
  await p.waitForTimeout(300)
  await p
    .locator(selector)
    .first()
    .screenshot({ path: path.join(dir, name + '.png') })
}
try {
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).on('error', reject))
  const url = 'http://127.0.0.1:' + server.address().port
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--disable-background-networking', '--disable-sync', '--no-first-run']
  })
  const page = async (width, height, entry = url) => {
    const p = await browser.newPage({
      viewport: { width, height },
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      colorScheme: 'light',
      reducedMotion: 'reduce',
      acceptDownloads: true
    })
    p.on('pageerror', (e) => {
      console.log('PAGE_ERROR', e.message.slice(0, 110))
      errors.push(e.message)
    })
    p.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
        console.log('CONSOLE', m.text().slice(0, 120))
    })
    p.setDefaultTimeout(5500)
    if (entry.startsWith('file:')) {
      p.on('request', (req) => {
        if (/^https?:/.test(req.url())) attempts.push(req.resourceType())
      })
      await p.context().setOffline(true)
    }
    await p.goto(entry)
    await p.getByLabel('旅行想法').first().waitFor()
    return p
  }
  function btn(p, s) {
    return p.getByRole('button', { name: s, exact: true }).last()
  }
  async function send(p, text, expect) {
    const input = p.locator('textarea[aria-label="旅行想法"]')
    const n = await p.locator('article.turn').count()
    await input.fill(text)
    await input.press('Enter')
    await p.locator('.turn').nth(n).waitFor()
    if (expect) await p.locator('.turn').last().getByText(expect, { exact: false }).first().waitFor()
  }
  async function check(p, label) {
    const data = await p.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length
    }))
    console.log(label, JSON.stringify(data))
    assert(data.over <= 1 && data.broken === 0, label)
  }

  const recent = async (p) => p.locator('article.turn').last()
  async function stageCheck(p, label) {
    await p.waitForTimeout(250)
    const results = await p.evaluate(() =>
      Array.from(document.querySelectorAll('.board .journey-map'))
        .filter((el) => el.offsetWidth > 0)
        .flatMap((el) => {
          const outer = el.getBoundingClientRect()
          return [...el.querySelectorAll('button.map-marker')].map((b) => {
            const { x, y, width, height } = b.getBoundingClientRect()
            return [
              b.title,
              x - outer.left,
              y - outer.top,
              outer.right - x - width,
              outer.bottom - y - height
            ].map((v) => (typeof v === 'number' ? Math.round(v) : v))
          })
        })
    )
    assert.ok(
      results.length > 0 && results.every((row) => Math.min(...row.slice(1)) >= -1),
      label + JSON.stringify(results)
    )
    console.log('map', label, 'all ' + results.length + ' pins in frame')
  }
  const download = async (p, label, name) => {
    const [download] = await Promise.all([p.waitForEvent('download'), btn(p, label).click()])
    const f = path.join(dir, name)
    await download.saveAs(f)
    return fs.readFileSync(f)
  }
  const register = async (p, name) => {
    await btn(p, '登录').click()
    await btn(p, '还没有账号？注册一个').click()
    await p.locator('input[autocomplete=username]').fill(name)
    await p.locator('input[autocomplete=new-password]').fill(randomUUID())
    await btn(p, '注册并登录').click()
    await p.locator('.account-btn').waitFor({ state: 'attached' })
  }
  const account = async () => {
    console.log('start account / agency QA')
    const d = await page(1366, 860)
    await register(d, '京城漫步')
    await btn(d, '收藏颐和园·西堤玉带桥').click()
    await btn(d, '取消收藏颐和园·西堤玉带桥').waitFor()
    await d.locator('.account-btn').click()
    await d.getByLabel('选择偏好').selectOption('quiet')
    await btn(d, '记住').click()
    await btn(d, '撤回').first().waitFor()
    await d.getByRole('switch').click()
    await d.locator('[aria-checked="true"]').first().waitFor()
    await shot(d, 'bj-prefs')
    await btn(d, '关闭').click()
    await btn(d, '今天好累').click()
    await d.locator('.option-box').last().click()
    await btn(d, '只想坐会儿').click()
    await btn(d, '北邮西土城校区').click()
    await d.locator('.turn-recommend').waitFor()
    await btn(d, '这次合心意吗？').click()
    await btn(d, '过程4星').click()
    await btn(d, '结果5星').click()
    await shot(d, 'bj-rating')
    await btn(d, '完成评价 · 80 分').click()
    await btn(d, '已评价 · 80 分').waitFor()
    await send(d, '周末和同学从北邮出发，北京逛一天，9点半到下午5点，帮我们排条路线')
    await d.locator('.place-row').first().waitFor()
    await stageCheck(d, 'full day')
    await btn(d, '保存行程').click()
    await d.getByText('已保存到「我的旅行」', { exact: true }).waitFor()
    await btn(d, '我的旅行').click()
    await d.locator('.saved-list').waitFor()
    await shot(d, 'bj-saved')
    await btn(d, '查看行程').click()
    await d.locator('.place-row').first().waitFor()
    await btn(d, '探索北京').click()
    await btn(d, '文旅合作').click()
    await btn(d, '为本账号开启演示工作台').click()
    const publish = btn(d, '发布到演示空间')
    await publish.waitFor()
    const ep = d.locator('.studio-grid section').first().locator('select').last()
    await ep.selectOption('demo://invalid')
    await btn(d, '保存草稿').click()
    await btn(d, '运行测试').click()
    await d.locator('.workbench [role="alert"]').waitFor()
    assert.ok(await publish.isDisabled())
    await shot(d, 'bj-failed')
    await ep.selectOption('demo://guide')
    await d.getByLabel('助手名称').fill('海淀慢游助手')
    await btn(d, '保存草稿').click()
    await btn(d, '运行测试').click()
    await d.getByText('本版测试通过，可以发布。', { exact: true }).waitFor()
    await shot(d, 'bj-studio')
    await capture(d, '.studio-grid', 'bj-studio-edit')
    await publish.click()
    await d.getByText('模拟服务已生效').waitFor()
    await btn(d, '从游客端试问').click()
    await d.locator('.agency-card').waitFor()
    await btn(d, '同意这一次').click()
    await d.getByText('模拟回复', { exact: true }).waitFor()
    await shot(d, 'bj-answer')
    await btn(d, '探索北京').click()
    await btn(d, '文旅合作').click()
    await d.locator('.metrics div').first().getByText('1', { exact: true }).waitFor()
    await shot(d, 'bj-published')
    await ep.selectOption('demo://invalid')
    await btn(d, '保存草稿').click()
    await btn(d, '运行测试').click()
    await d.locator('.workbench [role="alert"]').waitFor()
    assert.ok(await publish.isDisabled())
    assert.equal(await d.getByText('模拟服务已生效').count(), 1)
    await btn(d, '下线此版').click()
    await btn(d, '确认下线').click()
    await d.getByText('还没有发布').waitFor()
    await btn(d, '关闭').click()
    await d.locator('.account-btn').click()
    await btn(d, '信源与评分').click()
    await d.getByText('1 次 · 平均 80.0 分').waitFor()
    await shot(d, 'bj-learn')
    await btn(d, '退出登录').click()
    await btn(d, '登录').waitFor()
    await check(d, 'account + preference + route + studio')
    await d.close()
  }
  const smallScreens = async () => {
    for (const [w, h] of [
      [320, 680],
      [375, 786],
      [768, 1024],
      [1024, 768],
      [1280, 720],
      [1920, 1080]
    ]) {
      const p = await page(w, h, standalone)
      await check(p, 'home-' + w)
      if ([320, 768, 1280, 1920].includes(w)) await shot(p, 'bj-screen' + w)
      await btn(p, '今天好累').click()
      await btn(p, '只想坐会儿').click()
      await btn(p, '北邮西土城校区').click()
      await p.locator('.turn-recommend').waitFor()
      await check(p, 'rec-' + w)
      if ([320, 768, 1280].includes(w)) await shot(p, 'bj-screen-rec' + w)
      await send(p, '周末带爸妈在北京玩一整天，从北邮出发，想看水，给我个路线')
      await p.locator('.route-mini').waitFor()
      if (!(await p.locator('.board:visible').count())) await btn(p, '查看与调整行程').click()
      await stageCheck(p, 'route ' + w)
      await check(p, 'plan-' + w)
      if ([320, 768, 1280].includes(w)) await shot(p, 'bj-screen-route' + w)
      await p.close()
    }
  }
  const fallback = async () => {
    const d = await page(1280, 815)
    const initial = modelCalls
    await btn(d, '今天好累').click()
    await d.locator('.option-box').first().waitFor()
    assert.equal(modelCalls, initial)
    await d.locator('.option-box').first().click()
    await d.locator('.turn-ask').waitFor()
    assert.equal(modelCalls, initial + 1)
    await d.getByText(/连接模型超时或中断/).waitFor()
    await btn(d, '只想聊聊').click()
    await d.locator('.pause-line').waitFor()
    assert.equal(modelCalls, initial + 1)
    await shot(d, 'bj-listen')
    await btn(d, '就安静待会儿').click()
    await d
      .locator('.turn-listen')
      .last()
      .getByText(/好，安静一会儿/)
      .waitFor()
    assert.equal(
      await d.locator('.turn-listen').last().getByRole('button', { name: '就安静待会儿' }).count(),
      0
    )
    await d.close()
  }
  const exportsAndStudy = async (d) => {
    await stageCheck(d, 'demo 3 stops')
    await btn(d, '导出').click()
    const png = await download(d, '下载行程长图 PNG', 'bj-itinerary.png')
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.ok(png.byteLength > 150000)
    const text = (await download(d, '导出日历 ICS', 'bj-itinerary.ics')).toString('utf8')
    assert.match(text, /BEGIN:VCALENDAR/)
    assert.match(text, /DTSTAMP:\d{8}T\d{6}Z\r\n/)
    assert.match(text, /DTSTART:\d{8}T\d{6}Z\r\n/)
    assert.ok((text.match(/BEGIN:VEVENT/g) || []).length >= 3)
    assert.ok(text.split('\r\n').every((l) => Buffer.byteLength(l) <= 75))
    const close = btn(d, '关闭')
    if (await close.isVisible()) await close.click()
    const old = await d.locator('.place-row .stop-name b').allTextContents()
    assert.ok(old.length >= 2)
    await d.locator('.place-row .stop-tools button').nth(1).click()
    await d.locator('.place-row').first().getByText(old[1], { exact: true }).waitFor()
    await stageCheck(d, 'reordered')
    await btn(d, '回到上一轮').click()
    await d.locator('.place-row').first().getByText(old[0], { exact: true }).waitFor()
    await send(d, '如果下雨呢', '原路线还在')
    assert.deepEqual(await d.locator('.place-row .stop-name b').allTextContents(), old)
    await shot(d, 'bj-rain')
    await btn(d, '改用这条室内路线').click()
    await d
      .locator('article.turn')
      .last()
      .getByText(/换成了室内安排/)
      .waitFor()
    await btn(d, '回到上一轮').click()
    await btn(d, '回到上一轮').click()
    await d.locator('.place-row').first().getByText(old[0], { exact: true }).waitFor()
    console.log('PNG ICS map edits and undo OK')
  }
  const blind = async (d) => {
    await btn(d, '随机换序，开始盲评').click()
    assert.ok(await btn(d, '揭晓问法').isDisabled())
    for (const n of ['甲问得舒服吗4星', '乙问得舒服吗5星', '甲结果合适吗4星', '乙结果合适吗3星'])
      await btn(d, n).click()
    await btn(d, '揭晓问法').click()
    await d.getByText('已完成 1 组盲评').waitFor()
    await shot(d, 'bj-blind')
    const table = (await download(d, '导出评分表', 'bj-blind.csv')).toString('utf8')
    assert.match(table, /A01,甲,\w+,4,4,64/)
    assert.match(table, /A01,乙,\w+,5,3,60/)
    await btn(d, '结束盲评').click()
    await btn(d, '北邮实测').click()
    await d.getByText(/修复复测/).waitFor()
    await shot(d, 'bj-proof')
    console.log('blind rating, anonymous export and model report OK')
  }

  const research = async () => {
    const d = await page(1366, 860, standalone)
    await send(d, '我在安定门，想在树荫下走走，不要水边', '地坛')
    await d.locator('.check-button').first().click()
    await btn(d, '想去公园').click()
    await btn(d, '不去公园').click()
    assert.equal(await btn(d, '想去公园').getAttribute('aria-pressed'), 'false')
    await btn(d, '想去公园').click()
    assert.equal(await btn(d, '不去公园').getAttribute('aria-pressed'), 'false')
    await d.getByLabel('更想怎样度过').selectOption('unwind')
    await d.getByText('路程与同行人数（选填）').click()
    await d.getByLabel('直线半径（公里）').fill('2')
    await d.getByLabel('单程上限（分钟）').fill('0')
    await btn(d, '按这些想法看看').click()
    await d.getByText('单程时间请填 1 至 180 之间的整数。').waitFor()
    await d.getByLabel('单程上限（分钟）').fill('30')
    await btn(d, '按这些想法看看').click()
    await d.locator('.turn').last().getByText(/地坛/).first().waitFor()
    await check(d, 'edited constraints')
    await d.close()
  }
  const sensitivity = async (d) => {
    await d.locator('.cost-explorer summary').click()
    const best = d.locator('.cost-result')
    await best.getByText(/情境二选一.*89.57/).waitFor()
    await btn(d, '只看结果').click()
    await best.getByText(/先给画面.*96.67/).waitFor()
    await btn(d, '扣分减半').click()
    await best.getByText(/先听感受.*91.08/).waitFor()
    assert.match(await d.locator('.weight-context').innerText(), /2 组中超过/)
    const slider = d.getByRole('slider', { name: /提问扣分/ })
    await slider.press('ArrowRight')
    assert.equal(await slider.inputValue(), '55')
    await btn(d, '默认').click()
    await best.getByText(/情境二选一.*89.57/).waitFor()
    await capture(d, '.cost-explorer', 'bj-sensitivity')
    console.log('weight sensitivity and paired scoring OK')
  }
  const is = (k) => process.argv.includes(k),
    all = is('all')
  if (all || is('journey')) await testJourneys({ page, btn, send, shot, check, standalone })
  if (all || is('research')) await research()
  if (all || is('account')) await account()
  if (all || is('fallback')) await fallback()
  if (all || is('widths')) await smallScreens()
  if (all || (!is('journey') && !is('account') && !is('fallback') && !is('widths'))) {
    const desktop = await page(1440, 944)
    await shot(desktop, 'bj-hero')
    await check(desktop, 'desktop')
    const mobile = await page(390, 844, standalone)
    await shot(mobile, 'bj-phone')
    await check(mobile, 'offline phone')
    if (!process.argv.includes('home')) {
      const d = desktop,
        m = mobile
      await btn(d, '今天好累').click()
      await d.locator('.sheet-choice').waitFor()
      await shot(d, 'bj-model')
      await d.locator('.option-box').last().click()
      await d.locator('.turn-ask').waitFor()
      await shot(d, 'bj-ask')
      await capture(d, '.turn-ask', 'bj-start-detail')
      await btn(d, '只想坐会儿').click()
      await btn(d, '北邮西土城校区').click()
      await d.locator('.turn-recommend').waitFor()
      await shot(d, 'bj-rec')
      await check(d, 'rec')
      await capture(d, '.turn-recommend', 'bj-rec-detail')
      await btn(d, '依据').click()
      await shot(d, 'bj-refs')
      await capture(d, '.sheet-sources', 'bj-refs-detail')
      await btn(d, '关闭').click()
      await d.locator('.agency-entry summary').click()
      await btn(d, '开放与临时闭馆').click()
      await d.locator('.agency-card').waitFor()
      await shot(d, 'bj-consent')
      await capture(d, '.agency-card', 'bj-permission')
      await btn(d, '同意这一次').click()
      await d.getByText('模拟回复', { exact: true }).waitFor()
      await send(d, '周末从北邮出发，带爸妈轻松玩一整天，想去水边，排条路线')
      await shot(d, 'bj-plan')
      await check(d, 'plan')
      if (all || is('export')) await exportsAndStudy(d)
      await btn(m, '今天好累').click()
      await btn(m, '只想坐会儿').click()
      await btn(m, '北邮西土城校区').click()
      await m.locator('.turn-recommend').waitFor()
      await shot(m, 'bj-mobilechat')
      await check(m, 'mobile result')
      await btn(m, '就去这里').click()
      await m.locator('.route-mini').waitFor()
      await btn(m, '查看与调整行程').click()
      await shot(m, 'bj-mobilemap')
      await check(m, 'mobile map')
      await btn(m, '关闭').click()
      await btn(d, '探索北京').click()
      await d.locator('.toast').waitFor({ state: 'hidden' })
      await shot(d, 'bj-explore')
      await btn(d, '地图浏览').click()
      await shot(d, 'bj-browse')
      await btn(d, '对话实验室').click()
      await shot(d, 'bj-compare')
      await capture(d, '.twins', 'bj-compare-detail')
      if (all || is('export')) await blind(d)
      await btn(d, '三轮筛选').click()
      await shot(d, 'bj-lab')
      await sensitivity(d)
      await btn(d, '口语复核').click()
      await d.getByText(/通过数从 14 组变成 40 组/).waitFor()
      await d.getByRole('button', { name: /省略回答与指代/ }).click()
      await d.getByText(/当前只展示两个地点/).waitFor()
      await shot(d, 'bj-language')
      await d.getByRole('button', { name: /约束与反转/ }).click()
      await d.getByText(/没有.??更合适|近处确实/).waitFor()
      await d.locator('.continuity-review summary').click()
      const probe = d.locator('.continuity-review')
      await probe.getByText(/想让人听懂/).waitFor()
      await probe.getByLabel('多轮对话用例').selectOption('C06')
      await probe.getByText(/一直顾着别人/).waitFor()
      await capture(d, '.continuity-review', 'bj-continuity')
      await check(d, 'language')
      await btn(d, '关闭').click()
      console.log('core flows completed')
    }
  }
  assert.equal(errors.length, 0)
  assert.equal(attempts.length, 0)
  console.log('Browser walkthrough ok.')
} catch (e) {
  console.log('Failure', e.message.slice(0, 800))
  if (browser)
    for (const [j, p] of browser
      .contexts()
      .flatMap((c) => c.pages())
      .entries())
      await shot(p, 'err' + j)
  process.exitCode = 1
} finally {
  await browser?.close()
  server.closeAllConnections()
  server.close()
}
