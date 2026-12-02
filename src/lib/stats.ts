import { getPayload } from 'payload'
import config from '@payload-config'
import { waitUntil } from '@vercel/functions'

/**
 * Site statistics counted by the site itself: page views, video plays and where visits come from.
 *
 * Every page reports itself with one small request (/hit). Counts are collected in memory and written to the
 * database in one statement every few seconds, so a traffic spike costs a handful of writes instead of one per view.
 */
export type What = 'view' | 'play' | 'ref'
const buffer = new Map<string, number>()
let scheduled = false
const FLUSH_MS = 3000
const MAX_KEYS = 2000

const pool = async () => ((await getPayload({ config })) as any).db.pool

export const flush = async () => {
  scheduled = false
  if (!buffer.size) return
  const rows = [...buffer.entries()].map(([k, n]) => { const i = k.indexOf('\n'); return { what: k.slice(0, i), key: k.slice(i + 1), n } })
  buffer.clear()
  try {
    const pg = await pool()
    await pg.query(
      `insert into kith_stats (day, what, key, n)
       select (now() at time zone 'America/Los_Angeles')::date, x.what, x.key, x.n from unnest($1::varchar[], $2::varchar[], $3::int[]) as x(what, key, n)
       on conflict (day, what, key) do update set n = kith_stats.n + excluded.n`,
      [rows.map((r) => r.what), rows.map((r) => r.key), rows.map((r) => r.n)],
    )
    // "most watched" lists read videos.views, so plays are added there too (no hooks: nothing is re-rendered for it)
    const plays = rows.filter((r) => r.what === 'play')
    if (plays.length) {
      const args = [plays.map((r) => r.key), plays.map((r) => r.n)]
      await pg.query(`update videos v set views = coalesce(v.views, 0) + x.n from unnest($1::varchar[], $2::int[]) as x(video_id, n) where v.video_id = x.video_id`, args)
      // the admin edits the latest saved version of a video; keep its number in step so saving does not put an old count back
      await pg.query(`update _videos_v ver set version_views = coalesce(ver.version_views, 0) + x.n from unnest($1::varchar[], $2::int[]) as x(video_id, n) join videos v on v.video_id = x.video_id where ver.parent_id = v.id and ver.latest = true`, args)
    }
  } catch (e) {
    console.error('stats flush failed', (e as Error).message)
  }
}

export const count = (what: What, key: string) => {
  if (buffer.size >= MAX_KEYS && !buffer.has(`${what}\n${key}`)) return
  buffer.set(`${what}\n${key}`, (buffer.get(`${what}\n${key}`) || 0) + 1)
  if (!scheduled) {
    scheduled = true
    const later = new Promise<void>((r) => setTimeout(r, FLUSH_MS)).then(flush)
    try { waitUntil(later) } catch { /* outside Vercel the timer alone is enough */ }
  }
}

const BOT = /bot|crawl|spider|slurp|preview|monitor|lighthouse|headless|facebookexternalhit|curl|wget|python|scrapy|httpclient|okhttp|go-http/i

