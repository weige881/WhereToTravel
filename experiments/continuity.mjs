// Fixed synthetic conversations. These probe the last response and its state.
// Keep separate from the strategy selection, holdout and user ratings.
import { dialogue } from '../server/dialogue.mjs'
import { SPOTS } from '../server/catalog.mjs'
export const scenarios = [
  ['C01', '想被听见', ['我好累', '我也说不清，我不想说话'], ['倾听', '没有催促']],
  ['C02', '想安静', ['我好累', '我没力气解释了，能安静一会儿吗'], ['倾听', '没有催促']],
  ['C03', '想被听见', ['我好累', '有没有人能懂我'], ['倾听', '回应理解']],
  ['C04', '想安静', ['我好累', '别让我选了，今天真的什么都不想干'], ['倾听', '没有催促']],
  ['C05', '想被听见', ['好累', '我只是想找个人说几句话'], ['倾听']],
  ['C06', '想被听见', ['我好累', '平时一直在照顾别人，今天也想被照顾一下'], ['倾听', '回应照顾']],
  ['C07', '想安静', ['好累', '不想动，也不想做选择'], ['倾听', '没有催促']],
  ['C08', '想被听见', ['好累', '我想听你说说就好'], ['倾听', '没有催促']],
  ['C09', '把选择交给小遇', ['我好累', '我不想说原因，直接帮我挑吧'], ['只选一处']],
  ['C10', '把选择交给小遇', ['我好累', '这都不重要，直接替我选吧'], ['只选一处']],
  ['C11', '接受或收尾', ['我好累', '无所谓', '都行吧'], ['保持选择', '没有催促']],
  ['C12', '接受或收尾', ['我好累', '不知道', '随便'], ['保持选择', '没有催促']],
  ['C13', '接受或收尾', ['我好累', '想坐会儿', '北邮', '行'], ['保持选择', '没有催促']],
  ['C14', '接受或收尾', ['我好累', '想坐会儿', '北邮', '那算了，不太想去了'], ['停下来', '没有催促']],
  ['C15', '重新出发', ['我好累', '先聊聊', '还是想出去，在北邮旁边坐着看看水'], ['恢复出行', '有水']],
  ['C16', '重新出发', ['我很累，想找个能一个人安静坐着的地方，不想跟任何人说话'], ['同意找地方', '能坐']],
  [
    'C17',
    '重新出发',
    ['我今天不想出门，听我说说吧', '嗯', '现在想出去了，去条小河边吹风'],
    ['恢复出行', '有水']
  ],
  ['C18', '范围与改口', ['从北邮走过去，找个阴凉的小公园，不想在水边'], ['避开水边', '有树荫']],
  ['C19', '范围与改口', ['想去人少有树荫的地方，不要在河边或湖边'], ['避开河湖', '有树荫']],
  [
    'C20',
    '范围与改口',
    ['今晚七点半想找个有灯的地方，不想在黑漆漆的水边走'],
    ['晚七点半', '避开水边', '不保证照明']
  ],
  [
    'C21',
    '范围与改口',
    ['北邮出发去水边坐坐', '不想看水了，换一个有树荫的地方', '还是想坐在河边'],
    ['两次改口']
  ],
  ['C22', '范围与改口', ['北邮旁边小河散散步', '别去公园了', '现在又可以去公园了'], ['允许再去公园']],
  [
    'C23',
    '范围与改口',
    ['我好累', '不是腿累，是脑子停不下来', '找个安静的小河边'],
    ['没有强加少走路', '有水']
  ],
  ['C24', '范围与改口', ['我好累', '不想坐着，想一个人慢慢走', '不要去水边'], ['避开水边', '想走一走']],
  ['C25', '范围与改口', ['好累', '我就想有点人气，但不想和人说话'], ['有人气']],
  ['C26', '范围与改口', ['好累', '心累，不怕走路', '我在国贸，不想坐车'], ['没有强加少走路', '按步行']],
  [
    'C27',
    '重新出发',
    ['北邮附近想找个安静的地方坐一下', '我只想听你说，不想出去玩了', '那里真的人很少吗'],
    ['恢复事实回答']
  ],
  ['C28', '范围与改口', ['我最近有点累总想找个公园', '我们这次不带孩子，是两个人约会'], ['约会同行']],
  ['C29', '范围与改口', ['想去看看水，离国贸别太远'], ['有水', '以国贸为起点']],
  ['C30', '范围与改口', ['不想去水边，去有树荫的公园', '别再推荐公园了，找个胡同'], ['避开水边', '避开公园']]
]
const tags = (r) => SPOTS.get(r.subject)?.tags || []
const offers = (r, key) => r.kind === 'recommend' && tags(r).includes(key)
const checks = {
  倾听: (r) =>
    r.kind === 'listen' && !r.subject && !r.plan && !r.memory?.items?.length && !/[?？]/.test(r.body),
  没有催促: (r) => !r.choices.length && !/[?？]/.test(r.body),
  回应理解: (r) => /懂|理解|听/.test(r.body) && !/地点|一处|地铁/.test(r.body),
  回应照顾: (r) => /照顾|顾着|操心/.test(r.body),
  只选一处: (r) => r.kind === 'recommend' && r.state.recommendations.length === 1 && !/[?？]/.test(r.body),
  保持选择: (r, p) =>
    p.kind === 'recommend' &&
    r.kind === 'pause' &&
    r.state.focus === p.subject &&
    !r.subject &&
    p.body !== r.body,
  停下来: (r) => ['pause', 'listen'].includes(r.kind) && !r.subject,
  恢复出行: (r, p) => p.kind === 'listen' && r.kind === 'recommend' && r.state.mode === 'trip',
  同意找地方: (r) => ['ask', 'recommend'].includes(r.kind) && r.state.mode === 'trip',
  能坐: (r) => r.effective.goals.includes('sit') && (r.kind === 'ask' || offers(r, 'sit')),
  有水: (r) => offers(r, 'water'),
  有树荫: (r) => offers(r, 'green'),
  避开水边: (r) =>
    r.effective.avoid.includes('water') &&
    !r.effective.goals.includes('water') &&
    r.state.recommendations.every((id) => !SPOTS.get(id).tags.includes('water')),
  避开河湖: (r) =>
    ['riverbank', 'lakeside'].every(
      (k) => r.effective.avoid.includes(k) || r.effective.avoid.includes('water')
    ) &&
    !r.effective.goals.includes('water') &&
    !tags(r).includes('water'),
  晚七点半: (r) => r.effective.start === 1170 && r.effective.date === '2026-12-26',
  不保证照明: (r) =>
    r.kind === 'constraint' ||
    (r.kind === 'recommend' && /无法确认|不确定|不能确认|没有.*照明|没法确认/.test(r.body)),
  两次改口: (r, p) => checks.避开水边(p) && offers(r, 'riverbank') && !r.effective.avoid.includes('water'),
  允许再去公园: (r, p) =>
    p.effective.noParks === true &&
    !r.effective.noParks &&
    r.effective.park === true &&
    r.kind === 'recommend',
  没有强加少走路: (r) =>
    !r.effective.short && !r.effective.avoid.includes('walk') && !r.effective.goals.includes('sit'),
  想走一走: (r) => r.effective.goals.includes('walk') && r.effective.need === 'move',
  有人气: (r) => r.effective.need === 'energy' && offers(r, 'lively'),
  按步行: (r) => r.effective.walkOnly === true && r.effective.origin === '国贸',
  恢复事实回答: (r, p) =>
    p.kind === 'listen' && r.kind === 'answer' && r.fact === 'crowd' && r.subject === p.state.focus,
  约会同行: (r) => r.effective.party === 'pair' && r.effective.need === 'company',
  以国贸为起点: (r) => r.effective.origin === '国贸' && r.effective.near,
  避开公园: (r) =>
    r.effective.noParks && r.kind === 'recommend' && !SPOTS.get(r.subject).name.includes('公园')
}
export async function runContinuity() {
  const rows = []
  for (const [id, group, lines, goals] of scenarios) {
    let previous, result
    const trace = []
    for (const text of lines) {
      previous = result
      result = await dialogue({ text, state: previous?.state, today: '2026-12-26', provider: 'local' })
      trace.push(result.kind)
    }
    const misses = goals.filter((k) => !checks[k](result, previous))
    rows.push({ id, group, lines, goals, trace, body: result.body, misses })
  }
  return { count: rows.length, passed: rows.filter((row) => !row.misses.length).length, rows }
}
