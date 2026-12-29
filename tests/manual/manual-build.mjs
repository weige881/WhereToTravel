import { cases, groups } from './manual-cases.mjs'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
const root = resolve('人工验收')
mkdirSync(root, { recursive: true })
const title = '行遇北京版 · 人工测试清单'
const id = 'beijing-2.2.1-20261229-38'
const list = groups.map((g) => ({ ...g, rows: cases.filter((x) => x.group === g.letter) }))
assert.equal(new Set(cases.map((t) => t.id)).size, cases.length)
assert.ok(cases.every((t) => !Object.values(t).some((v) => String(v).includes('undefined'))))
const notes = [
  '测试基线为 2026 年 12 月 29 日的行遇 2.2.1 北京版，5 区、38 处地点。所有用例初始未测。操作列的〔〕表示可输入的原话，箭头表示等上一轮回复后再继续。',
  '第一次请按 A01 至 A14 连续走主演示。完整验收按 A 至 T 逐组执行。P0 先测主线与高影响问题，P1 常规验收，P2 细节与扩展复核。筛选后如遇依赖项，先完成该组准备或按引用编号还原状态。',
  '默认以访客使用本机完整版，选择「仅用本地对话」。新测试按组内说明重开对话。不要用真实姓名、密码、电话或私聊内容测试，不要截图账号凭证。演示账号请用可丢弃的甲、乙。所有机构项目只测试本机模拟服务。',
  '只有 O02 到 O06 主动选择北邮 AI 时可能消耗校内额度。天气、外站链接需网络。没有相应授权、配额、设备或参与者时标为阻塞或不适用，附原因，不计作通过。',
  '结果使用未测、通过、失败、阻塞、不适用、待复测、复测通过。操作与预期不符就记失败，原话不同但意思和动作一致可通过。参考路线会随日期和个人条件变化，先核对时间、交通和明确限制。',
  '问题记录建议包含编号、浏览器版本、窗口宽度、模式、实际现象、可复现的虚构输入和截图名。示例为 C05，Chrome，1440 宽，本地，明确要树荫却只继续陪聊，连续两次可复现。原失败复测时保留原备注。',
  '可用「读取备份」选择 2.0、2.1 或 2.2.0 导出的进度文件。旧结果和备注只带入当前版本尚无记录的编号，旧结论标为待复测。同一浏览器原位置升级时，可在测试约定中点「找回本机旧版进度」。新版本独立保存，不会自动读取旧清单。',
  '自动测试和课堂盲评是不同来源的证据，不能代替本人逐项操作。当前清单按本机项目说明、界面、地点目录、回放和测试用例整理。'
]
const md = [
  '# ' + title,
  '',
  '共 ' +
    cases.length +
    ' 项 · ' +
    groups.length +
    ' 个模块　[打开当前网站](http://127.0.0.1:4282/)　[单文件离线体验](../行遇-离线体验.html)',
  '',
  ...notes.map((n, i) => i + 1 + '. ' + n),
  '',
  '## 验收顺序',
  '',
  ...list.map((g) => '- ' + g.letter + '　' + g.name + '（' + g.rows.length + ' 项）'),
  ''
]
for (const g of list) {
  md.push('## ' + g.letter + '　' + g.name, '', g.setup, '')
  for (const t of g.rows) {
    md.push(
      '- [ ] **' + t.id + '　' + t.title + '**　' + t.priority + ' · ' + t.mode,
      '  - ' + t.action,
      '  - 通过标准　' + t.want,
      '  - 结果与备注　________________',
      ''
    )
  }
}
const handout = resolve(root, '行遇-人工全量测试清单.md')
const previous = existsSync(handout) ? readFileSync(handout, 'utf8').replaceAll('\r', '') : null
const blank21 = 'e2edeeab8862c3093aca5ff4a5c71c50394cbbd610527e0a30ed096fc20ed262'
const blank22 = 'f7c3c4b29dbd0909dc15d7394d9ebc29f48fcf47365131054d1a52815f1b551b'
if (previous == null || [blank21, blank22].includes(createHash('sha256').update(previous).digest('hex')))
  writeFileSync(handout, md.join('\n'))
else if (previous !== md.join('\n')) {
  const target = resolve(root, '行遇-人工全量测试清单-新版空表.md')
  if (!existsSync(target)) writeFileSync(target, md.join('\n'))
  console.log('保留已有清单与备注。新版空表单独保存，不覆盖手工记录。')
}
const src = resolve('tests/manual/manual.html')
if (existsSync(src)) {
  const page = readFileSync(src, 'utf8').replace('/*__DATA__*/', () =>
    JSON.stringify({ groups, cases, notes, title, id }).replaceAll('<', '\\u003c')
  )
  writeFileSync(resolve(root, '行遇-逐项验收.html'), page)
}
console.log(title, cases.length, groups.length)
