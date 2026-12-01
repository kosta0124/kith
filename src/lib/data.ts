import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import queues from '@/content/queues.json'

/** Editors' orderings carried over from the old site (lists of old node ids): experts wall, home page experts, playlists. */
const FEATURED_EXPERTS = [...queues.featuredExperts].reverse() // the old home page showed this queue newest first
const rank = (list: number[]) => { const m = new Map(list.map((n, i) => [n, i])); return (d: any) => m.get(Number(d.legacyNid)) ?? 1e9 }

export const db = cache(async () => getPayload({ config }))
/**
 * Every read made for a public page goes through the same access rules as an anonymous visitor: drafts and
 * unpublished documents are never returned, including ones reached through a relationship (a draft video in a playlist).
 */
const PUBLIC = { overrideAccess: false } as const
const cached = <A extends any[], R>(fn: (...a: A) => Promise<R>, key: string, revalidate = 3600) => unstable_cache(fn, [key], { revalidate, tags: ['listings'] })

export const PAGE = 24
export const cardVideo = { title: true, path: true, videoId: true, thumbnail: true, thumbnailUpload: true, duration: true, expert: true, views: true } as const
export const cardPost = { title: true, path: true, image: true, imageUpload: true, summary: true, excerpt: true, publishedAt: true, author: true, otherAuthor: true, seo: true } as const

const first = async (collection: any, path: string, depth = 1) => {
  const p = await db()
  const r = await p.find({ collection, where: { path: { equals: path } }, limit: 1, depth, draft: false, ...PUBLIC })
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
  const r = await p.find({ collection: 'redirects', where: { from: { in: [path, path.toLowerCase()] } }, limit: 1, depth: 0, ...PUBLIC })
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
  return p.find({ collection, where, page: opts.page ?? 1, limit: opts.limit ?? PAGE, sort: opts.sort ?? '-publishedAt', select: opts.select, depth: opts.depth ?? 1, draft: false, ...PUBLIC } as any)
}

export const videosIn = (catIds: number[], page = 1, limit = PAGE) => list('videos', { categories: { in: catIds } }, { page, limit, sort: '-views', select: cardVideo })
export const postsIn = (catIds: number[], limit = 6, page = 1) => list('posts', { or: [{ primaryCategory: { in: catIds } }, { categories: { in: catIds } }] }, { page, limit, select: cardPost })
export const articlesIn = (catIds: number[], limit = 6) => list('articles', { categories: { in: catIds } }, { limit, select: cardPost })
export const latestPosts = cached(async (limit: number) => (await list('posts', {}, { limit, select: cardPost })).docs, 'latestPosts', 600)
export const trendingVideos = cached(async (limit: number) => (await list('videos', {}, { limit, sort: '-views', select: cardVideo })).docs, 'trendingVideos')
const expertCard = { name: true, shortName: true, path: true, photo: true, photoUpload: true, jobTitle: true, cardTitle: true, videoCount: true, legacyNid: true } as const
export const featuredExperts = cached(async (limit: number) => {
  const picked = ((await list('experts', { and: [{ legacyNid: { in: FEATURED_EXPERTS } }, { hidden: { not_equals: true } }] }, { limit: 20, sort: 'name', select: expertCard, depth: 1 })).docs as any[]).sort((a, b) => rank(FEATURED_EXPERTS)(a) - rank(FEATURED_EXPERTS)(b))
  const rest = picked.length >= limit ? [] : ((await list('experts', { and: [{ hidden: { not_equals: true } }, { id: { not_in: picked.map((e) => e.id).concat(0) } }] }, { limit, sort: '-videoCount', select: expertCard, depth: 1 })).docs as any[])
  return [...picked, ...rest].slice(0, limit)
}, 'featuredExperts2')

