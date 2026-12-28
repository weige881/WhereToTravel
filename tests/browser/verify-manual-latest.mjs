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
  assert.equal(await $('#modules button').count(), 20)
  await p.screenshot({ path: 'artifacts/browser/latest-manual1.png' })
  await btn('A01', '通过').click()
  await btn('A02', '失败').click()
  await $('#test-A02 textarea').fill('虚构测试 <img>甲\\n第二段')
  await $('#test-A03 select').selectOption('阻塞')
  await $('#test-A04 select').selectOption('不适用')
  await p.reload()
  assert.equal(await $('#test-A01 select').inputValue(), '通过')
  assert.equal(await $('#test-A02 textarea').inputValue(), '虚构测试 <img>甲\\n第二段')
  assert.match(await $('#counts').innerText(), /2 \/ 319/)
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
  assert.equal(await $('article').count(), 320)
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
  assert.equal(await $('article').count(), 90)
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
  await click('#modules [data-id="S"]')
  assert.equal(await $('article').count(), 28)
  await click('#modules [data-id="K"]')
  assert.equal(await $('article').count(), 19)
  assert.match(await $('#test-K09').innerText(), /票务与收费/)
  assert.match(await $('#test-K16').innerText(), /宠物/)
  const importProgress = (version, records) =>
    $('#upload').setInputFiles({
      name: 'previous.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ version, group: 'K', records }))
    })
  const old = { status: '通过', note: '虚构的上一版备注 <img>', at: '2026-12-28T10:00:00Z' }
  await importProgress('beijing-2.0.0-20261228-30', { A02: old, K10: old })
  await $('#test-K10 .previous').waitFor()
  assert.equal(await $('#test-K10 select').inputValue(), '待复测')
  assert.equal(await $('#test-K10 textarea').inputValue(), old.note)
  assert.equal(await $('#test-K10 img').count(), 0)
  await btn('K10', '通过').click()
  await importProgress('beijing-2.1.0-20261228-38', { K10: old, R10: { ...old, status: '失败' } })
  await $('#test-R10 .previous').waitFor()
  await p.reload()
  assert.match(await $('#test-R10 .previous').innerText(), /2.1.0 · 失败/)
  const twice = JSON.parse(await download('#export', 'qa-merged.json'))
  assert.equal(twice.records.A02.status, '失败')
  assert.equal(twice.records.K10.status, '复测通过')
  assert.equal(twice.records.K10.previous.version, 'beijing-2.0.0-20261228-30')
  assert.equal(twice.records.R10.status, '待复测')
  assert.equal(Object.keys(twice.records).length, 6)
  await importProgress('beijing-2.0.0-20261228-30', { S01: old })
  await p.getByText(/无法读取，请选择/).waitFor()
  const intact = JSON.parse(await download('#export', 'qa-merged-unchanged.json'))
  assert.deepEqual(intact.records, twice.records)
  await click('#modules [data-id=""]')
  await p.emulateMedia({ media: 'print' })
  await p.pdf({
    path: 'artifacts/browser/manual-v22-check.pdf',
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
