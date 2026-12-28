const pageRef = crypto.randomUUID()
export async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let r
  try {
    r = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json', 'X-Page': pageRef },
      cache: 'no-store',
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal
    })
  } catch (e) {
    if (signal?.aborted) throw e
    throw Error('无法连接行遇，请确认本地服务正在运行。')
  }
  const data = await r.json()
  if (!r.ok) throw Error(data.error || '这次请求没有完成。')
  return data
}
