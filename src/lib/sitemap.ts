import { db } from './data'
import { SITE } from './urls'

export const SOURCES: Record<string, string> = {
  videos: `select path, updated_at from videos where _status='published'`,
  posts: `select path, updated_at from posts where _status='published' and coalesce(in_sitemap, true)`,
  articles: `select path, updated_at from articles where _status='published'`,
  experts: `select path, updated_at from experts where coalesce(hidden,false)=false`,
  topics: `select path, updated_at from categories union all select path, updated_at from expert_categories`,
  pages: `select path, updated_at from pages where _status='published' union all select path, updated_at from playlists union all select path, updated_at from authors where post_count > 0
          union all select 'articles/' || to_char(published_at at time zone 'UTC','YYYY/MM'), max(updated_at) from posts where _status='published' and published_at is not null group by 1`,
}
export const STATIC = ['', 'articles', 'experts', 'experts/glossary', 'playlists', 'press', 'cartoons', 'top-products', 'top-products/award-winning-toys', 'top-products/baby-products', 'top-products/board-games', 'top-products/kids-and-family', 'top-products/sports-products', 'livetv']
export const CHUNK = 5000

export const query = async (sql: string) => ((await ((await db()) as any).db.pool.query(sql)).rows as { path: string; updated_at: Date | null }[])
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const loc = (path: string) => esc(SITE + '/' + path.split('/').map(encodeURIComponent).join('/'))
export const xml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400' } })
