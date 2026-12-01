import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'

export const db = cache(async () => getPayload({ config }))
const cached = <A extends any[], R>(fn: (...a: A) => Promise<R>, key: string, revalidate = 3600) => unstable_cache(fn, [key], { revalidate, tags: ['listings'] })

export const PAGE = 24
export const cardVideo = { title: true, path: true, videoId: true, thumbnail: true, duration: true, expert: true, views: true } as const
export const cardPost = { title: true, path: true, image: true, summary: true, excerpt: true, publishedAt: true, author: true, otherAuthor: true, seo: true } as const

const first = async (collection: any, path: string, depth = 1) => {
  const p = await db()
  const r = await p.find({ collection, where: { path: { equals: path } }, limit: 1, depth, draft: false })
  return (r.docs[0] as any) || null
}

export type Resolved = { type: 'video' | 'category' | 'article' | 'page' | 'expert' | 'expertCategory' | 'post' | 'author' | 'playlist'; doc: any } | { type: 'redirect'; to: string } | null

/** Find what lives at a path. Prefixes narrow the lookup; everything else checks the shared namespace. */
export const resolvePath = cache(async (path: string): Promise<Resolved> => {
  const tryIn = async (pairs: [Exclude<Resolved, null>['type'], string][]) => {
    const docs = await Promise.all(pairs.map(([, c]) => first(c, path)))
    const i = docs.findIndex(Boolean)
    return i >= 0 ? ({ type: pairs[i][0], doc: docs[i] } as Resolved) : null
  }
  let hit: Resolved = null
  if (path.startsWith('expert/')) hit = await tryIn([['expert', 'experts']])
  else if (path.startsWith('experts/')) hit = await tryIn([['expertCategory', 'expert-categories']])
  else if (path.startsWith('blogs/')) hit = await tryIn(path.split('/').length > 2 ? [['post', 'posts']] : [['author', 'authors']])
  else if (path.startsWith('playlist/')) hit = await tryIn([['playlist', 'playlists']])
  if (!hit) hit = await tryIn([['category', 'categories'], ['video', 'videos'], ['article', 'articles'], ['page', 'pages'], ['post', 'posts'], ['expert', 'experts'], ['playlist', 'playlists']])
  if (hit) return hit
  const p = await db()
  const r = await p.find({ collection: 'redirects', where: { from: { in: [path, path.toLowerCase()] } }, limit: 1, depth: 0 })
  return r.docs[0] ? { type: 'redirect', to: (r.docs[0] as any).to } : null
})

export const topCategories = cached(async () => {
  const p = await db()
  const all = (await p.find({ collection: 'categories', limit: 1000, depth: 0, sort: 'weight', select: { name: true, shortName: true, path: true, parent: true, level: true, weight: true } })).docs as any[]
  const kids = (id: number) => all.filter((c) => c.parent === id)
  return all.filter((c) => c.level === 0).map((g) => ({ ...g, topics: kids(g.id).map((t) => ({ ...t, subtopics: kids(t.id) })) }))
}, 'topCategories')

export const descendantIds = async (id: number): Promise<number[]> => {
  const tree = await topCategories()
  for (const g of tree) {
    if (g.id === id) return [g.id, ...g.topics.flatMap((t: any) => [t.id, ...t.subtopics.map((s: any) => s.id)])]
    for (const t of g.topics) {
      if (t.id === id) return [t.id, ...t.subtopics.map((s: any) => s.id)]
      if (t.subtopics.some((s: any) => s.id === id)) return [id]
    }
  }
  return [id]
}

export const list = async (collection: 'videos' | 'posts' | 'articles' | 'experts' | 'playlists' | 'pages' | 'authors', where: Where, opts: { page?: number; limit?: number; sort?: string; select?: any; depth?: number } = {}) => {
  const p = await db()
  return p.find({ collection, where, page: opts.page ?? 1, limit: opts.limit ?? PAGE, sort: opts.sort ?? '-publishedAt', select: opts.select, depth: opts.depth ?? 1, draft: false } as any)
}