/** One page of the experts wall: the editors' order first, then everyone else by number of videos. */
export const expertWall = cached(async (page: number, per: number) => {
  const all = ((await list('experts', { hidden: { not_equals: true } }, { limit: 2000, sort: '-videoCount', depth: 0, select: { legacyNid: true, videoCount: true } })).docs as any[])
  const r = rank(queues.expertWall)
  const ids = all.map((e, i) => ({ id: e.id, k: r(e), i })).sort((a, b) => a.k - b.k || a.i - b.i).map((e) => e.id)
  const slice = ids.slice((page - 1) * per, page * per)
  const docs = slice.length ? ((await list('experts', { id: { in: slice } }, { limit: per, sort: 'name', depth: 1, select: expertCard })).docs as any[]) : []
  const pos = new Map(slice.map((id, i) => [id, i]))
  return { docs: docs.sort((a, b) => pos.get(a.id)! - pos.get(b.id)!), totalPages: Math.max(1, Math.ceil(ids.length / per)) }
}, 'expertWall')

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
  return (await p.findByID({ collection: 'playlists', id: r.rows[0].id, depth: 1, select: { title: true, path: true, cover: true, coverUpload: true, videos: true }, ...PUBLIC })) as any
}, 'sidePlaylist3')

/** Curated playlists for the Top Videos board, each with its first three videos. */
export const playlistBoard = cached(async () => {
  const p: any = await db()
  const pls = (await p.find({ collection: 'playlists', limit: 200, depth: 0, sort: '-featured', select: { title: true, path: true, cover: true, coverUpload: true, videos: true, featured: true, legacyNid: true } })).docs as any[]
  const covers = await mediaUrls(pls.map((x) => x.coverUpload))
  const shown = pls.filter((x) => (x.videos || []).length > 0).sort((a, b) => rank(queues.playlists)(a) - rank(queues.playlists)(b) || Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || Number(Boolean(b.cover)) - Number(Boolean(a.cover)) || b.videos.length - a.videos.length)
  const ids = [...new Set(shown.flatMap((x) => x.videos.slice(0, 3)))]
  const vids = ids.length ? ((await list('videos', { id: { in: ids } }, { limit: 500, select: cardVideo })).docs as any[]) : []
  const byId = new Map(vids.map((v) => [v.id, { id: v.id, title: v.title, path: v.path, videoId: v.videoId, thumbnail: v.thumbnail, expert: v.expert && typeof v.expert === 'object' ? { name: v.expert.name, path: v.expert.path } : null }]))
  return shown.map((x) => ({ id: x.id, title: x.title, path: x.path, cover: x.cover, coverUrl: covers.get(Number(x.coverUpload)) || null, count: x.videos.length, first: x.videos.slice(0, 3).map((id: number) => byId.get(id)).filter(Boolean) as any[] }))
}, 'playlistBoard3')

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

/** Addresses of uploaded images by media id (for lists that read rows directly). */
const mediaUrls = async (ids: any[]): Promise<Map<number, string>> => {
  const want = [...new Set(ids.filter(Boolean).map(Number))]
  if (!want.length) return new Map()
  const p: any = await db()
  const docs = (await p.find({ collection: 'media', where: { id: { in: want } }, limit: want.length, depth: 0, ...PUBLIC })).docs as any[]
  return new Map(docs.filter((d) => d.url).map((d) => [d.id, d.url as string]))
}

/** Blog authors with their most recent post, newest first (the "KITH Voices" list). */
export const voices = cached(async (limit: number) => {
  const p: any = await db()
  const r = await p.db.pool.query(
    `select * from (select distinct on (a.id) a.id, a.name, a.path, a.photo, a.photo_upload_id, a.tagline, p.title, p.path as post_path, p.published_at
       from authors a join posts p on p.author_id = a.id where p._status = 'published' and p.published_at is not null
       order by a.id, p.published_at desc) x order by (coalesce(photo, '') <> '' or photo_upload_id is not null) desc, published_at desc limit $1`, [limit])
  const urls = await mediaUrls(r.rows.map((x: any) => x.photo_upload_id))
  return r.rows.map((x: any) => ({ ...x, photoUrl: urls.get(x.photo_upload_id) || null })) as { id: number; name: string; path: string; photo: string | null; photoUrl: string | null; tagline: string | null; title: string; post_path: string }[]
}, 'voices3', 3600)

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

