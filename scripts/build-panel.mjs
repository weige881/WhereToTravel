import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import source from '../reports/strategy/selection-30.json' with { type: 'json' }
// Pin the stimuli to one catalogue so that different classrooms see the same six pairs.
const sim = {
  scores: source.variants.map((x) => x.summary),
  examples: source.variants[0].rows.map(({ id }) => ({
    id,
    versions: Object.fromEntries(
      source.variants.map((x) => [x.summary.version, x.rows.find((r) => r.id === id)])
    )
  }))
}
const root = fileURLToPath(new URL('../', import.meta.url))
const read = (f, enc = 'utf8') => readFile(new URL('../' + f, import.meta.url), enc)
const pairs = ['A01', 'A03', 'A20', 'A04', 'A12', 'A21'].map((id, i) => {
  const v = sim.examples.find((x) => x.id === id).versions
  const keys = i < 3 ? ['form', 'scenes'] : ['gentle', 'scenes']
  const logs = keys.map((k) => v[k].turns.map(({ input, body }) => [input, body]))
  if (JSON.stringify(logs[0]) === JSON.stringify(logs[1])) throw Error('Identical pair ' + id)
  return { id, title: v.scenes.label, keys, logs }
})
const panel = {
  pairs,
  ids: sim.examples.map((x) => x.id),
  labels: Object.fromEntries(sim.scores.map((x) => [x.version, x.name]))
}
const js = (
  await build({
    absWorkingDir: root,
    entryPoints: ['experiments/panel.mjs'],
    platform: 'browser',
    target: 'es2022',
    bundle: true,
    minify: true,
    format: 'iife',
    write: false,
    define: { __PANEL__: JSON.stringify(panel) }
  })
).outputFiles[0].text
const html = (await read('experiments/panel.html'))
  .replaceAll('@@icon@@', 'data:image/svg+xml;base64,' + (await read('public/favicon.svg', 'base64')))
  .replace('@@panel@@', () => js.replace(/<\/script/gi, '<\\/script'))
if (/@@|fetch\(|\/api\/|(?:https?:)?\/\/myai|BU[PT]+_API/.test(html))
  throw Error('Blind panel is not self-contained')
await writeFile(new URL('../public/ratings.html', import.meta.url), html)
console.log(
  '课堂盲评单页已生成，' + pairs.length + ' 组配对，' + Math.ceil(Buffer.byteLength(html) / 1024) + ' KiB'
)
