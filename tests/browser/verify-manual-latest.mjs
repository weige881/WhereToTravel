import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const url = pathToFileURL(resolve('人工验收/行遇-逐项验收.html')).href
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
  const btn = (k, v) => $('#test-' + k + ' [data-set="' + v + '"]')
  assert.equal(await $('article').count(), 14)
  assert.equal(await $('#modules button').count(), 19)
  await p.screenshot({ path: 'artifacts/browser/latest-manual1.png' })
  await btn('A01', '通过').click()
  await btn('A02', '失败').click()
  await $('#test-A02 textarea').fill('虚构测试 <img>甲\\n第二段')
  await $('#test-A03 select').selectOption('阻塞')
  await $('#test-A04 select').selectOption('不适用')
  await p.reload()
  assert.equal(await $('#test-A01 select').inputValue(), '通过')
  assert.equal(await $('#test-A02 textarea').inputValue(), '虚构测试 <img>甲\\n第二段')
  assert.match(await $('#counts').innerText(), /2 \/ 287/)
  const download = async (n, dest) => {
    const [down] = await Promise.all([p.waitForEvent('download'), click(n)])
    await down.saveAs('artifacts/browser/' + dest)
    return fs.readFile('artifacts/browser/' + dest, 'utf8')
  }
  const json = await download('#export', 'qa-progress.json')
  const txt = await download('#issue', 'qa-issues.txt')
  assert.equal(Object.keys(JSON.parse(json).records).length, 4)
  assert.ok(txt.includes('A02') && txt.includes('A03') && !txt.includes('A04　'))
  await btn('A02', '通过').click()
  assert.equal(await $('#test-A02 select').inputValue(), '复测通过')
  p.on('dialog', async (d) => d.accept())
  await $('#upload').setInputFiles('artifacts/browser/qa-progress.json')
  await p.waitForFunction(() => document.querySelector('#test-A02 select').value === '失败')
  await click('#modules [data-id=""]')
  assert.equal(await $('article').count(), 288)
  const duplicates = await p.evaluate(() => {
    let ids = [...document.querySelectorAll('[id]')].map((el) => el.id)
    return ids.filter((k, i) => ids.indexOf(k) !== i)
  })
  assert.deepEqual(duplicates, [])
  await $('#find').fill('C05')
  assert.equal(await $('article').count(), 1)
  await $('#find').fill('')
  await $('#status').selectOption('issues')
  assert.equal(await $('article').count(), 2)
  await click('#reset')
  await $('#level').selectOption('P0')
  assert.equal(await $('article').count(), 80)
  await click('#reset')
  await $('#mode').selectOption('北邮额度')
  assert.equal(await $('article').count(), 5)
  await click('#reset')
  for (let w of [320, 375, 768, 1024, 1280, 1920]) {
    await p.setViewportSize({ width: w, height: w < 768 ? 820 : 960 })
    const r = await p.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      tiles: [...document.querySelectorAll('article')]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.id)
    }))
    console.log(w, r)
    assert.ok(r.over <= 1 && r.tiles.length === 0)
    if (w === 375) {
      await p.evaluate(() => scrollTo(0, 0))
      await p.screenshot({ path: 'artifacts/browser/latest-manual2.png' })
    }
  }
  await p.setViewportSize({ width: 1280, height: 900 })
  await click('#modules [data-id="A"]')
  await click('#test-A01 .next')
  await click('#test-A14 .next')
  assert.ok((await $('#title').innerText()).startsWith('B'))
  await click('#modules [data-id="Q"]')
  assert.equal(await $('article').count(), 7)
  await click('#modules [data-id="R"]')
  assert.equal(await $('article').count(), 13)
  await click('#modules [data-id=""]')
  await p.emulateMedia({ media: 'print' })
  await p.pdf({
    path: 'artifacts/browser/manual-v21-check.pdf',
    format: 'A4',
    preferCSSPageSize: true,
    printBackground: true
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(calls, [])
  console.log('Full checklist OK')
} finally {
  await br.close()
}
