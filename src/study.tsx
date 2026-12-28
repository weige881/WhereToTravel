import { useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  ClipboardCheck,
  FlaskConical,
  RefreshCw,
  Star,
  Download
} from 'lucide-react'
import phrasing from '../data/language.json'
import sim from '../data/experiment.json'
import previousTurns from '../reports/strategy/continuity-2.1.json'
import latestTurns from '../reports/strategy/continuity.json'
import pilot from '../reports/strategy/bupt-pilot.json'
import refine from '../reports/strategy/bupt-refine.json'
import final from '../reports/strategy/bupt-final.json'
import audit from '../reports/strategy/bupt-audit.json'
import regression from '../reports/strategy/bupt-regression.json'
import { download } from './export'
import { asset } from './model'
import { useApp } from './context'

type Version = keyof (typeof sim.examples)[number]['versions']
const label = (v: string) => sim.scores.find((s) => s.version === v)?.name
const stages = [
  ['第一轮 · 确定先问什么', 'form', 'motive', 'picture'],
  ['第二轮 · 减少打扰', 'warm', 'nearby'],
  ['第三轮 · 根据上下文决定是否问', 'gentle', 'scenes']
]
const sessions = [pilot, refine, final, audit, regression]
const phaseLabels = ['初测', '改问法', '扩展场景', '扩区抽查', '修复复测']
const explain = [
  '第一版能调用工具，却把河岸和湖岸混为一类。还在用户说清楚想去树下后继续追问起点。',
  '细分河与湖，允许中途改口。用户说不想再动脑时直接得到推荐，原脚本仍预期追问。保留该次未通过记录。',
  '加入对只想倾诉、站了一整天、雨天看展和临时改口的检查。行为断言不能衡量说话是否自然，仍需真人判断。',
  '新增沙河校区和转乘约束。“特别累”的“别”被当成停止信号，用户说清楚想在树荫下坐，系统却只陪聊。',
  '先判断用户有没有明确的出行要求，再决定是否采用模型建议的陪聊模式。复测包含原失败句、国贸河边和只想倾诉。'
]
function CostExplorer() {
  const [cost, setCost] = useState(100)
  const row = sim.costs.scales.find((v) => v.percent === cost)!
  const sorted = sim.scores
    .map((v, i) => ({ name: v.name, id: v.version, value: row.scores[i] }))
    .sort((x, y) => y.value - x.value)
  const best = sorted.filter((v) => v.value === sorted[0].value)
  const lead = sim.scores.find((s) => s.version === best[0].id)!
  return (
    <details className="cost-explorer">
      <summary>如果不介意多问几句，哪种策略会赢？</summary>
      <p>保留 24 组原对话与结果分，只调整提问带来的扣分。这里的试算不会改变你的偏好，也不会消耗模型额度。</p>
      <div className="cost-rule">
        <label htmlFor="question-cost">
          提问扣分倍率 <b>{(cost / 100).toFixed(2)} 倍</b>
        </label>
        <div className="cost-actions">
          {[
            [0, '只看结果'],
            [50, '扣分减半'],
            [100, '默认'],
            [200, '扣分加倍']
          ].map(([n, title]) => (
            <button key={n} type="button" aria-pressed={cost === n} onClick={() => setCost(Number(n))}>
              {title}
            </button>
          ))}
        </div>
        <input
          type="range"
          min="0"
          max="200"
          step="5"
          id="question-cost"
          value={cost}
          aria-valuetext={(cost / 100).toFixed(2) + ' 倍'}
          onChange={(e) => setCost(+e.currentTarget.value)}
        />
        <div className="spread">
          <small>只看结果</small>
          <small>更在意少问几句</small>
        </div>
      </div>
      <p className="cost-result" aria-live="polite">
        本次最高分为{' '}
        <b>
          {best.map((v) => v.name).join('、')}　{sorted[0].value.toFixed(2)} 分
        </b>
      </p>
      {!sim.eligible.includes(lead.version) && (
        <p className="weight-context">
          「{lead.name}」在 {lead.excess}{' '}
          组中超过了角色愿意回答的次数。即使在这个倍率下总分领先，也未通过低压力筛选。
        </p>
      )}
      <ol>
        {sorted.map((v) => (
          <li key={v.id} className={v.value === sorted[0].value ? 'first' : ''}>
            <span>{v.name}</span>
            <span className="meter" aria-hidden="true">
              <i style={{ width: v.value + '%' }} />
            </span>
            <b>{v.value.toFixed(2)}</b>
          </li>
        ))}
      </ol>
      <p>
        默认评分下，两个入围版本有 {sim.costs.ties} 组同分。剩下的{' '}
        {sim.costs.differences.map((d) => d.id).join('、')}{' '}
        各少问了一句，决定了分差。改动扣分倍率能检验这个选择有多依赖评分规则。
      </p>
    </details>
  )
}
function Table() {
  const { spot } = useApp()
  const top = sim.scores.find((s) => s.version === sim.selected)!
  const rival = sim.scores.find((s) => s.version === (sim.selected === 'scenes' ? 'gentle' : 'scenes'))!
  return (
    <div className="study-table">
      <h3>同一批 24 组模拟情境，比较七种问法</h3>
      <p>
        每位模拟用户都有未向系统公开的期望、可以接受的提问次数和逐项回答。只有问到对应内容，才会交出那句回答。
      </p>
      {stages.map(([heading, ...ids]) => (
        <section key={heading}>
          <h4>{heading}</h4>
          <div className="metric-grid head">
            <span>提问方式</span>
            <span>平均追问</span>
            <span>超量组数</span>
            <span>首选符合</span>
            <span>综合分</span>
          </div>
          {sim.scores
            .filter((v) => ids.includes(v.version))
            .map((v) => (
              <div className={'metric-grid ' + (v.version === sim.selected ? 'winner' : '')} key={v.version}>
                <b>{v.name}</b>
                <span>{v.avg}</span>
                <span>{v.excess}</span>
                <span>
                  {v.hit}/{v.count}
                </span>
                <b>{v.total.toFixed(2)}</b>
              </div>
            ))}
        </section>
      ))}
      <div className="inset">
        <h4>为什么先用「{label(sim.selected)}」</h4>
        <p>
          先检查有没有超过用户愿意回答的次数、重复提问或一口气问几件事。通过这三项的有
          {sim.eligible.map((id) => '「' + label(id) + '」').join('、')}。 两种入围方式分别问了{' '}
          {top.questions} 次和 {rival.questions} 次，综合分相差 {Math.abs(top.total - rival.total).toFixed(2)}{' '}
          分。差距很小，所以保留另一种让个人评分继续检验。
        </p>
        <p>
          另有 {sim.holdout.count} 组复核情境，首选符合 {sim.holdout.hit} 组，平均追问 {sim.holdout.avg}{' '}
          次。模拟器结果只能用来排查策略，不能当作真实用户满意率。
        </p>
      </div>
      <CostExplorer />
      {!!sim.nonHits.length && (
        <details>
          <summary>看看默认问法没选中的 {sim.nonHits.length} 组</summary>
          <p>
            题目先写好了各自能接受的地点。后来收录了更多去处，仍按原名单核算。地点不在名单里，可能是信息不足，也可能是新去处没被列入。
          </p>
          {sim.nonHits.map((r) => (
            <p key={r.id}>
              <b>{r.id}</b>　{r.result ? '实际选了' + spot(r.result)?.name : '未给出合适去处'}，预设去处是
              {r.ideal.map((k) => spot(k)?.name || k).join('、')}。
              {r.id === 'A17'
                ? '明确想带爸妈去公园。双秀公园符合需求，但没写进原名单，仍按未命中计。'
                : !r.result
                  ? '未找到满足要求的方案。'
                  : r.missed.length
                    ? '有期望的环境特征没被问出来。'
                    : '环境标签全部符合。'}
            </p>
          ))}
        </details>
      )}
      <details>
        <summary>分数是怎么算的？</summary>
        <p>
          过程代理分从 100 分起，每问一句减 4 分，超过该角色预设的提问上限每次再减 16 分，重复追问每次减 25
          分，单轮多问每次减 20 分，最低 0 分。
        </p>
        <p>
          结果代理分由目标标签符合率贡献 60 分，首选进入角色接受清单贡献 40
          分。只想聊的角色单独检查是否停止推荐。两项相乘除以 100，再逐组取平均。
        </p>
        <p>
          这一组使用相同的本地识别和地点库，避免模型随机输出干扰问法对照。真实对话用独立的双五星评价，按过程 ×
          结果 × 4 回流。拒绝长期保存不影响对话。
        </p>
      </details>
    </div>
  )
}
type BlindRow = {
  batch: string
  caseId: string
  side: '甲' | '乙'
  version: Version
  process: number
  result: number
  total: number
}
function Replay({ rows, add }: { rows: BlindRow[]; add: (r: BlindRow[]) => void }) {
  const { spot, send } = useApp()
  const [id, pick] = useState('A01')
  const [left, A] = useState<Version>('form'),
    [right, B] = useState<Version>('scenes')
  const eg = sim.examples.find((x) => x.id === id)!
  const [scoring, blind] = useState(false)
  const [swap, mix] = useState(false)
  const [ratings, rate] = useState([0, 0, 0, 0])
  const [reveal, show] = useState(false)
  const reset = () => {
    rate([0, 0, 0, 0])
    show(false)
    mix(crypto.getRandomValues(new Uint8Array(1))[0] > 127)
  }
  const controls = [left, right] as Version[]
  const finish = () => {
    if (reveal || !ratings.every(Boolean)) return
    const batch = crypto.randomUUID()
    add([
      ...rows,
      ...(['甲', '乙'] as const).map((side, i) => ({
        batch,
        caseId: id,
        side,
        version: controls[swap ? 1 - i : i],
        process: ratings[i * 2],
        result: ratings[i * 2 + 1],
        total: ratings[i * 2] * ratings[i * 2 + 1] * 4
      }))
    ])
    show(true)
  }
  const save = () => {
    const csv = [
      '配对编号,情境,顺序,策略,过程,结果,综合分',
      ...rows.map((r) => [r.batch, r.caseId, r.side, r.version, r.process, r.result, r.total].join(','))
    ].join('\r\n')
    download(
      new Blob(['\uFEFF', csv, '\r\n'], { type: 'text/csv;charset=utf-8' }),
      '行遇-课堂盲评-' + rows.length / 2 + '组.csv'
    )
  }
  return (
    <div className="replay">
      <details className="panel-invite">
        <summary>让同学独立打分，下载匿名盲评页</summary>
        <p>
          六组模拟情境，题序和左右位置打乱，评完才公布问法。下载后可离线打开，也能批量合并评分表。只在本机处理。
        </p>
        <a className="secondary small" href={asset('/ratings.html')} download="行遇-课堂盲评.html">
          <Download />
          下载离线盲评页
        </a>
      </details>
      <label className="field">
        选择一个模拟情境
        <select
          value={id}
          onChange={(e) => {
            pick(e.target.value)
            reset()
          }}
        >
          {sim.examples.map((r) => (
            <option key={r.id} value={r.id}>
              {r.id} · {r.versions.scenes.turns[0].input} · {r.versions.scenes.label}
            </option>
          ))}
        </select>
      </label>
      <p>同一角色只回答被问到的内容。盲评时会随机换序，隐藏问法名称。请分别给对话过程和结果打分。</p>
      <div className="twins">
        {[0, 1].map((i) => {
          const k = controls[scoring && swap ? 1 - i : i],
            r = eg.versions[k]
          return (
            <div key={i} className="replay-tile">
              {scoring ? (
                <h4>
                  对话 {i ? '乙' : '甲'}
                  {reveal ? ' · ' + label(k) : ''}
                </h4>
              ) : (
                <label className="field">
                  <select
                    aria-label={i ? '右侧策略' : '左侧策略'}
                    value={k}
                    onChange={(e) => (i ? B : A)(e.target.value as Version)}
                  >
                    {sim.scores.map((v) => (
                      <option value={v.version} key={v.version}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="replay-scroll" key={id + k + String(scoring)} tabIndex={0}>
                {r.turns.map((m, n) => (
                  <div key={n}>
                    <div className="replay-user">{m.input}</div>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>
              {scoring ? (
                <div className="blind-stars">
                  {['问得舒服吗', '结果合适吗'].map((name, j) => (
                    <div key={j}>
                      <small>{name}</small>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          disabled={reveal}
                          aria-label={(i ? '乙' : '甲') + name + n + '星'}
                          onClick={() => rate((a) => a.map((x, pos) => (pos === i * 2 + j ? n : x)))}
                          key={n}
                        >
                          <Star
                            size={16}
                            fill={ratings[i * 2 + j] >= n ? '#ecb456' : 'none'}
                            color={ratings[i * 2 + j] >= n ? '#d79f41' : '#9aaead'}
                          />
                        </button>
                      ))}
                    </div>
                  ))}
                  {reveal && <b>真人本次评分 {ratings[i * 2] * ratings[i * 2 + 1] * 4} / 100</b>}
                </div>
              ) : (
                <div className="spread">
                  <small>{r.n} 次提问</small>
                  <span className="tag">
                    {r.result === 'listen' ? '只聊聊天' : r.result ? spot(r.result)?.name : '未获得建议'}
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {scoring ? (
        <>
          <div className="actions">
            <button className="primary small" disabled={reveal || !ratings.every(Boolean)} onClick={finish}>
              揭晓问法
            </button>
            <button
              className="secondary small"
              onClick={() => {
                reset()
                blind(false)
              }}
            >
              结束盲评
            </button>
            <small>揭晓后计入本次盲评，关闭实验室前可下载。</small>
          </div>
        </>
      ) : (
        <div className="actions">
          <button
            className="secondary small"
            disabled={left === right}
            onClick={() => {
              reset()
              blind(true)
            }}
          >
            <RefreshCw />
            随机换序，开始盲评
          </button>
          <button
            className="primary small"
            onClick={() => void send(eg.versions.scenes.turns[0].input, undefined, undefined, true)}
          >
            自己聊一次 <ArrowRight />
          </button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="blind-summary" aria-live="polite">
          <div>
            <b>已完成 {rows.length / 2} 组盲评</b>
            <small>只含题号、策略、随机配对编号和评分。关闭实验室后清空，不写入账户。</small>
          </div>
          <button className="secondary small" onClick={save}>
            <Download />
            导出评分表
          </button>
        </div>
      )}
    </div>
  )
}
function ContinuityReview() {
  const [id, setId] = useState('C03')
  const row = latestTurns.rows.find((x) => x.id === id)!
  const before = previousTurns.rows.find((x) => x.id === id)!
  const groups = [...new Set(latestTurns.rows.map((x) => x.group))]
  return (
    <details className="continuity-review">
      <summary>
        再看 {latestTurns.count} 组多轮对话 · {previousTurns.passed} → {latestTurns.passed} 组通过
      </summary>
      <p>
        这批情境专门复查倾听、把选择交给小遇、接受推荐和临时改口。每轮沿用上一轮的条件，只比较本地模式下的最后回应和对应状态。
      </p>
      <label>
        选择一组对话
        <select aria-label="多轮对话用例" value={id} onChange={(e) => setId(e.target.value)}>
          {groups.map((group) => (
            <optgroup label={group} key={group}>
              {latestTurns.rows
                .filter((x) => x.group === group)
                .map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.id} · {x.lines.at(-1)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="language-example" key={row.id}>
        <span className="tag">{row.group}</span>
        <b>{row.goals.join(' · ')}</b>
        <p className="user-chain">{row.lines.join(' → ')}</p>
        <div className="twins">
          <div>
            <small>2.1 · {before.misses.length ? '未通过' : '通过'}</small>
            <p>{before.body}</p>
          </div>
          <div>
            <small>当前 · {row.misses.length ? '未通过' : '通过'}</small>
            <p>{row.body}</p>
          </div>
        </div>
      </div>
      <p>这些是发现问题后固定的合成回归题，单独统计，不并入前面的策略筛选，也不代表真实用户评分。</p>
    </details>
  )
}
function Language() {
  const [which, pick] = useState(0)
  const item = phrasing.groups[which]
  return (
    <div className="language-review">
      <h3>一句「后者」，指的是哪一个？</h3>
      <p>
        从停下、倾诉、指代和改口中挑了 {phrasing.count} 组容易误会的合成对话。固定 {phrasing.places}{' '}
        处地点和输入，修改理解规则后，通过数从 {phrasing.before} 组变成 {phrasing.after} 组。
      </p>
      <div className="language-groups">
        {phrasing.groups.map((v, i) => (
          <button type="button" aria-pressed={which === i} key={v.name} onClick={() => pick(i)}>
            <b>{v.name}</b>
            <span>
              {v.before} → {v.after} / {v.total}
            </span>
          </button>
        ))}
      </div>
      <p>每类展开两个原例，显示最后一轮实际回复。这里用的是本地对话。</p>
      <section key={which}>
        {item.examples.map((x) => (
          <div className="language-example" key={x.id}>
            <span className="tag">{x.id}</span>
            <b>{x.goal}</b>
            <p className="user-chain">
              {x.lines.map((m, i) => (
                <span key={i}>
                  {i > 0 && (
                    <span className="chain-arrow" aria-hidden="true">
                      {' '}
                      →{' '}
                    </span>
                  )}
                  {m}
                </span>
              ))}
            </p>
            {x.prompt && <p>上一轮问的是「{x.prompt}」</p>}
            <div className="twins">
              <div>
                <small>修改前</small>
                <p>{x.old}</p>
              </div>
              <div>
                <small>修改后</small>
                <p>{x.now}</p>
              </div>
            </div>
          </div>
        ))}
      </section>
      <ContinuityReview />
      <div className="inset">
        <b>这些数字能说明什么？</b>
        <p>
          这是针对已知难点反复修改的开发题，只能说明这些场景现在如何处理。当前 {phrasing.currentPlaces}{' '}
          处地点版复跑通过 {phrasing.current}/{phrasing.count}
          。真人是否舒服、遇到新说法能否听懂，还要单独验证。
        </p>
      </div>
    </div>
  )
}
function Campus() {
  const [phase, ch] = useState(sessions.length - 1)
  const r = sessions[phase],
    ms = r.rows.map((x) => x.meta.ms || 0).sort((a, b) => a - b)
  const median = (ms[Math.floor((ms.length - 1) / 2)] + ms[Math.floor(ms.length / 2)]) / 2
  return (
    <div className="campus">
      <h3>真实校内 API · 合成测试用语</h3>
      <p>
        五轮都固定使用 Qwen4-35B-A3B 与 low 推理，合计 {sessions.reduce((a, b) => a + b.calls, 0)}{' '}
        次调用，回执 {sessions.reduce((a, b) => a + b.tokens, 0).toLocaleString()} tokens。
        {sessions.reduce((a, b) => a + b.passed, 0)}{' '}
        次通过预设行为检查。不同轮次题目不同，不能把通过率变化当作受控提升。
      </p>
      <div className="select-pills">
        {sessions.map((v, i) => (
          <button key={i} className={phase === i ? 'chosen' : ''} onClick={() => ch(i)}>
            {phaseLabels[i]} · {v.passed}/{v.calls}
          </button>
        ))}
      </div>
      <div className="inset">
        <b>
          {r.received}/{r.calls} 有效回执　中位 {(median / 1000).toFixed(2)} 秒
        </b>
        <p>{explain[phase]}</p>
      </div>
      {r.rows.map((x, i) => (
        <details key={i} className={'actual ' + (x.pass ? '' : 'miss')}>
          <summary>
            {x.pass ? '通过' : '未通过'} · {x.text}
          </summary>
          <p>{x.body}</p>
          <small>
            预期 {x.expect} · 得到 {x.actual} · {x.meta.tokens} tokens · {x.meta.ms} ms
          </small>
        </details>
      ))}
    </div>
  )
}
export function Study() {
  const [page, set] = useState(0)
  const [rows, add] = useState<BlindRow[]>([])
  return (
    <div className="study">
      <div className="study-lead">
        <FlaskConical />
        <div>
          <h3>同一句「我好累」，会走向哪里？</h3>
          <p>拿相同的场景比较不同问法，再用真实网关检查工具调用和回复。</p>
        </div>
      </div>
      <div className="tab-bar">
        {['同题对照与盲评', '三轮筛选', '北邮实测', '口语复核'].map((n, i) => (
          <button key={i} className={page === i ? 'current' : ''} onClick={() => set(i)}>
            {n}
          </button>
        ))}
      </div>
      {page === 0 ? (
        <Replay rows={rows} add={add} />
      ) : page === 1 ? (
        <Table />
      ) : page === 2 ? (
        <Campus />
      ) : (
        <Language />
      )}
    </div>
  )
}
