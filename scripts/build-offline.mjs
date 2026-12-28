/**
 * Bundle a fully local, read-only edition. Explicit input lists keep server-only
 * files and credentials out of the document. No external runtime resources.
 */
import { build } from 'esbuild'
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, relative } from 'node:path'
const root = fileURLToPath(new URL('../', import.meta.url))
const read = (p, encoding = 'utf8') => readFile(resolve(root, p), encoding)
const files = {}
const add = async (p) => {
  files[p] = await read('public' + p, 'base64')
}
await add('/favicon.svg')
await add('/ratings.html')
await add('/lake.webp')
await add('/shore.webp')
for (const dir of ['maps', 'images']) {
  for (const file of await readdir(resolve(root, 'public', dir))) {
    if (/^[a-z]+(?:-[12])?\.webp$/.test(file)) await add('/' + dir + '/' + file)
  }
}
if (Object.keys(files).length < 26) throw Error('Incomplete image catalogue.')
const bundled = await build({
  absWorkingDir: root,
  entryPoints: ['src/main.tsx'],
  outfile: 'standalone/offline.js',
  write: false,
  platform: 'browser',
  bundle: true,
  target: 'es2023',
  format: 'iife',
  minify: true,
  jsx: 'automatic',
  metafile: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'inline',
  loader: { '.woff2': 'dataurl', '.webp': 'dataurl' },
  plugins: [
    {
      name: 'guest-only',
      setup(b) {
        b.onResolve({ filter: /^\.\/transport$/ }, () => ({ path: resolve(root, 'offline/guest.mjs') }))
        b.onResolve({ filter: /^\/fonts\/noto-sans-sc\.woff2$/ }, () => ({
          path: resolve(root, 'public/fonts/noto-sans-sc.woff2')
        }))
      }
    }
  ]
})
for (const filename of Object.keys(bundled.metafile.inputs)) {
  if (/(?:^|\/)(?:\.env|server\/(?:ai|services|config|store|main)\.mjs|src\/transport\.ts)/.test(filename))
    throw Error('Server-only module in offline bundle')
}
const js = bundled.outputFiles.find((v) => v.path.endsWith('.js')).text
const css = bundled.outputFiles.find((v) => v.path.endsWith('.css')).text
const bootstrap =
  'globalThis.__XY_FILES=Object.fromEntries(Object.entries(' +
  JSON.stringify(files) +
  ').map(([name,b64])=>[name,URL.createObjectURL(new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:name.endsWith(".svg")?"image/svg+xml":name.endsWith(".html")?"text/html;charset=utf-8":"image/webp"}))]));'
const license = (
  await Promise.all(
    [
      'public/fonts/OFL.txt',
      'node_modules/react/LICENSE',
      'node_modules/react-dom/LICENSE',
      'node_modules/scheduler/LICENSE',
      'node_modules/lucide-react/LICENSE'
    ].map((p) => read(p))
  )
).join('\n')
const html =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'\">" +
  '<meta name="referrer" content="no-referrer"><link rel="icon" href="data:image/svg+xml;base64,' +
  files['/favicon.svg'] +
  '"><title>行遇 · 北京 | 离线体验</title><style>' +
  css +
  '</style></head>' +
  '<body><div id="root"></div><script type="text/plain" id="licenses">' +
  license.replace(/<\/script/gi, '<\\/script') +
  '</script><script>' +
  bootstrap +
  js.replace(/<\/script/gi, '<\\/script') +
  '</script></body></html>'
if (/BUPT_API_KEY|AGENCY_BEARER|myai\.bupt\.edu\.cn|ZHIPU_API_KEY|\/api\/chat/.test(html))
  throw Error('Server configuration should not be in the standalone file')
const output = resolve(root, 'standalone', '行遇-离线体验.html')
await mkdir(resolve(root, 'standalone'), { recursive: true })
await writeFile(output, html)
await writeFile(resolve(root, '行遇-离线体验.html'), html)
console.log('Created', relative(root, output), (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB')
