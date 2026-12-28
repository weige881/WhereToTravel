import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

export const ROOT = fileURLToPath(new URL('../', import.meta.url))
const number = (v, def, min, max) => (Number.isInteger(+v) && +v >= min && +v <= max ? +v : def)
export function loadConfig(overrides = {}) {
  const source = process.env.WT_ENV_FILE || resolve(ROOT, '.env')
  const e = {
    ...(existsSync(source) ? parseEnv(readFileSync(source, 'utf8')) : {}),
    ...process.env,
    ...overrides
  }
  const models = {}
  if (e.BUPT_API_KEY) {
    if (e.BUPT_BASE_URL && e.BUPT_BASE_URL.replace(/\/+$/, '') !== 'https://myai.bupt.edu.cn/llm-gw/v1')
      throw new Error('请使用配置示例中的北邮网关地址。')
    models.bupt = {
      name: '北邮',
      model: e.BUPT_MODEL || 'qwen4-35b-a3b',
      effort: e.BUPT_EFFORT || 'low',
      key: e.BUPT_API_KEY,
      base: 'https://myai.bupt.edu.cn/llm-gw/v1'
    }
  }
  if (e.ZHIPU_API_KEY) {
    const model = e.ZHIPU_MODEL || 'glm-4.7-flash'
    if (!['glm-4.7-flash', 'glm-4-flash-250414', 'glm-4.5-flash'].includes(model))
      throw new Error('智谱通道默认只允许 Flash 免费型号，请检查 ZHIPU_MODEL。')
    models.zhipu = { name: '智谱', model, key: e.ZHIPU_API_KEY, base: 'https://open.bigmodel.cn/api/paas/v4' }
  }
  return {
    port: number(e.PORT, 4281, 1, 65535),
    dataDir: e.WT_DATA_DIR || resolve(ROOT, '.local', 'beijing'),
    models,
    defaultProvider:
      e.AI_PROVIDER === 'local'
        ? 'local'
        : models[e.AI_PROVIDER]
          ? e.AI_PROVIDER
          : Object.keys(models)[0] || 'local',
    timeout: number(e.AI_TIMEOUT_MS, 15000, 1500, 60000),
    maxAI: number(e.AI_MAX_REQUESTS, 120, 0, 10000),
    searchKey: e.ENABLE_WEB_SEARCH === 'true' && e.ZHIPU_SEARCH_API_KEY ? e.ZHIPU_SEARCH_API_KEY : null,
    agencyInvite: e.AGENCY_INVITE || '',
    agencyEndpoints: new Set(
      (e.AGENCY_ENDPOINTS || '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    ),
    agencyBearer: e.AGENCY_BEARER || ''
  }
}
export function publicInfo(c) {
  return {
    providers: Object.entries(c.models).map(([id, { name, model, effort }]) => ({
      id,
      name,
      model,
      effort: model === 'qwen4-35b-a3b' ? effort : undefined
    })),
    defaultProvider: c.defaultProvider,
    webSearch: !!c.searchKey,
    realAgency: !!(c.agencyInvite && c.agencyEndpoints.size),
    limit: c.maxAI
  }
}
