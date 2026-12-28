import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dialogue } from '../server/dialogue.mjs'
import { SPOTS } from '../server/catalog.mjs'

// A negative phrase can request silence OR constrain a trip. Changing just
// the second clause should change the action, without needing a keyword menu.
const pairs = [
  ['心情不好，没力气出门', '心情不好，没力气走远，在北邮旁边的河边坐会儿就好'],
  ['我连出门的力气都没有', '我没力气走路了，想去紫竹院坐坐'],
  ['今天只想窝在家里', '不想窝在家里了，还是想去紫竹院坐一会儿'],
  ['我决定留在宿舍了', '不想留在宿舍，去北邮旁边的河边走走'],
  ['我没说想出门啊', '我没说不想出门，想去北海公园走走'],
  ['你怎么总想让我出去', '我想出去，去小月河坐会儿'],
  ['我是在吐槽，不是要你规划', '我不需要你规划，给我一个河边就好'],
  ['别给我安排了，我现在只想躺在宿舍', '别给我安排路线，我只想看一个适合发呆的公园'],
  ['我只是抱怨一下，你别急着推荐', '我只是想去北邮旁边的小河坐一会儿'],
  ['怎么还在问我？', '别问了，帮我挑个公园'],
  ['好累，只是想自己待着，不用你费心', '想找个能一个人安静坐会儿的地方，你来挑，不想再说了'],
  ['今天不想出门，就待在家里', '今天不想出门，明天想去北海公园看看'],
  ['心情好差，先不要安排任何行程', '不想出门太远，就去北邮旁边的小月河吧']
]
const chat = (text, state, extra = {}) => dialogue({ text, state, today: '2026-12-28', ...extra })
test('成对口语验证，撤回出行时不追问、不写偏好、不调用模型，只拒绝安排行程时保留地点建议', async () => {
  const first = await chat('我好累')
  const failures = []
  const calls = []
  for (const [stay, go] of pairs) {
    const a = await chat(stay, first.state, {
      provider: 'bupt',
      ai: {
        ask: async () => {
          calls.push(stay)
        }
      }
    })
    if (
      !['listen', 'pause'].includes(a.kind) ||
      a.choices.length ||
      a.memory.items.length ||
      a.consult ||
      a.plan ||
      a.slot ||
      /[？?]/.test(a.body)
    )
      failures.push([stay, a.kind, a.slot, a.choices])
    const b = await chat(go, first.state)
    if (!['recommend', 'answer'].includes(b.kind) || !b.subject || b.plan || b.consult)
      failures.push([go, b.kind, b.slot])
  }
  assert.deepEqual(failures, [])
  assert.deepEqual(calls, [])
})
test('用户决定今天不出门后还能自然恢复。旧行程在倾听时不改写', async () => {
  const day = await chat('周末从北邮出发，带爸妈去水边，安排一天')
  const stop = await chat('我没说还想出门，先听我说', day.state)
  assert.equal(stop.kind, 'listen')
  assert.deepEqual(stop.state.order, day.state.order)
  const a = await chat('今天想窝在宿舍里')
  const b = await chat('那先安静一会儿吧', a.state)
  assert.equal(b.kind, 'listen')
  const c = await chat('现在想去紫竹院坐坐了', b.state)
  assert.equal(c.subject, 'bamboo')
})
test('情绪回应不替用户编造冲突、批评或工作经历', async () => {
  for (const text of ['刚跟导师吵了一架，有点委屈', '刚和室友吵了一架', '这次考试没过', '我好像又没考好']) {
    const r = await chat(text)
    assert.equal(r.kind, 'listen', text)
    assert.doesNotMatch(r.body, /批评|被骂|要交的作业|在乎的人|老师说|领导|地点/, text)
    assert.match(r.body, /考试|没考好|吵|争执/, text)
  }
  const a = await chat('我今天考试没过，想出去散散心')
  assert.match(a.body, /考试|没考好/)
  assert.notEqual(a.kind, 'listen')
})
test('安静和少走是需要，不承诺无人，也不重复问用户已经答过的身体感受', async () => {
  const a = await chat('腿很累，但我还是想去公园看水')
  assert.notEqual(a.slot, 'need')
  assert.equal(a.effective.short, true)
  const b = await chat('想找个没有人的地方坐下来发呆，你帮我选')
  assert.equal(b.kind, 'recommend')
  assert.match(b.body, /不能保证|无法保证|没法保证/)
  assert.ok(SPOTS.get(b.subject).tags.includes('quiet'))
  const c = await chat('我不想被安慰，只需要一个地方哭一会儿，帮我挑一个')
  assert.equal(c.kind, 'recommend')
  assert.match(c.body, /哭|难受/)
  assert.equal(c.consult, undefined)
})

test('只看风景不等于想出门。实景照片有边界，短句换图只取同主题，主动问路才能继续', async () => {
  let called = 0
  const offline = {
    provider: 'bupt',
    ai: {
      ask: async () => {
        called++
      }
    }
  }
  const a = await chat('我好累')
  const b = await chat('我不想出门，只想看看河边的照片', a.state, offline)
  assert.equal(b.kind, 'photo')
  assert.equal(b.state.mode, 'listen')
  assert.equal(b.subject, 'moon')
  assert.deepEqual(b.choices, [])
  assert.deepEqual(b.memory.items, [])
  assert.deepEqual(b.state.trip, a.state.trip)
  assert.equal(b.consult, undefined)
  assert.equal(b.plan, undefined)
  const c = await chat('再来一张', b.state, offline)
  assert.equal(c.kind, 'photo')
  assert.equal(c.subject, 'river')
  const d = await chat('换张树荫的照片', c.state, offline)
  assert.equal(d.subject, 'hdpark')
  assert.equal(called, 0)
  const route = await chat('怎么去', c.state)
  assert.equal(route.fact, 'transit')
  assert.equal(route.subject, c.subject)
  const one = await chat('想看紫竹院的照片')
  assert.equal(one.subject, 'bamboo')
  const exhausted = await chat('再来一张', one.state)
  assert.equal(exhausted.kind, 'pause')
  assert.equal(exhausted.subject, undefined)
  for (const text of [
    '我不想看照片，我想听你说话',
    '给我看看这儿的照片',
    '给我看看上海的照片',
    '给我看看故宫照片',
    '给我找个可以拍照片的公园'
  ]) {
    const result = await chat(text)
    assert.notEqual(result.kind, 'photo', text)
  }
})

test('用户只看去处时，不新排行程或修改旧路线的预算、时长、站点', async () => {
  const base = await chat('周末从北邮带爸妈去看水，排一天')
  for (const text of [
    '先别给我安排新路线，只想看看紫竹院',
    '先不排路线，给我看看附近的河边',
    '看看北海公园的照片'
  ]) {
    const q = await chat(text, base.state)
    assert.ok(q.subject, text)
    assert.deepEqual(q.state.order, base.state.order, text)
    assert.deepEqual(q.state.trip, base.state.trip, text)
    assert.equal(q.plan, undefined)
    assert.deepEqual(q.choices, [])
  }
})
