import test from 'node:test'
import assert from 'node:assert/strict'
import { dialogue } from '../server/dialogue.mjs'
import { SPOTS } from '../server/catalog.mjs'
import { cleanState } from '../server/understand.mjs'

const talk = (text, state, extra = {}) =>
  dialogue({ text, state, today: '2026-12-26', minuteOfDay: 630, ...extra })
const noCloud = { provider: 'bupt', ai: { ask: async () => assert.fail('这轮只需本地资料') } }
const start = '周末从北邮出发，带爸妈轻松玩一整天，想去水边，排条路线'

test('允许实际加站时，否定加站、换站、删除和交换仍不触发编辑，返回选中的一站', async () => {
  const a = await talk(start)
  const adjusted = await talk('第一站多留15分钟', a.state)
  assert.ok(Object.keys(adjusted.state.changes).length)
  const current = adjusted.plan.order[1]
  const b = await talk('', adjusted.state, { action: { type: 'ask', id: current, question: 'map' } })
  assert.equal(b.state.focus, current)
  const preview = await talk('看看紫竹院', b.state)
  assert.equal(preview.state.focus, 'bamboo')
  assert.ok(!preview.state.order.includes('bamboo'))
  const yes = await talk('把这里也加进去', preview.state, noCloud)
  assert.deepEqual(yes.plan.order, adjusted.plan.order.concat('bamboo'))
  for (const text of [
    '不加紫竹院，按原路线',
    '别把紫竹院加进去',
    '我不想加了，别动我的路线',
    '不用帮我调整行程，回去吧',
    '还是原计划',
    '先不加这里了',
    '就按之前的安排',
    '不加了，原来的路线挺好',
    '不要把第一站改成北海公园',
    '别删第一站',
    '不要交换前两站'
  ]) {
    const result = await talk(text, preview.state, noCloud)
    assert.equal(result.kind, 'answer', text)
    assert.equal(result.plan, undefined, text)
    assert.equal(result.state.focus, current, text)
    assert.deepEqual(result.memory.items, [], text)
    for (const key of ['order', 'trip', 'changes', 'avoidIds', 'noMore'])
      assert.deepEqual(result.state[key], b.state[key], key + text)
  }
  const keep = await talk('我只是想看看紫竹院，不要改行程', b.state, noCloud)
  assert.equal(keep.state.focus, 'bamboo')
  assert.equal(keep.fact, 'map')
  assert.deepEqual(keep.state.order, b.state.order)
})

test('上一个问题只借给省略问法，明确目的、拍照活动和不同类指代不会沿用评分', async () => {
  const a = await talk('紫竹院评分怎么样')
  const b = await talk('小月河呢', a.state, noCloud)
  const mismatch = await talk('回到刚才那条河', b.state, noCloud)
  assert.equal(mismatch.subject, undefined)
  assert.match(mismatch.body, /没对上/)
  const c = await talk('那北海怎么去', b.state, noCloud)
  assert.equal(c.fact, 'transit')
  assert.equal(c.subject, 'beihai')
  for (const text of ['想去北海拍照', '拍照片适合去北海吗', '不要推荐北海', '给我推荐个可以拍照片的公园']) {
    const r = await talk(text, b.state)
    assert.notEqual(r.fact, 'scores', text)
    assert.notEqual(r.kind, 'photo', text)
    assert.equal(r.consult, undefined, text)
  }
})

test('看图模式在首尾停下，上一张后可返回，问作者与画面不转机构、不出站、不建立画像', async () => {
  let r = await talk('河边照片有吗', undefined, noCloud)
  assert.deepEqual(r.gallery, { index: 1, total: 3 })
  for (const [text, expected] of [
    ['上一张', null],
    ['下一张照片', 'river'],
    ['上一张照片', 'moon'],
    ['再给我看看别的', 'river'],
    ['继续看下一张', 'canal'],
    ['有其它的吗', null],
    ['还是上一张', 'river'],
    ['再给我一张', 'canal']
  ]) {
    r = await talk(text, r.state, noCloud)
    assert.equal(r.kind, expected ? 'photo' : 'pause', text)
    assert.equal(r.subject, expected || undefined, text)
    assert.deepEqual(r.memory.items, [])
    assert.equal(r.consult, undefined)
    assert.deepEqual(r.state.avoidIds, [])
    assert.equal(r.state.mode, 'listen')
  }
  const p = SPOTS.get('canal')
  const info = await talk('这张照片是在哪儿拍的？', r.state, noCloud)
  assert.ok(info.body.includes(p.view))
  assert.match(info.body, /周边/)
  const credit = await talk('这张照片的作者是谁', info.state, noCloud)
  assert.ok(credit.body.includes(p.photo.artist))
  assert.ok(credit.body.includes(p.photo.license))
  assert.deepEqual(credit.state.photoHistory, r.state.photoHistory)
  const stopped = await talk('别再给我发照片了', credit.state, noCloud)
  assert.equal(stopped.kind, 'pause')
  assert.equal(stopped.state.fact, undefined)
  assert.equal(stopped.state.photoQueue, undefined)
  assert.equal(stopped.state.photoHistory, undefined)
  assert.equal(stopped.state.decline, false)
})

test('临时查看状态只保留有效的独立地点，翻页、恢复位置不接受无关值', () => {
  const s = cleanState({
    focus: 'river',
    fact: 'photo',
    photoQueue: ['moon', 'river', 'canal', 'canal', 'unknown'],
    photoHistory: ['moon', 'moon', 'fake', 'river'],
    previousFocus: 'bad',
    order: ['bamboo', 'moon'],
    routeFocus: 'river'
  })
  assert.equal(s.previousFocus, undefined)
  assert.equal(s.routeFocus, 'bamboo')
  assert.deepEqual(s.photoHistory, ['moon'])
  assert.deepEqual(s.photoQueue, ['canal'])
})
