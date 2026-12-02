import React from 'react'
import { dashboardStats } from '@/lib/stats'

/**
 * Statistics panel at the top of the admin dashboard (administrators and editors only).
 * Everything is counted by the site itself: page views, video plays, visits and where they came from.
 */
const fmt = (n: number) => Number(n || 0).toLocaleString('en-US')
const card: React.CSSProperties = { border: '1px solid var(--theme-elevation-150)', borderRadius: 4, padding: '14px 16px', background: 'var(--theme-elevation-50)' }
const grid = (min: number): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 16, marginBottom: 16 })
const small: React.CSSProperties = { fontSize: 12, color: 'var(--theme-elevation-600)' }

const Tile = ({ label, t }: { label: string; t: { today: number; yesterday: number; d7: number; d30: number } }) => (
  <div style={card}>
    <div style={small}>{label} today</div>
    <div style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.2 }}>{fmt(t.today)}</div>
    <div style={small}>Yesterday {fmt(t.yesterday)} · 7 days {fmt(t.d7)} · 30 days {fmt(t.d30)}</div>
  </div>
)

const List = ({ title, rows, empty }: { title: string; rows: { label: string; href?: string; n: number }[]; empty: string }) => (
  <div style={card}>
    <h4 style={{ margin: '0 0 8px' }}>{title}</h4>
    {rows.length === 0 ? <p style={small}>{empty}</p> : (
      <ol style={{ margin: 0, paddingLeft: 18 }}>
        {rows.map((r, i) => (
          <li key={i} style={{ display: 'list-item', marginBottom: 4 }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              {r.href ? <a href={r.href} target="_blank" rel="noopener" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</a> : <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>}
              <strong>{fmt(r.n)}</strong>
            </span>
          </li>
        ))}
      </ol>
    )}
  </div>
)

const Chart = ({ daily }: { daily: { day: string | Date; views: number; plays: number }[] }) => {
  const max = Math.max(1, ...daily.map((d) => d.views))
  const W = 900, H = 140, bw = W / daily.length
  const label = (d: string | Date) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  return (
    <div style={{ ...card, marginBottom: 16 }}>
      <h4 style={{ margin: '0 0 8px' }}>Page views per day, last 30 days <span style={small}>(dark part: video plays)</span></h4>
      <svg viewBox={`0 0 ${W} ${H + 18}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="Page views per day for the last 30 days">
        {daily.map((d, i) => {
          const h = Math.round((d.views / max) * H), ph = Math.min(h, Math.round((d.plays / max) * H))
          return (
            <g key={i}>
              <title>{`${label(d.day)}: ${fmt(d.views)} page views, ${fmt(d.plays)} video plays`}</title>
              <rect x={i * bw + 2} y={H - h} width={bw - 4} height={h} fill="var(--theme-elevation-300)" />
              <rect x={i * bw + 2} y={H - ph} width={bw - 4} height={ph} fill="var(--theme-elevation-800)" />
              {(i % 5 === 0 || i === daily.length - 1) && <text x={i * bw + bw / 2} y={H + 14} fontSize="10" textAnchor="middle" fill="var(--theme-elevation-600)">{label(d.day)}</text>}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export async function Stats(props: any) {
  const role = props?.user?.role
  if (!['admin', 'editor'].includes(role)) return null
  let s: Awaited<ReturnType<typeof dashboardStats>>
  try { s = await dashboardStats() } catch (e) {
    return <div style={{ ...card, marginBottom: 24 }}><h3 style={{ margin: 0 }}>Site statistics</h3><p style={small}>Statistics could not be loaded: {(e as Error).message.slice(0, 160)}</p></div>
  }
  const c = s.content
  return (
    <section style={{ marginBottom: 32 }}>
      <h2 style={{ marginBottom: 12 }}>Site statistics</h2>
      <div style={grid(220)}>
        <Tile label="Page views" t={s.views} />
        <Tile label="Video plays" t={s.plays} />
        <Tile label="Visits" t={s.visits} />
        <div style={card}>
          <div style={small}>Members</div>
          <div style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.2 }}><a href="/admin/collections/members" style={{ textDecoration: 'none' }}>{fmt(c.members)}</a></div>
          <div style={small}>New: 24 hours {fmt(c.members_1d)} · 7 days {fmt(c.members_7d)} · 30 days {fmt(c.members_30d)}</div>
          <div style={small}>Premium {fmt(c.premium)} · Premium+ {fmt(c.premium_plus)}</div>
        </div>
        <div style={card}>
          <div style={small}>Content</div>
          <div style={{ fontSize: 15, lineHeight: 1.6 }}>{fmt(c.videos)} videos · {fmt(c.posts)} blog posts · {fmt(c.experts)} experts</div>
          <div style={small}>Published in the last 30 days: {fmt(c.new_videos)} videos, {fmt(c.new_posts)} posts</div>
          <div style={small}>Waiting as drafts: <a href="/admin/collections/posts?where[_status][equals]=draft">{fmt(c.post_drafts)} posts</a>, <a href="/admin/collections/videos?where[_status][equals]=draft">{fmt(c.video_drafts)} videos</a></div>
        </div>
      </div>
      <Chart daily={s.daily} />
      <div style={grid(300)}>
        <List title="Most played videos, 30 days" empty="No plays counted yet." rows={s.topPlays.map((r: any) => ({ label: r.title, href: '/' + r.path, n: r.n }))} />
        <List title="Most viewed video pages, 30 days" empty="No views counted yet." rows={s.topVideoPages.map((r: any) => ({ label: r.title, href: '/' + r.path, n: r.n }))} />
        <List title="Most read blog posts, 30 days" empty="No views counted yet." rows={s.topPosts.map((r: any) => ({ label: r.title, href: '/' + r.path, n: r.n }))} />
        <List title="Most viewed pages, 30 days" empty="No views counted yet." rows={s.topPages.map((r: any) => ({ label: r.path, href: r.path, n: r.n }))} />
        <List title="Where visits came from, 30 days" empty="No visits counted yet." rows={s.refs.map((r: any) => ({ label: r.host === '(direct)' ? 'Direct or unknown' : r.host, n: r.n }))} />
      </div>
      <p style={small}>Counted by the site itself since statistics were switched on. A visit is the first page a browser opens in a session; search engines and other robots are left out. Days follow Pacific time.</p>
    </section>
  )
}
export default Stats
