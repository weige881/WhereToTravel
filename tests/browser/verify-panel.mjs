import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const url = pathToFileURL(resolve(process.argv[2] || 'public/ratings.html')).href
await fs.mkdir('artifacts/browser', { recursive: true })
const br = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true,
  args: ['--disable-background-networking', '--no-first-run', '--disable-sync']
})
let errors = [],
  calls = []
try {
  const p = await br.newPage({
    viewport: { width: 1440, height: 990 },
    locale: 'zh-CN',
    acceptDownloads: true
  })
  p.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) calls.push(r.url().split('?')[0])
  })
  p.setDefaultTimeout(5000)
  await p.context().setOffline(true)
  await p.goto(url)
  const $ = (s) => p.locator(s)
  const click = (s) => $(s).first().click()

  const shot = async (name) =>
    await p.screenshot({ path: 'artifacts/browser/bj-panel-' + name + '.png', fullPage: true })
  const width = async (w = 1440) => {
    await p.setViewportSize({ width: w, height: 940 })
    const overflow = await p.evaluate(() => document.body.scrollWidth > window.innerWidth + 1)
    assert(!overflow, 'overflow ' + w)
  }
  await shot('intro')
  for (let w of [320, 375, 768, 1280, 1440]) await width(w)
  await click('#start')
  const vote = async (j, n) => {
    const loc = $('input[name=v' + j + '][value="' + n + '"]')
    await loc.check()
  }
  for (let i = 0; i < 6; i++) {
    assert(!/情境二选一|行程条件优先|听懂再问|综合分/.test(await $('body').innerText()))
    assert(await $('#next').isDisabled())
    if (!i) {
      for (let w of [320, 390]) await width(w)
      await shot('mobile')
      await width()
      await shot('case')
    }
    for (let j = 0; j < 4; j++) await vote(j, 5 - (j % 3))
    if (i === 1) {
      await click('#prev')
      assert.equal(await $('input:checked').count(), 4)
      await click('#next')
      assert.equal(await $('input:checked').count(), 4)
    }
    assert(await $('#next').isEnabled())
    await click('#next')
  }
  await shot('result')
  const download = async (s) => {
    let [d] = await Promise.all([p.waitForEvent('download'), click(s)])
    return await fs.readFile(await d.path())
  }
  const bytes = await download('#save')
  const lines = bytes.toString('utf8').trim().split(/\r?\n/).slice(1)
  assert.equal(lines.length, 12)
  assert.equal(lines.filter((v) => v.includes('甲,scenes,')).length, 3)
  assert.equal(new Set(lines.map((v) => v.split(',')[0])).size, 6)
  for (let w of [320, 390, 768, 1280]) await width(w)
  p.once('dialog', async (d) => await d.accept())
  await click('#restart')
  await click('#research')
  const file = (buffer, name) => ({ buffer, mimeType: 'text/csv', name: name + '.csv' })
  await $('#csv').setInputFiles([file(bytes, 'a'), file(bytes, 'b')])
  await $('#saveSummary').waitFor()
  assert((await $('#out').innerText()).includes('6 组有效配对，跳过 6 组重复配对'))
  const table = await download('#saveSummary')
  assert.equal(table.toString().trim().split(/\r?\n/).length, 5)
  await shot('merged')
  await $('#csv').setInputFiles([
    file(bytes, 'a'),
    file(Buffer.from(bytes.toString().replace('5,4,80', '5,3,60')), 'b')
  ])
  await p.waitForFunction(() => document.querySelector('#out').innerText.includes('不同分数'))
  assert.equal(await $('#saveSummary').count(), 0)
  await $('#csv').setInputFiles([file(bytes, 'a'), file(Buffer.from('Unknown'), 'b')])
  await p.waitForFunction(() => document.querySelector('#out').innerText.includes('表头不符'))
  assert.equal(await $('#saveSummary').count(), 0)
  assert.deepEqual(errors, [])
  assert.deepEqual(calls, [])
  console.log(
    '6 组均走通，换序平衡，上一题保留，评分前不揭晓，12 行匿名导出，去重与冲突校验正常，离线无外部请求，屏宽 320–1440。'
  )
} finally {
  await br.close()
}
