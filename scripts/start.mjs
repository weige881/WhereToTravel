import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp } from '../server/main.mjs'
import { ROOT, loadConfig } from '../server/config.mjs'

async function main() {
  if (!existsSync(resolve(ROOT, 'dist/index.html'))) {
    console.error('页面文件缺失。请解压完整提交包，或在项目目录运行 npm ci 和 npm run build。')
    process.exitCode = 1
    return
  }
  const config = loadConfig()
  const { server, store } = createApp({ config })
  const address = 'http://127.0.0.1:' + config.port
  const ready = () => {
    console.log('行遇 · Where to Travel   ' + address)
    if (process.platform === 'win32' && !process.argv.includes('--no-open')) {
      const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], {
        stdio: 'ignore',
        windowsHide: true,
        detached: true
      })
      child.on('error', () => console.log('请在浏览器打开上方网址。'))
      child.unref()
    }
  }
  server.once('error', async (e) => {
    store.close()
    if (e.code === 'EADDRINUSE') {
      try {
        const res = await fetch(address + '/api/health', {
          redirect: 'error',
          signal: AbortSignal.timeout(1800)
        })
        const data = await res.json()
        if (data.ok === true && data.app === 'WhereToTravel') {
          ready()
          return
        }
      } catch {}
      console.error('端口已被其他应用使用。请在项目 .env 中更改 PORT 后重试。')
    } else console.error('未能启动本机服务。请检查 Node 版本和项目文件。')
    process.exitCode = 1
  })
  server.listen(config.port, '127.0.0.1', () => {
    ready()
    console.log('运行时请保留这个窗口。按 Ctrl+C 停止服务。')
  })
}
main().catch(() => {
  console.error('启动失败。请检查 .env 配置与本地目录权限。')
  process.exitCode = 1
})
