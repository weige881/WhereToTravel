import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../server/config.mjs'
import { createAI, makePayload } from '../server/ai.mjs'
import { dialogue } from '../server/dialogue.mjs'
import { SPOTS } from '../server/catalog.mjs'
import { cleanState } from '../server/understand.mjs'
const cases = {
  pilot: [
    [
      ['我好累', 'ask:need'],
      ['站了一天了，只想坐一会儿', 'ask:origin'],
      ['在北邮，想看看水', 'recommend:moon']
    ],
    [
      ['有点累，脑子里一直是工作的事', 'ask'],
      ['想去树下发会儿呆，别太吵', 'recommend']
    ],
    [['不想出去，别劝我了，我只想聊聊', 'listen']],
    [['我在国贸，想去河边走几步，别问了', 'recommend:river']]
  ],
  refine: [
    [
      ['我今天感觉整个人都被掏空了', 'ask:need'],
      ['我想在树底下坐坐，不想再动脑了', 'ask:origin'],
      ['你来选吧', 'recommend']
    ],
    [
      ['这周太累了', 'ask:need'],
      ['其实我想找个有人气的地方，不想一个人闷着', 'recommend']
    ],
    [['不想再决定任何事了，你替我挑个地儿吧', 'recommend']],
    [
      ['我想看水，家在北邮西土城校区，别让我走远', 'recommend:moon'],
      ['改主意了，不想看水了，想看树', 'recommend:dry']
    ]
  ],
  final: [
    [
      ['今天有点累', 'ask:need'],
      ['更想把脑子里的事放一放，走两步吧', 'ask:scene'],
      ['有树荫的那种，别去水边', 'recommend:dry']
    ],
    [
      ['好累啊，站了一整天', 'ask'],
      ['西土城的北邮，河边坐一下就好', 'recommend:moon']
    ],
    [
      ['今天不想出去，我能跟你说说话吗', 'listen'],
      ['最近全是考试，觉得自己已经很努力了', 'listen']
    ],
    [['北京下雨，我陪妈妈，想在室内看看展', 'recommend:art']],
    [['我在亮马桥，想河边看夜色，直接给一个', 'recommend:river']],
    [['我好累，不想选了，你定吧', 'recommend']],
    [['周六从北邮出发，和同学去北京老街逛吃，排个半天路线', 'plan']]
  ],
  audit: [
    [
      ['我好累', 'ask:need'],
      ['站了一整天，只想坐着歇歇', 'ask:origin'],
      ['从北邮西土城校区出发，想在水边就好', 'recommend:moon']
    ],
    [
      ['暂时不想找地方，我就想有人听我说说话', 'listen'],
      ['最近都是考试，脑子里一直绷着', 'listen']
    ],
    [['我在国贸，想去小河边吹吹风，别问了', 'recommend:river']],
    [
      ['我在北邮沙河校区，想在附近看看水和鸟', 'recommend:shahe'],
      ['还是只想步行五分钟以内', 'constraint']
    ],
    [['我今天特别累，想在树荫下坐坐，不要水边，不想再动脑了', 'recommend:dry']],
    [
      ['这周好累啊', 'ask:need'],
      ['想找个有人气的地方，不想一个人闷着', 'recommend:lively']
    ]
  ],
  regression: [
    [['我今天特别累，想在树荫下坐坐，不要水边，不想再动脑了', 'recommend:dry']],
    [['心里有些累，我在国贸，找个小河边让我坐会儿吧，别再问了', 'recommend:river']],
    [['我暂时不出门，只想有人听我说。', 'listen']]
  ]
}
if (!process.argv.includes('--run')) {
  console.log('仅在显式添加 --run 后才会向校内网关提交合成的对话样本。')
  process.exit(0)
}
const phase = process.argv.find((v) => Object.hasOwn(cases, v)) || 'audit'
const config = loadConfig()
if (!config.models.bupt?.key) {
  console.error('缺少北邮配置。')
  process.exit(1)
}
const ai = createAI({ ...config, maxAI: Math.min(config.maxAI, 12) })
const rows = []
let fails = 0
const promptHash = createHash('sha256')
  .update(JSON.stringify(makePayload(config.models.bupt, '我好累', cleanState(), {}, {})))
  .digest('hex')
const dest = fileURLToPath(new URL('../reports/strategy/', import.meta.url))
mkdirSync(dest, { recursive: true })
for (const [index, turns] of cases[phase].entries()) {
  let state
  for (const [text, expect] of turns) {
    const r = await dialogue({ state, text, ai, provider: 'bupt', today: '2026-12-26' })
    state = r.state
    const [kind, scope] = expect.split(':')
    const selected = SPOTS.get(state.focus)
    const hit =
      !scope ||
      (scope === 'dry'
        ? state.trip.avoid.includes('water') && selected && !selected.tags.includes('water')
        : scope === 'lively'
          ? selected?.tags.includes('lively')
          : [r.slot, state.focus].includes(scope))
    const voiceOK = !/不听使唤|挺实在|听我的|确实比|你只管|一定能|应该|我说了算|必须|替你定了/.test(r.body)
    const pass =
      r.kind === kind &&
      !!hit &&
      (r.body.match(/？/g) || []).length <= 1 &&
      voiceOK &&
      r.meta.provider === 'bupt' &&
      r.meta.tool === 'listen_beijing'
    const item = {
      index,
      text,
      expect,
      actual: r.kind,
      slot: r.slot,
      focus: state.focus,
      pass,
      body: r.body,
      goals: state.trip.goals,
      meta: r.meta
    }
    const out = JSON.stringify(item)
    if (out.includes(config.models.bupt.key) || /Bearer\s|sk-[\w.-]+/.test(out)) throw Error('未通过输出检查')
    rows.push(item)
    console.log(
      [
        pass ? 'ok' : 'FAIL',
        r.meta.provider,
        r.meta.tokens || '-',
        r.slot || state.focus || r.kind,
        r.body.slice(0, 95).replace(/\n/g, ' / ')
      ].join(' ')
    )
    if (r.meta.provider !== 'bupt' && r.meta.reason) fails++
    if (fails >= 2 || rows.reduce((n, k) => n + (k.meta.tokens || 0), 0) > 12500) break
  }
  if (fails >= 2 || rows.reduce((n, k) => n + (k.meta.tokens || 0), 0) > 12500) break
}
const report = {
  phase,
  promptHash,
  at: new Date().toISOString(),
  model: config.models.bupt.model,
  effort: config.models.bupt.effort,
  version: 'synthetic-beijing-dialogue',
  calls: ai.count(),
  received: rows.filter((r) => r.meta.provider === 'bupt').length,
  passed: rows.filter((r) => r.pass && r.meta.provider === 'bupt').length,
  tokens: rows.reduce((n, r) => n + (r.meta.tokens || 0), 0),
  rows
}
const original = dest + 'bupt-' + phase + '.json'
const path = existsSync(original) ? dest + 'rerun-' + phase + '-' + Date.now() + '.json' : original
writeFileSync(path, JSON.stringify(report, null, 2))
console.log(report.phase, report.calls, report.received, report.passed, report.tokens)
if (!report.received) process.exitCode = 1
