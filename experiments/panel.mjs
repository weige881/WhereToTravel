import { makeSummary } from './ratings.mjs'
const { pairs, labels, ids } = __PANEL__
const summarize = makeSummary(new Set(ids), labels)
const $ = (s) => document.querySelector(s)
const root = $('#root'),
  tool = $('#tool')
const resetScroll = () => {
  root.focus({ preventScroll: true })
  window.scrollTo(0, 0)
}
const esc = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  )
const csvHead = '配对编号,情境,顺序,策略,过程,结果,综合分'
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
function shuffle(rows) {
  const a = [...rows]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
let rounds = [],
  index = 0,
  dirty = false
const sides = ['甲', '乙'],
  metrics = ['问得舒服吗', '结果合适吗']
const btn = (id, title, cls = '') => `<button type="button" class="${cls}" id="${id}">${esc(title)}</button>`
const list = (columns, rows) =>
  `<div class="table" tabindex="0"><table><thead><tr>${columns.map((s) => '<th scope="col">' + esc(s) + '</th>').join('')}</tr></thead><tbody>${rows.map((row) => '<tr>' + row.map((cell) => '<td>' + esc(cell) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
function cover() {
  dirty = false
  rounds = []
  tool.innerHTML = btn('research', '汇总评分', 'bare')
  root.innerHTML = `<section class="intro">
 <div class="tag">6 组匿名对照 · 预计 5 至 8 分钟</div><h1>你会愿意和谁聊下去？</h1>
 <p class="lead">假设你刚结束忙碌的一周，正在考虑去北京的哪里走走。请代入每一题里的那个人，读读两段对话，看看哪种回应更懂你。</p>
 <div class="box"><div class="rule">
 <b>对话过程</b><p>追问会不会让你觉得累？有没有听懂你的意思？</p>
 <b>推荐结果</b><p>建议符合你的需要吗？你会愿意照着做吗？</p>
 </div><hr class="sep"><p>每一项从 1 星到 5 星，分别表示很不满意到很满意。允许打相同的分。没有标准答案，按第一感受打分就好。</p>
 <small>两段对话来自同一位模拟用户。问法不同，对方透露的信息也会不同。题目和左右顺序会打乱，全部评完再公布问法。</small></div>
 <nav>${btn('start', '我愿意参加，开始 →', 'main')}<small>自愿参加，随时退出。完成后可自行选择是否分享评分。</small></nav>
 <p><small>刷新或关闭网页会清空进度。评分文件只包含随机配对码、题号、顺序、策略和分数。</small></p>
 </section>`
  $('#research').onclick = research
  $('#start').onclick = () => {
    index = 0
    const swap = shuffle([0, 1, 0, 1, 0, 1])
    rounds = shuffle(pairs).map((p, i) => ({
      ...p,
      sides: swap[i] ? [1, 0] : [0, 1],
      votes: [0, 0, 0, 0],
      batch: crypto.randomUUID()
    }))
    question()
  }
  resetScroll()
}
function question() {
  const r = rounds[index]
  const last = index === rounds.length - 1
  tool.innerHTML = btn('quit', '退出盲评', 'bare')
  root.innerHTML = `<section>
 <div class="row"><div class="toc"><b class="tag">第 ${index + 1} / ${rounds.length} 组</b><progress aria-label="当前题目" max="${rounds.length}" value="${index + 1}"></progress></div><small>1 星 很不满意　·　5 星 很满意</small></div>
 <h1>${esc(r.logs[0][0][0])}</h1><div class="hint"><b>代入这个人</b><span>${esc(r.title)}</span><small>绿色气泡是用户说的话。请给两段对话分别打分。</small></div>
 <div class="pair">${r.sides
   .map(
     (k, i) => `<article aria-label="对话${sides[i]}">
 <h2>对话 ${sides[i]}</h2><div class="transcript">${r.logs[k].map(([text, body]) => `<div class="me">${esc(text)}</div><p>${esc(body)}</p>`).join('')}</div>
 <div class="vote">${metrics
   .map((name, j) => {
     const pos = i * 2 + j,
       rate = r.votes[pos]
     return `<fieldset aria-label="${sides[i]}${name}"><b>${name}</b><div class="stars">${[1, 2, 3, 4, 5].map((n) => `<label class="${n <= rate ? 'filled' : ''}"><input type="radio" name="v${pos}" value="${n}" aria-label="${sides[i]}${name}${n}星" ${rate === n ? 'checked' : ''}><span aria-hidden="true">${n <= rate ? '★' : '☆'}</span></label>`).join('')}</div></fieldset>`
   })
   .join('')}</div></article>`
   )
   .join('')}</div>
 <nav>${btn('prev', '← 上一组')}<small aria-live="polite" id="notice"></small>${btn('next', last ? '完成并揭晓' : '下一组 →', 'main')}</nav></section>`
  const refresh = () => {
    $('#next').disabled = !r.votes.every(Boolean)
    const n = r.votes.filter((x) => !x).length
    $('#notice').textContent = n
      ? '还有 ' + n + ' 项待评分'
      : last
        ? '揭晓后本次评分不能再改。'
        : '本题已评完，可以继续。'
  }
  root.querySelectorAll('input').forEach(
    (x) =>
      (x.onchange = () => {
        dirty = true
        r.votes[Number(x.name.slice(1))] = Number(x.value)
        x.closest('.stars')
          .querySelectorAll('label')
          .forEach((b, i) => {
            b.classList.toggle('filled', i < Number(x.value))
            b.querySelector('span').textContent = i < Number(x.value) ? '★' : '☆'
          })
        refresh()
      })
  )
  $('#prev').disabled = index === 0
  $('#prev').onclick = () => {
    if (index > 0) {
      index--
      question()
    }
  }
  $('#quit').onclick = () => {
    if (!dirty || confirm('退出会清空本次评分。确认退出吗？')) cover()
  }
  $('#next').onclick = () => {
    if (!r.votes.every(Boolean)) return
    if (last) {
      if (rounds.every((x) => x.votes.every(Boolean))) reveal()
    } else {
      index++
      question()
    }
  }
  refresh()
  resetScroll()
}
function save(content, name) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', content, '\r\n'], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.download = name
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
const summaryView = ({ pairs, duplicate, summary }) =>
  `<p>计入 <b>${pairs} 组有效配对</b>，跳过 ${duplicate} 组重复配对。</p>` +
  list(
    ['策略', '对照', '配对数', '情境数', '过程 / 5', '结果 / 5', '综合 / 100', '相对分差', '胜 · 平 · 负'],
    summary.map((x) => [
      x.策略,
      x.对照,
      x.配对数,
      x.情境数,
      x.过程均分,
      x.结果均分,
      x.综合均分,
      x.配对分差,
      [x.胜, x.平, x.负].join(' · ')
    ])
  ) +
  '<small>综合分为过程星数 × 结果星数 × 4，分差为同题两者的综合分之差取平均。各对照组分别统计，正值表示左列策略在这批配对中得分更高。配对数不能推断独立人数或显著性。</small>'
function reveal() {
  const rows = rounds.flatMap((r) =>
    r.sides.map((k, i) => {
      const m = r.votes[i * 2],
        n = r.votes[i * 2 + 1]
      return [r.batch, r.id, sides[i], r.keys[k], m, n, m * n * 4]
    })
  )
  const csv = [csvHead, ...rows.map((v) => v.join(','))].join('\r\n')
  const result = summarize([csv])
  tool.innerHTML = ''
  root.innerHTML = `<section class="review"><div class="tag">6 组对照均已完成</div><h1>谢谢你读完这些对话。</h1>
 <p>你可以将分数保存为 CSV 文件。只有你决定分享这个文件时，研究者才会收到结果。</p>
 <nav>${btn('save', '下载我的匿名评分', 'main')}${btn('restart', '清空并返回', 'bare')}</nav></section>
 <section class="box"><h2>你给两种问法的分数</h2>${summaryView(result)}<hr class="sep"><h2>逐题揭晓</h2>
 ${list(
   ['情境', '顺序', '问法', '过程', '结果', '综合'],
   rows.map(([, id, side, k, p, r, t]) => [
     id + ' · ' + rounds.find((x) => x.id === id).title,
     side,
     labels[k],
     p,
     r,
     t
   ])
 )}</section>`
  $('#save').onclick = () => {
    save(csv, '行遇-匿名评分-' + rounds[0].batch.slice(0, 8) + '.csv')
    dirty = false
    $('#save').textContent = '再次下载匿名评分'
  }
  $('#restart').onclick = () => {
    if (confirm('清空本次评分并回到首页吗？')) cover()
  }
  resetScroll()
}
function research() {
  tool.innerHTML = btn('back', '返回盲评', 'bare')
  root.innerHTML = `<section class="review"><div class="tag">供研究者使用</div><h1>汇总课堂盲评</h1>
 <p>一次选中所有待合并的行遇评分 CSV 文件。每次选择都会重新计算，配对编号相同的记录只计一次。若存在冲突或格式不符，整批暂停计算。</p>
 <input aria-label="选择评分 CSV" type="file" id="csv" multiple accept=".csv,text/csv">
 <div class="box" id="out" aria-live="polite">还没有选择文件。文件只会在当前页面读取。</div></section>`
  $('#back').onclick = cover
  let revision = 0
  $('#csv').onchange = async (e) => {
    const files = Array.from(e.target.files),
      dest = $('#out'),
      id = ++revision
    try {
      dest.textContent = '正在检查配对…'
      if (files.length > 500 || files.reduce((a, v) => a + v.size, 0) > 5 * 1024 * 1024)
        throw Error('每次最多 500 份，总计不超过 5 MB。')
      const contents = await Promise.all(files.map((f) => f.text()))
      if (id !== revision) return
      const result = summarize(contents)
      if (!result.pairs) throw Error('没有找到成对的评分。')
      dest.innerHTML = summaryView(result) + '<nav>' + btn('saveSummary', '下载汇总表', 'main') + '</nav>'
      const columns = Object.keys(result.summary[0])
      $('#saveSummary').onclick = () =>
        save(
          [columns, ...result.summary.map((r) => columns.map((k) => r[k]))]
            .map((row) => row.join(','))
            .join('\r\n'),
          '行遇-盲评汇总-' + result.pairs + '组.csv'
        )
    } catch (err) {
      if (id === revision)
        dest.textContent = err.name === 'Error' ? err.message : '文件读取失败。请检查文件后重试。'
    }
  }
  resetScroll()
}
window.addEventListener('beforeunload', (event) => {
  if (dirty) {
    event.preventDefault()
    event.returnValue = true
  }
})
cover()
