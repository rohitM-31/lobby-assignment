const BASE = import.meta.env.BASE_URL

function flags(name: string): string[] {
  const v = new URLSearchParams(window.location.search).get(name)
  return v ? v.split(',') : []
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * The "field network". Adds a little latency, and exposes two switches you can flip
 * from the URL to reproduce incidents the ops desk has filed:
 *   ?fail=telematics    -> that feed returns an error (the 10 Jun gateway outage)
 *   ?slow=promises      -> that feed hangs for a long time (the 4 Jun "app froze")
 * You can combine them, e.g. ?fail=promises&slow=telematics
 */
export async function fetchJson<T = unknown>(name: string): Promise<T> {
  await delay(200 + Math.random() * 200)
  if (flags('slow').includes(name)) await delay(60_000)
  if (flags('fail').includes(name)) throw new Error(`[${name}] upstream 503`)

  const res = await fetch(`${BASE}data/${name}.json`)
  if (!res.ok) throw new Error(`[${name}] HTTP ${res.status}`)
  return (await res.json()) as T
}

/**
 * Races a promise against a timeout so one hanging feed (see `?slow=`)
 * can't hang the whole board (T-108). The underlying request isn't
 * cancelled — we just stop waiting on it and let the caller degrade.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`[${label}] timed out after ${ms}ms`))
    }, ms)

    promise.then(
      (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        window.clearTimeout(timer)
        reject(err)
      },
    )
  })
}
