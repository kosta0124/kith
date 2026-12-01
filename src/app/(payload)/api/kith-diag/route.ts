import { createHash } from 'crypto'
import pg from 'pg'
import { getPayload } from 'payload'
import config from '@payload-config'

/**
 * Temporary database-connection diagnostics for the preview (wake-up 23: bursts of uncached pages returned 500).
 * Needs the x-diag-key header; reports limits and error messages only, never the connection string.
 */
const KEY_SHA256 = '17e887611c14a3f51dc424e12c8a402cb7b990be2a12988e0d8e26c63cae0cfb'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const clean = (e: any) => String(e?.message || e).replace(/[a-z0-9.-]+\.(com|co|net|io)(:\d+)?/gi, '<host>').replace(/postgres(ql)?:\/\/\S+/gi, '<url>').slice(0, 200)

export async function GET(req: Request) {
  const given = req.headers.get('x-diag-key') || ''
  if (createHash('sha256').update(given).digest('hex') !== KEY_SHA256) return new Response('Not found', { status: 404 })
  const n = Math.min(60, Math.max(0, Number(new URL(req.url).searchParams.get('n') || 0)))
  const url = process.env.DATABASE_URL || ''
  let port = '', pooler = false
  try { const u = new URL(url); port = u.port || '5432'; pooler = /pooler/.test(u.hostname) } catch { /* unparsable */ }
  const out: any = { port, pooler, vercelRegion: process.env.VERCEL_REGION, fluid: process.env.VERCEL_FLUID ?? null }
  try {
    const payload: any = await getPayload({ config })
    const pool = payload.db.pool
    out.pool = { max: pool.options?.max, total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount }
    const r = await pool.query("select current_setting('max_connections') mc, (select count(*) from pg_stat_activity)::int act, (select count(*) from pg_stat_activity where usename = current_user)::int mine")
    out.server = r.rows[0]
  } catch (e) { out.poolError = clean(e) }
  if (n > 0) {
    // open n extra connections at once, hold them briefly, and count what the server says
    const results = await Promise.all(Array.from({ length: n }, async () => {
      const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 8000 })
      try { await c.connect(); await c.query('select pg_sleep(0.5)'); return 'ok' } catch (e) { return clean(e) } finally { try { await c.end() } catch { /* already closed */ } }
    }))
    out.extra = results.reduce((m: Record<string, number>, r) => { m[r] = (m[r] || 0) + 1; return m }, {})
  }
  const errs = ((globalThis as any).__kithErrors || []) as { t: string; path: string; message: string }[]
  // grouped by message with the query text cut off, newest last
  const groups: Record<string, number> = {}
  for (const e of errs) { const k = e.message.replace(/Failed query: [\s\S]*?( \| |$)/, 'Failed query | ').slice(0, 260); groups[k] = (groups[k] || 0) + 1 }
  out.errors = { count: errs.length, first: errs[0]?.t, last: errs[errs.length - 1]?.t, groups }
  return Response.json(out, { headers: { 'cache-control': 'no-store' } })
}