/** Handles one report from a page. Returns nothing useful on purpose. */
export const record = (body: any, userAgent: string, host: string, memberId: number | null = null) => {
  if (!body || typeof body !== 'object' || BOT.test(userAgent || '')) return
  if (typeof body.p === 'string' && body.p.startsWith('/') && body.p.length <= 300 && !/[\s<>"]/.test(body.p)) {
    count('view', body.p.replace(/\/+$/, '') || '/')
    if (body.r !== undefined) {
      // first page of a visit: where it came from
      const r = typeof body.r === 'string' ? body.r.toLowerCase().replace(/^www\./, '').slice(0, 120) : ''
      count('ref', r && /^[a-z0-9.-]+$/.test(r) && r !== host.replace(/:\d+$/, '').replace(/^www\./, '') ? r : '(direct)')
    }
  }
  if (typeof body.play === 'string' && /^\d{6,20}$/.test(body.play)) {
    count('play', body.play)
    if (memberId) remember(memberId, body.play)
  }
}

/** Watch history of a signed-in member: one row per member and video, with the number of plays and the last time. */
const remember = (memberId: number, videoId: string) => {
  const work = (async () => {
    try {
      await (await pool()).query(
        `insert into kith_watch (member_id, video_id) select $1, v.id from videos v where v.video_id = $2 limit 1
         on conflict (member_id, video_id) do update set plays = kith_watch.plays + 1, last_at = now()`, [memberId, videoId])
    } catch (e) { console.error('watch history failed', (e as Error).message) }
  })()
  try { waitUntil(work) } catch { /* outside Vercel the promise just runs */ }
}

// ---- reading, for the admin dashboard ----
const q = async (sql: string, params: any[] = []) => (await (await pool()).query(sql, params)).rows as any[]
const TODAY = `(now() at time zone 'America/Los_Angeles')::date`

export const dashboardStats = async () => {
  const [totals, daily, topVideoPages, topPlays, topPosts, topPages, refs, content] = await Promise.all([
    q(`select what,
         coalesce(sum(n) filter (where day = ${TODAY}), 0)::int today,
         coalesce(sum(n) filter (where day = ${TODAY} - 1), 0)::int yesterday,
         coalesce(sum(n) filter (where day > ${TODAY} - 7), 0)::int d7,
         coalesce(sum(n) filter (where day > ${TODAY} - 30), 0)::int d30
       from kith_stats where day > ${TODAY} - 30 group by what`),
    q(`select d::date as day, coalesce((select sum(n) from kith_stats s where s.day = d::date and s.what = 'view'), 0)::int views,
              coalesce((select sum(n) from kith_stats s where s.day = d::date and s.what = 'play'), 0)::int plays,
              coalesce((select sum(n) from kith_stats s where s.day = d::date and s.what = 'ref'), 0)::int visits
       from generate_series(${TODAY} - 29, ${TODAY}, interval '1 day') d order by d`),
    q(`select v.title, v.path, sum(s.n)::int n from kith_stats s join videos v on '/' || v.path = s.key where s.what = 'view' and s.day > ${TODAY} - 30 group by v.id order by n desc limit 10`),
    q(`select v.title, v.path, sum(s.n)::int n from kith_stats s join videos v on v.video_id = s.key where s.what = 'play' and s.day > ${TODAY} - 30 group by v.id order by n desc limit 10`),
    q(`select p.title, p.path, sum(s.n)::int n from kith_stats s join posts p on '/' || p.path = s.key where s.what = 'view' and s.day > ${TODAY} - 30 group by p.id order by n desc limit 10`),
    q(`select key as path, sum(n)::int n from kith_stats where what = 'view' and day > ${TODAY} - 30 group by key order by n desc limit 10`),
    q(`select key as host, sum(n)::int n from kith_stats where what = 'ref' and day > ${TODAY} - 30 group by key order by n desc limit 10`),
    q(`select (select count(*) from videos where _status = 'published')::int videos, (select count(*) from posts where _status = 'published')::int posts,
              (select count(*) from experts)::int experts, (select count(*) from posts where _status = 'draft')::int post_drafts,
              (select count(*) from videos where _status = 'draft')::int video_drafts,
              (select count(*) from posts where _status = 'published' and published_at > now() - interval '30 days')::int new_posts,
              (select count(*) from videos where _status = 'published' and published_at > now() - interval '30 days')::int new_videos,
              (select count(*) from members)::int members, (select count(*) from members where plan = 'premium')::int premium,
              (select count(*) from members where plan = 'premium_plus')::int premium_plus,
              (select count(*) from members where created_at > now() - interval '1 day')::int members_1d,
              (select count(*) from members where created_at > now() - interval '7 days')::int members_7d,
              (select count(*) from members where created_at > now() - interval '30 days')::int members_30d`),
  ])
  const t = (what: What) => totals.find((r) => r.what === what) || { today: 0, yesterday: 0, d7: 0, d30: 0 }
  return { views: t('view'), plays: t('play'), visits: t('ref'), daily, topVideoPages, topPlays, topPosts, topPages, refs, content: content[0] }
}