export const videosIn = (catIds: number[], page = 1, limit = PAGE) => list('videos', { categories: { in: catIds } }, { page, limit, sort: '-views', select: cardVideo })
export const postsIn = (catIds: number[], limit = 6, page = 1) => list('posts', { or: [{ primaryCategory: { in: catIds } }, { categories: { in: catIds } }] }, { page, limit, select: cardPost })
export const articlesIn = (catIds: number[], limit = 6) => list('articles', { categories: { in: catIds } }, { limit, select: cardPost })
export const latestPosts = cached(async (limit: number) => (await list('posts', {}, { limit, select: cardPost })).docs, 'latestPosts', 600)
export const trendingVideos = cached(async (limit: number) => (await list('videos', {}, { limit, sort: '-views', select: cardVideo })).docs, 'trendingVideos')
export const featuredExperts = cached(async (limit: number) => (await list('experts', { hidden: { not_equals: true } }, { limit, sort: '-videoCount', select: { name: true, path: true, photo: true, jobTitle: true, videoCount: true }, depth: 0 })).docs, 'featuredExperts')

/** Editors' featured videos for each of the given categories: { categoryId: [video cards] }. */
export const featuredVideosFor = async (catIds: number[]): Promise<Record<number, any[]>> => {
  if (!catIds.length) return {}
  const p: any = await db()
  const r = await p.db.pool.query(`select parent_id, videos_id from categories_rels where path = 'featuredVideos' and videos_id is not null and parent_id = any($1::int[]) order by parent_id, "order"`, [catIds])
  if (!r.rows.length) return {}
  const vids = (await list('videos', { id: { in: [...new Set(r.rows.map((x: any) => x.videos_id))] } }, { limit: 300, select: cardVideo })).docs as any[]
  const byId = new Map(vids.map((v) => [v.id, v]))
  const out: Record<number, any[]> = {}
  for (const x of r.rows) { const v = byId.get(x.videos_id); if (v) (out[x.parent_id] ||= []).push(v) }
  return out
}

const GROUP_PLAYLIST: Record<string, string> = { baby: 'first year', toddler: 'toddler', preschooler: 'preschooler', elementary: 'elementary', teenager: 'must see teen videos', pregnancy: 'pregnancy', adoption: 'adoption', 'all-parents': 'all parents', 'special-needs': 'autism' }
/** The "Must See ..." playlist that belongs beside a category, chosen by its age group. */
export const sidePlaylist = cached(async (groupPath: string) => {
  const p: any = await db()
  const r = await p.db.pool.query(`select id from playlists where coalesce(cover, '') <> '' and lower(title) like $1 order by featured desc, id limit 1`, [`%${GROUP_PLAYLIST[groupPath] || 'all parents'}%`])
  if (!r.rows[0]) return null
  return (await p.findByID({ collection: 'playlists', id: r.rows[0].id, depth: 1, select: { title: true, path: true, cover: true, videos: true } })) as any
}, 'sidePlaylist2')

/** Curated playlists for the Top Videos board, each with its first three videos. */
export const playlistBoard = cached(async () => {
  const p: any = await db()
  const pls = (await p.find({ collection: 'playlists', limit: 200, depth: 0, sort: '-featured', select: { title: true, path: true, cover: true, videos: true, featured: true } })).docs as any[]
  const shown = pls.filter((x) => (x.videos || []).length > 0).sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || Number(Boolean(b.cover)) - Number(Boolean(a.cover)) || b.videos.length - a.videos.length)
  const ids = [...new Set(shown.flatMap((x) => x.videos.slice(0, 3)))]
  const vids = ids.length ? ((await list('videos', { id: { in: ids } }, { limit: 500, select: cardVideo })).docs as any[]) : []
  const byId = new Map(vids.map((v) => [v.id, { id: v.id, title: v.title, path: v.path, videoId: v.videoId, thumbnail: v.thumbnail, expert: v.expert && typeof v.expert === 'object' ? { name: v.expert.name, path: v.expert.path } : null }]))
  return shown.map((x) => ({ id: x.id, title: x.title, path: x.path, cover: x.cover, count: x.videos.length, first: x.videos.slice(0, 3).map((id: number) => byId.get(id)).filter(Boolean) as any[] }))
}, 'playlistBoard')