const POST_FTS2 = `to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'') || ' ' || coalesce(search_text,''))`

/** One page of search results: videos and blog posts ranked together (title matches first), plus matching experts. */
export const searchPage = async (q: string, type: 'all' | 'videos' | 'articles', page = 1, per = 20) => {
  const term = q.trim()
  const empty = { rows: [] as any[], total: 0, videos: 0, articles: 0, experts: [] as any[], totalPages: 0 }
  if (term.length < 2) return empty
  const pg = ((await db()) as any).db.pool
  const tsq = `websearch_to_tsquery('english', $1)`
  // rank on title and keywords only: reading every matched transcript or post body again just to rank made broad searches slow
  const title = `ts_rank(to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'')), ${tsq})`
  const v = `select 'v' k, id, ${title} r, coalesce(views, 0)::float pop from videos where _status = 'published' and ${VIDEO_FTS} @@ ${tsq}`
  const p = `select 'p' k, id, ${title} r, (extract(epoch from coalesce(published_at, now() - interval '20 years')) / 1e6)::float pop from posts where _status = 'published' and ${POST_FTS2} @@ ${tsq}`
  const src = type === 'videos' ? v : type === 'articles' ? p : `${v} union all ${p}`
  const like = `%${term.replace(/[%_]/g, ' ')}%`
  const [hits, counts, exp] = await Promise.all([
    pg.query(`select k, id from (${src}) x order by r desc, pop desc, id limit ${per} offset ${(Math.max(1, page) - 1) * per}`, [term]),
    pg.query(`select (select count(*) from videos where _status = 'published' and ${VIDEO_FTS} @@ ${tsq})::int v, (select count(*) from posts where _status = 'published' and ${POST_FTS2} @@ ${tsq})::int p`, [term]),
    pg.query(`select id from experts where coalesce(hidden, false) = false and (name ilike $2 or job_title ilike $2 or card_title ilike $2 or to_tsvector('english', coalesce(name,'') || ' ' || coalesce(job_title,'') || ' ' || coalesce(card_title,'')) @@ ${tsq}) order by (name ilike $2) desc, video_count desc nulls last limit 10`, [term, like]),
  ])
  const idsOf = (k: string) => hits.rows.filter((r: any) => r.k === k).map((r: any) => r.id)
  const [vd, pd, ed] = await Promise.all([
    idsOf('v').length ? list('videos', { id: { in: idsOf('v') } }, { limit: per, select: { ...cardVideo, seo: true } }) : { docs: [] },
    idsOf('p').length ? list('posts', { id: { in: idsOf('p') } }, { limit: per, select: cardPost }) : { docs: [] },
    exp.rows.length ? list('experts', { id: { in: exp.rows.map((r: any) => r.id) } }, { limit: 10, sort: 'name', depth: 1, select: expertCard }) : { docs: [] },
  ])
  const find = (k: string, id: number) => ((k === 'v' ? vd.docs : pd.docs) as any[]).find((d) => d.id === id)
  const rows = hits.rows.map((r: any) => ({ kind: r.k === 'v' ? 'video' : 'post', doc: find(r.k, r.id) })).filter((r: any) => r.doc)
  const order = new Map(exp.rows.map((r: any, i: number) => [r.id, i]))
  const total = type === 'videos' ? counts.rows[0].v : type === 'articles' ? counts.rows[0].p : counts.rows[0].v + counts.rows[0].p
  return { rows, total, videos: counts.rows[0].v as number, articles: counts.rows[0].p as number, experts: (ed.docs as any[]).sort((a, b) => (order.get(a.id) as number) - (order.get(b.id) as number)), totalPages: Math.ceil(total / per) }
}
