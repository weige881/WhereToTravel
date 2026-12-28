/**
 * Local, interactive-free credential setup. The path, never the key, is the CLI argument.
 * The key file must contain one token, optionally BUPT_API_KEY= or Bearer followed by the token.
 */
import { readFileSync, writeFileSync, existsSync, renameSync, unlinkSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const dst = resolve(root, '.env')
const temporary = resolve(root, '.env.' + randomUUID() + '.tmp')
function importCampus() {
  const file = process.argv.slice(2).find((v) => !v.startsWith('--'))
  const path = resolve(file || resolve(homedir(), 'Desktop', 'bupt-api-key.txt'))
  if (path === dst) throw Error()
  const token = readFileSync(path, 'utf8')
    .trim()
    .replace(/^(?:BUPT_API_KEY|API_KEY)\s*=\s*/i, '')
    .replace(/^Bearer\s+/i, '')
    .replace(/^["']|["']$/g, '')
  if (!/^[A-Za-z0-9_+./=:-]{12,2048}$/.test(token)) throw Error()
  let text = readFileSync(existsSync(dst) ? dst : resolve(root, '.env.example'), 'utf8').replace(
    /^\uFEFF/,
    ''
  )
  const old = parseEnv(text)
  if (old.BUPT_API_KEY && old.BUPT_API_KEY !== token && !process.argv.includes('--replace')) {
    console.error('当前项目已有另一枚密钥。仅在确需替换时添加 --replace。')
    process.exitCode = 2
    return
  }
  const entries = {
    BUPT_BASE_URL: 'https://myai.bupt.edu.cn/llm-gw/v1',
    BUPT_API_KEY: token,
    BUPT_MODEL: old.BUPT_MODEL || 'qwen4-35b-a3b',
    BUPT_EFFORT: old.BUPT_EFFORT || 'low',
    AI_PROVIDER: 'bupt'
  }
  text =
    text
      .split(/\r?\n/)
      .filter(
        (l) => !Object.keys(entries).some((k) => new RegExp('^\\s*(?:export\\s+)?' + k + '\\s*=').test(l))
      )
      .join('\n')
      .trimEnd() + '\n'
  const result =
    text +
    Object.entries(entries)
      .map(([k, v]) => k + '=' + v)
      .join('\n') +
    '\n'
  if (parseEnv(result).BUPT_API_KEY !== token) throw Error()
  writeFileSync(temporary, result, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
  renameSync(temporary, dst)
  console.log('北邮密钥已保存在项目 .env。重启服务后生效。请勿分享此文件。')
}
try {
  importCampus()
} catch {
  try {
    if (existsSync(temporary)) unlinkSync(temporary)
  } catch {}
  process.exitCode = 1
  console.error('导入失败。请核对本地文件可读性、单行密钥格式与项目目录权限。')
}