/** Expert categories as a two-level tree (for the experts navigation). */
export const expertTree = cached(async () => {
  const p = await db()
  const all = (await p.find({ collection: 'expert-categories', limit: 300, depth: 0, sort: 'name', select: { name: true, path: true, parent: true } })).docs as any[]
  return all.filter((c) => !c.parent).map((r) => ({ id: r.id, name: r.name, path: r.path, children: all.filter((c) => c.parent === r.id).map((c) => ({ id: c.id, name: c.name, path: c.path })) }))
}, 'expertTree')

/** Topics an expert has the most videos in. */
export const expertTopics = cached(async (expertId: number) => {
  const p: any = await db()
  const r = await p.db.pool.query(`select c.id, c.name, c.path, count(*)::int n from videos v join categories c on c.id = v.primary_category_id where v.expert_id = $1 and v._status = 'published' and c.level > 0 group by 1, 2, 3 order by n desc, c.name limit 8`, [expertId])
  return r.rows as { id: number; name: string; path: string; n: number }[]
}, 'expertTopics')

/** Blog authors with their most recent post, newest first (the "KITH Voices" list). */
export const voices = cached(async (limit: number) => {
  const p: any = await db()
  const r = await p.db.pool.query(
    `select * from (select distinct on (a.id) a.id, a.name, a.path, a.photo, p.title, p.path as post_path, p.published_at
       from authors a join posts p on p.author_id = a.id where p._status = 'published' and p.published_at is not null
       order by a.id, p.published_at desc) x order by (coalesce(photo, '') <> '') desc, published_at desc limit $1`, [limit])
  return r.rows as { id: number; name: string; path: string; photo: string | null; title: string; post_path: string }[]
}, 'voices', 3600)

/** One post from the archive, changing daily, so older posts keep getting a turn at the top of the blog. */
export const archivePick = cached(async (day: number) => {
  const p: any = await db()
  const r = await p.db.pool.query(`select id from posts where _status = 'published' and coalesce(image, '') <> '' order by id offset ($1 % greatest((select count(*) from posts where _status = 'published' and coalesce(image, '') <> ''), 1)) limit 1`, [day * 7919])
  if (!r.rows[0]) return null
  return ((await list('posts', { id: { equals: r.rows[0].id } }, { limit: 1, select: cardPost })).docs[0] as any) || null
}, 'archivePick', 3600)

/** Month archive buckets for the blog: [{ ym: '2024-05', n: 21 }] newest first. */
export const blogMonths = cached(async () => {
  const p: any = await db()
  const r = await p.db.pool.query(`select to_char(published_at at time zone 'UTC','YYYY-MM') ym, count(*)::int n from posts where _status='published' and published_at is not null group by 1 order by 1 desc`)
  return r.rows as { ym: string; n: number }[]
}, 'blogMonths')

const VIDEO_FTS = `to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'') || ' ' || coalesce(transcript,''))`
const POST_FTS = `to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'') || ' ' || coalesce(summary,''))`
/** Full-text search (Postgres), ranked by relevance then popularity. */
export const search = async (q: string, limit = 24) => {
  const term = q.trim()
  if (term.length < 2) return { videos: [], posts: [], experts: [] }
  const pg = ((await db()) as any).db.pool
  const ids = async (table: string, vec: string, order: string, n: number) =>
    ((await pg.query(`select id from ${table} where _status='published' and ${vec} @@ websearch_to_tsquery('english', $1) order by ts_rank(${vec}, websearch_to_tsquery('english', $1)) desc, ${order} limit ${n}`, [term])).rows as any[]).map((r) => r.id)
  const [vIds, pIds, experts] = await Promise.all([
    ids('videos', VIDEO_FTS, 'views desc nulls last', limit),
    ids('posts', POST_FTS, 'published_at desc nulls last', 10),
    list('experts', { name: { like: term } }, { limit: 8, sort: 'name', select: { name: true, path: true, photo: true, jobTitle: true }, depth: 0 }),
  ])
  const inOrder = async (collection: 'videos' | 'posts', idList: number[], select: any) => {
    if (!idList.length) return []
    const docs = (await list(collection, { id: { in: idList } }, { limit: idList.length, select })).docs as any[]
    return idList.map((id) => docs.find((d) => d.id === id)).filter(Boolean)
  }
  return { videos: await inOrder('videos', vIds, cardVideo), posts: await inOrder('posts', pIds, cardPost), experts: experts.docs }
}
