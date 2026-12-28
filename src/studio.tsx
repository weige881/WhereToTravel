import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleCheck,
  Clock3,
  CloudUpload,
  Code2,
  ExternalLink,
  FlaskConical,
  Landmark,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Unplug,
  UserRound
} from 'lucide-react'
import { useApp } from './context'
import { api } from './transport'
import { errorText, TOPICS, type Account, type Agency, type AgentReply, type AgencyDraft } from './model'
import { FullVersion } from './overlays'
const examples: Record<string, string> = {
  cost: '哪里可以核对门票和减免条件？',
  transit: '如何查询公共交通和开放入口？',
  rest: '带家人散步时，哪里可以歇脚？',
  story: '附近有可以了解本地风物的展览吗？',
  hours: '周一是否开放，应该在哪里查看最新公告？',
  event: '这周末有大型活动或临时交通管制吗？',
  access: '从哪个入口走台阶比较少？'
}
const demos = [
  ['demo://guide', '本地示例 · 正常返回'],
  ['demo://invalid', '异常示例 · 返回为空'],
  ['demo://slow', '异常示例 · 模拟超时']
]
export function Studio() {
  const { data, account, open, toast, send } = useApp()
  const [invite, change] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState('')
  const [saved, set] = useState<Agency | null>(null),
    [topic, select] = useState('hours'),
    [question, write] = useState(examples.hours)
  const [name, rename] = useState('海淀慢游助手'),
    [city, area] = useState('haidian'),
    [endpoint, url] = useState('demo://guide'),
    [mode, choose] = useState('demo'),
    [tone, style] = useState('normal')
  const [reply, replied] = useState<AgentReply | null>(null)
  const [notice, update] = useState(''),
    [confirm, ask] = useState(false)
  const studio = data.user && data.user.role !== 'personal'
  const real = data.user?.role === 'partner'
  const load = async (reset = false) => {
    const r = await api<Agency>('agency')
    set(r)
    if (reset && r.draft) {
      const d = r.draft
      rename(d.name)
      area(d.city)
      url(d.endpoint)
      choose(d.demo ? 'demo' : 'real')
      style(d.tone)
    }
  }
  useEffect(() => {
    if (studio) void load(true).catch((e) => fail(errorText(e)))
  }, [studio])
  if (data.offline)
    return <FullVersion message="文旅工作台需要本机数据库来检验机构权限、关联测试结果并发布版本。" />
  const upgrade = async () => {
    wait('upgrade')
    fail('')
    try {
      account(await api<Account>('upgrade', { invite: invite.trim() }))
      change('')
      toast('工作台已开启，原有收藏和行程仍在')
    } catch (e) {
      fail(errorText(e))
    } finally {
      wait('')
    }
  }
  if (!studio)
    return (
      <div className="studio-intro">
        <div className="studio-hero">
          <Landmark />
          <div>
            <h3>让本地经验找到需要它的人</h3>
            <p>接入一个现有的文旅问答服务。在旅客关心入口、开放和活动变化时，提供当地的回答。</p>
          </div>
        </div>
        <div className="steps">
          <div>
            <i>1</i>
            <b>指定服务区域</b>
            <p>选择北京的一个区，设置助手名称和接口。</p>
          </div>
          <div>
            <i>2</i>
            <b>在线试问</b>
            <p>验证连通、耗时和返回内容。修改后必须重测。</p>
          </div>
          <div>
            <i>3</i>
            <b>发布与回看</b>
            <p>用户逐次同意后再转接。这里只看汇总次数。</p>
          </div>
        </div>
        <div className="inset">
          <h4>用自己的账号试一遍</h4>
          <p>
            体验工作台会给原账号增加机构演示权限。示例发布只在这个账号生效，不代表政府机构。真实接入另需部署方授权。
          </p>
          {data.user && data.info.realAgency && (
            <label className="field">
              机构授权码（选填）
              <input
                type="password"
                value={invite}
                onChange={(e) => change(e.target.value)}
                placeholder="没有授权码可留空"
              />
            </label>
          )}
          {error && <p className="error">{error}</p>}
          <button
            disabled={!!busy}
            className="primary"
            onClick={() => (data.user ? void upgrade() : open('login'))}
          >
            <Landmark />
            {data.user ? (invite ? '验证并开通' : '为本账号开启演示工作台') : '登录后进入工作台'}
            <ArrowRight />
          </button>
        </div>
      </div>
    )
  const form = { name: name.trim(), city, endpoint: endpoint.trim(), tone }
  const dirty =
    !saved?.draft || Object.entries(form).some(([k, v]) => saved.draft?.[k as keyof AgencyDraft] !== v)
  const tested = !!saved?.draft && saved.draft.rev === saved.tested?.rev
  const live = saved?.live
  const doAction = async (op: string) => {
    if (busy) return
    wait(op)
    fail('')
    update('')
    ask(false)
    try {
      if (op === 'draft') {
        await api('agency/draft', form)
        replied(null)
        update('草稿已保存，下一步试问。')
      }
      if (op === 'test') {
        replied(null)
        const r = await api<{ agency: Agency; response: AgentReply }>('agency/test', {
          rev: saved?.draft?.rev,
          topic,
          question
        })
        replied(r.response)
        update('本版测试通过，可以发布。')
      }
      if (op === 'publish') {
        await api('agency/publish', { rev: saved?.draft?.rev })
        update('新版本已生效。')
      }
      if (op === 'unpublish') {
        await api('agency/unpublish', {})
        update('已下线，保留草稿。')
      }
      await load(op === 'draft')
    } catch (e) {
      fail(errorText(e))
      await load().catch(() => {})
    } finally {
      wait('')
    }
  }
  const metrics = saved?.metrics
  const isPublished = !!live && saved?.draft?.rev === live.rev
  return (
    <div className="workbench">
      <div className="spread">
        <h3>{data.user?.name} 的工作台</h3>
        <span className="tag">{real ? '已获机构授权' : '演示空间 · 仅自己可见'}</span>
      </div>
      <div className="published">
        <div className="spread">
          <div>
            <small>{live ? (live.demo ? '模拟服务已生效' : '正式服务已上线') : '还没有发布'}</small>
            <h3>{live ? data.areas[live.city] + ' · ' + live.name : '先接入一个地区助手'}</h3>
          </div>
          {live && (
            <button className="secondary small" onClick={() => ask(true)}>
              下线此版
            </button>
          )}
        </div>
        {live && (
          <>
            <p>
              在用版本 {live.rev.slice(0, 8)} · {new Date(live.time!).toLocaleString()}{' '}
              {(!isPublished || dirty) && ' · 新草稿尚未替换此版'}
            </p>
            <div className="metrics">
              {[
                ['total', '咨询完成'],
                ['hours', '开放'],
                ['access', '通行'],
                ['event', '活动'],
                ['story', '历史'],
                ['rest', '设施'],
                ['cost', '票务'],
                ['transit', '交通'],
                ['pets', '宠物'],
                ['parking', '停车'],
                ['storage', '寄存'],
                ['charging', '充电']
              ].map(([k, n]) => (
                <div key={k}>
                  <b>{metrics?.[k] || 0}</b>
                  <small>{n}</small>
                </div>
              ))}
            </div>
            <small>本次服务启动后，当前版本成功完成的咨询次数。模拟咨询不代表实际客流。</small>
            <div className="actions">
              <button
                className="soft small"
                onClick={() =>
                  void send(
                    '试问' + live.name,
                    { type: 'consult', id: data.places.find((x) => x.area === live.city)!.id, topic },
                    undefined,
                    true
                  )
                }
              >
                从游客端试问 <ArrowRight />
              </button>
              <button className="quiet-link" onClick={() => void doAction('refresh')}>
                <RefreshCw />
                刷新统计
              </button>
            </div>
          </>
        )}
        {confirm && (
          <div className="actions">
            <button className="secondary small" onClick={() => ask(false)}>
              保留
            </button>
            <button className="primary small" onClick={() => void doAction('unpublish')}>
              确认下线
            </button>
          </div>
        )}
      </div>
      {saved && (
        <div className="studio-grid">
          <section className="form-stack">
            <div className="spread">
              <h4>1　配置接入</h4>
              <small>{dirty ? '未保存' : saved.draft?.rev.slice(0, 8)}</small>
            </div>
            <label className="field">
              助手名称
              <input disabled={!!busy} value={name} maxLength={22} onChange={(e) => rename(e.target.value)} />
            </label>
            <div className="fields">
              <label className="field">
                服务地区
                <select disabled={!!busy} value={city} onChange={(e) => area(e.target.value)}>
                  {Object.entries(data.areas).map(([k, n]) => (
                    <option value={k} key={k}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                回复风格
                <select value={tone} disabled={!!busy} onChange={(e) => style(e.target.value)}>
                  <option value="normal">完整</option>
                  <option value="brief">简短</option>
                </select>
              </label>
            </div>
            <label className="field">
              接口
              <select
                disabled={!!busy}
                value={mode === 'real' ? 'real' : endpoint}
                onChange={(e) => {
                  choose(e.target.value === 'real' ? 'real' : 'demo')
                  url(e.target.value === 'real' ? '' : e.target.value)
                }}
              >
                {demos.map(([k, n]) => (
                  <option key={k} value={k}>
                    {n}
                  </option>
                ))}
                {real && <option value="real">已授权的 HTTPS 接口</option>}
              </select>
            </label>
            {mode === 'real' && (
              <label className="field">
                地址
                <input
                  type="url"
                  placeholder="仅限部署白名单"
                  value={endpoint}
                  onChange={(e) => url(e.target.value)}
                  disabled={!!busy}
                />
              </label>
            )}
            <button
              className="secondary"
              onClick={() => void doAction('draft')}
              disabled={!!busy || !dirty || !form.name || !form.endpoint}
            >
              <Save />
              保存草稿
            </button>
          </section>
          <section className="form-stack">
            <div className="spread">
              <h4>2　在线测试</h4>
              <span className="tag">{dirty ? '待保存' : tested ? '已通过' : '待测试'}</span>
            </div>
            <label className="field">
              咨询主题
              <select
                value={topic}
                disabled={!!busy}
                onChange={(e) => {
                  select(e.target.value)
                  write(examples[e.target.value])
                }}
              >
                {Object.entries(TOPICS).map(([k, n]) => (
                  <option key={k} value={k}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              示例问题
              <textarea
                rows={3}
                value={question}
                disabled={!!busy}
                onChange={(e) => write(e.target.value)}
                maxLength={220}
              />
            </label>
            <button
              className="soft"
              disabled={dirty || !!busy || !question.trim()}
              onClick={() => void doAction('test')}
            >
              <Play />
              {busy === 'test' ? '连接中…' : '运行测试'}
            </button>
            {!dirty && tested && (
              <div className="inset">
                <b>测试通过 · {saved.tested?.ms} ms</b>
                {reply && <p>{reply.answer}</p>}
              </div>
            )}
          </section>
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <p className="success">{notice}</p>}
      <div className="publish">
        <div>
          <h4>3　发布版本</h4>
          <small>
            {isPublished && !dirty
              ? '线上运行的就是这个版本。'
              : '改动后需重新保存并通过测试。旧版在此之前继续服务。'}
          </small>
        </div>
        <button
          className="primary"
          disabled={!tested || dirty || !!busy || isPublished}
          onClick={() => void doAction('publish')}
        >
          <CloudUpload />
          {mode === 'real' ? '正式发布' : '发布到演示空间'}
        </button>
      </div>
      <details>
        <summary>接口约定与授权</summary>
        <p>
          平台使用 HTTPS POST 请求，提交地区、主题、用户确认的问题、是否为测试及回复风格。5.5 秒内返回纯文本
          answer。密钥由部署方在服务端单独设置。
        </p>
        <pre>{JSON.stringify({ city: data.areas[city], topic, question, testing: true, tone }, null, 2)}</pre>
        <pre>{JSON.stringify({ answer: '请先查看当日场馆公告。' }, null, 2)}</pre>
        {!real && data.info.realAgency && (
          <>
            <label className="field">
              升级为正式机构
              <input type="password" value={invite} onChange={(e) => change(e.target.value)} />
            </label>
            <button className="secondary" disabled={!invite || !!busy} onClick={() => void upgrade()}>
              校验机构授权码
            </button>
          </>
        )}
      </details>
    </div>
  )
}
