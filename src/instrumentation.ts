/**
 * Keeps the last server errors in memory so the key-protected diagnostics endpoint can show what went wrong
 * (there is no other way to read the preview's runtime errors from the improvement loop). Messages only.
 */
type Seen = { t: string; path: string; message: string }
const g = globalThis as unknown as { __kithErrors?: Seen[] }
const clean = (s: string) => s.replace(/postgres(ql)?:\/\/\S+/gi, '<url>').replace(/[a-z0-9.-]+\.(com|co|net|io)(:\d+)?/gi, '<host>').replace(/\s+/g, ' ')

export function register() { g.__kithErrors ||= [] }

export function onRequestError(err: unknown, request: { path?: string }) {
  const e = err as any
  const parts = [e?.message, e?.cause?.message, e?.cause?.code, e?.code].filter(Boolean).map((x) => clean(String(x)).slice(0, 220))
  const list = (g.__kithErrors ||= [])
  list.push({ t: new Date().toISOString(), path: String(request?.path || '').slice(0, 80), message: parts.join(' | ') })
  if (list.length > 60) list.splice(0, list.length - 60)
}
