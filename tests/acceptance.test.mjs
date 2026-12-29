import test from 'node:test'
import assert from 'node:assert/strict'
import cases from './acceptance/beijing.json' with { type: 'json' }
import { dialogue } from '../server/dialogue.mjs'
import { SPOTS } from '../server/catalog.mjs'
import { api } from '../offline/guest.mjs'

// Cases are plain text plus observable expectations. Only this adapter depends on our
// implementation. No accounts or credentials. Each new conversation starts at turn zero.
const local = (input) => dialogue({ ...input, today: '2026-12-26', minuteOfDay: 630 })
const guest = (input) => api('chat', input)

async function verify(send, { id, turns, expect: e }) {
  const results = []
  for (const text of turns) {
    const r = await send({ text, state: results.at(-1)?.state })
    // Both clients must be able to use the returned state after a JSON round trip.
    results.push(JSON.parse(JSON.stringify(r)))
  }
  const last = results.at(-1)
  const first = results[0]
  const p = SPOTS.get(last.subject)
  const msg = id + ' · ' + turns.join(' / ')
  assert.equal(last.kind, e.kind, msg)
  if (e.place) assert.equal(p?.name, e.place, msg)
  if (e.word) assert.ok(last.body.includes(e.word), msg)
  if (e.fact) assert.equal(last.fact, e.fact, msg)
  if (e.maxAsks) {
    const asks = results.filter((r) => r.kind === 'ask')
    assert.ok(asks.length > 0 && asks.length <= e.maxAsks, msg)
    for (const r of asks) assert.ok((r.body.match(/[?？]/g) || []).length <= 1, msg)
  }
  if (e.offerListen) {
    assert.ok(last.choices.includes('只想聊聊'), msg)
    assert.equal(last.plan, undefined, msg)
    assert.equal(last.subject, undefined, msg)
  }
  if (e.quiet) {
    assert.deepEqual(last.choices, [], msg)
    assert.deepEqual(last.memory.items, [], msg)
    assert.equal(last.plan, undefined, msg)
    assert.equal(last.consult, undefined, msg)
    assert.equal(last.consent, undefined, msg)
    assert.doesNotMatch(last.body, /[?？]/, msg)
    assert.equal(last.state.mode, 'listen', msg)
  }
  if (e.credit) {
    assert.equal(results[1].kind, 'answer')
    assert.ok(results[1].body.includes(SPOTS.get(first.subject).photo.artist), msg)
    assert.equal(results[1].state.mode, 'listen')
  }
  if (e.rewind) {
    assert.notEqual(results[1].subject, first.subject)
    assert.equal(results[1].kind, 'photo')
  }
  if (e.scored) {
    assert.ok(p.reviews.scores.length >= 1, msg)
    for (const row of p.reviews.scores) assert.ok(last.body.includes(String(row.score)), msg)
  }
  if (e.noScores) {
    assert.equal(p.reviews.scores.length, 0, msg)
    assert.ok(last.body.includes(p.reviews.reason), msg)
    assert.doesNotMatch(last.body, /\d\.\d\s*分/, msg)
  }
  if (e.declined) {
    assert.equal(first.consult?.topic, 'rest', msg)
    assert.ok(last.state.decline, msg)
    assert.equal(last.helpTopic, undefined, msg)
    for (const r of results.slice(1)) {
      assert.equal(r.consult, undefined, msg)
      assert.equal(r.consent, undefined, msg)
    }
  }
  if (e.keepPlan || e.keepOrder) {
    assert.ok(first.plan?.order.length, msg)
    for (const r of results.slice(1)) {
      for (const field of ['order', 'changes', 'trip'])
        assert.deepEqual(r.state[field], first.state[field], msg)
      assert.equal(r.plan, undefined, msg)
      assert.deepEqual(r.effective, first.effective, msg)
    }
    if (e.keepPlan) {
      assert.ok(!first.plan.order.includes(results[1].state.focus), msg)
      assert.ok(first.plan.order.includes(last.state.focus), msg)
    }
  }
}

for (const c of cases)
  test(c.id + ' · ' + c.group + ' · ' + c.turns.join(' → '), async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 26, 2, 30) })
    await verify(local, c)
    await verify(guest, c)
  })
