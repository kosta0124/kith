/* Imports the Drupal 7 database into Payload. Usage: KITH_IMPORT=1 npx payload run src/import/run.ts -- [steps] */
import { getPayload } from 'payload'
import config from '../payload.config'
import fs from 'fs'
import path from 'path'
import { src, rows, fileUri, iso, clean, seoFrom, pool, aliasMap, type Conn } from './lib'

const ALL = ['categories', 'expertCategories', 'experts', 'authors', 'videos', 'posts', 'articles', 'playlists', 'pages', 'redirects', 'finish']
const argSteps = process.argv.slice(2).filter((a) => ALL.includes(a))
const steps = argSteps.length ? argSteps : ALL
const ctx = { skipRevalidate: true }
const PLAYLIST_JUNK = /^(favorites|watch later queue|new playlist.*|.*\btest\b.*|test\d*|asdf\w*|g6|playlist \d+)$/i
const STAFF = `(n.uid=1 or n.uid in (select ur.uid from users_roles ur join role r on r.rid=ur.rid where r.name in ('administrator','editor','executive')))`

const payload = await getPayload({ config })
const c: Conn = await src()
const t0 = Date.now()
const log = (m: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`)

/** legacy id -> new id for a collection */
const idMap = async (collection: any, field: string) => {
  const m = new Map<number, number>()
  let page = 1
  for (;;) {
    const r = await payload.find({ collection, limit: 5000, page, depth: 0, pagination: true, select: { [field]: true } as any, draft: false, overrideAccess: true })
    for (const d of r.docs as any[]) if (d[field] != null) m.set(Number(d[field]), d.id)
    if (!r.hasNextPage) break
    page++
  }
  return m
}
const metaMap = async (type: string) => new Map((await rows<{ entity_id: number; data: Buffer }>(c, `select m.entity_id, m.data from metatag m join (select entity_id, max(revision_id) r from metatag where entity_type=? group by entity_id) x on x.entity_id=m.entity_id and x.r=m.revision_id where m.entity_type=?`, [type, type])).map((r) => [r.entity_id, r.data]))
const one = async (table: string, col: string, bundle?: string, type = 'node') =>
  new Map((await rows<any>(c, `select entity_id, ${col} v from ${table} where entity_type=? and deleted=0 ${bundle ? 'and bundle=?' : ''} order by delta desc`, bundle ? [type, bundle] : [type])).map((r) => [r.entity_id, r.v]))
const many = async (table: string, col: string, type = 'node') => {
  const m = new Map<number, any[]>()
  for (const r of await rows<any>(c, `select entity_id, ${col} v from ${table} where entity_type=? and deleted=0 order by entity_id, delta`, [type])) (m.get(r.entity_id) ?? m.set(r.entity_id, []).get(r.entity_id)!).push(r.v)
  return m
}
const fileOf = async (table: string, col: string, type = 'node') =>
  new Map((await rows<any>(c, `select t.entity_id, f.uri from ${table} t join file_managed f on f.fid=t.${col} where t.entity_type=? and t.deleted=0 order by t.delta desc`, [type])).map((r) => [r.entity_id, fileUri(r.uri)]))

// ---------- taxonomy ----------
const importTerms = async (collection: 'categories' | 'expert-categories', vid: number) => {
  const alias = await aliasMap(c, 'taxonomy/term/')
  const meta = await metaMap('taxonomy_term')
  const terms = await rows<any>(c, `select t.tid, t.name, t.description, t.weight, h.parent from taxonomy_term_data t join taxonomy_term_hierarchy h on h.tid=t.tid where t.vid=? group by t.tid order by h.parent, t.weight`, [vid])
  const byTid = new Map(terms.map((t) => [t.tid, t]))
  const depth = (t: any): number => (t.parent && byTid.get(t.parent) ? 1 + depth(byTid.get(t.parent)) : 0)
  const extra: Record<string, Map<number, any>> = collection === 'categories' ? {
    shortName: await one('field_data_field_short_name', 'field_short_name_value', undefined, 'taxonomy_term'),
    cta: await one('field_data_field_category_cta', 'field_category_cta_value', undefined, 'taxonomy_term'),
    image: await fileOf('field_data_field_category_image', 'field_category_image_fid', 'taxonomy_term'),
    icon: await fileOf('field_data_field_category_icon', 'field_category_icon_fid', 'taxonomy_term'),
  } : {}
  const hot = new Map<number, any[]>()
  if (collection === 'categories') for (const f of ['a', 'b', 'c']) for (const r of await rows<any>(c, `select entity_id, field_hot_link_${f}_url url, field_hot_link_${f}_title title from field_data_field_hot_link_${f} where entity_type='taxonomy_term'`)) (hot.get(r.entity_id) ?? hot.set(r.entity_id, []).get(r.entity_id)!).push({ url: r.url, title: r.title })
  const ids = new Map<number, number>()
  terms.sort((a, b) => depth(a) - depth(b))
  const seen = new Set<string>()
  for (const t of terms) {
    let p = alias.get(`taxonomy/term/${t.tid}`) ?? `${collection}/${t.tid}`
    if (seen.has(p)) p = `${p}-${t.tid}`
    seen.add(p)
    const data: any = { name: t.name, path: p, parent: t.parent ? ids.get(t.parent) : undefined, weight: t.weight, descriptionHtml: clean(t.description), seo: seoFrom(meta.get(t.tid)), legacyTid: t.tid }
    if (collection === 'categories') Object.assign(data, { level: depth(t), shortName: clean(extra.shortName.get(t.tid)), cta: clean(extra.cta.get(t.tid)), image: extra.image.get(t.tid), icon: extra.icon.get(t.tid), hotLinks: hot.get(t.tid) })
    const doc = await payload.create({ collection, data, context: ctx, depth: 0 })
    ids.set(t.tid, doc.id as number)
  }
  log(`${collection}: ${ids.size}`)
}

const nodes = (type: string, extraWhere = '') => rows<any>(c, `select n.nid, n.title, n.uid, n.created, n.changed from node n where n.type=? and n.status=1 ${extraWhere} order by n.nid`, [type])
const body = async (bundle: string) => new Map((await rows<any>(c, `select entity_id, body_value v, body_summary s from field_data_body where entity_type='node' and bundle=? and deleted=0`, [bundle])).map((r) => [r.entity_id, r]))

const run: Record<string, () => Promise<void>> = {
  categories: () => importTerms('categories', 2),
  expertCategories: () => importTerms('expert-categories', 5),

  experts: async () => {
    const alias = await aliasMap(c, 'node/'); const meta = await metaMap('node'); const cat = await idMap('expert-categories', 'legacyTid')
    const f = {
      first: await one('field_data_field_expert_first_name', 'field_expert_first_name_value'), last: await one('field_data_field_expert_last_name', 'field_expert_last_name_value'),
      short: await one('field_data_field_expert_short_name', 'field_expert_short_name_value'), job: await one('field_data_field_job_title', 'field_job_title_value'),
      bio: await one('field_data_field_expert_bio', 'field_expert_bio_value'), books: await one('field_data_field_experts_books', 'field_experts_books_value'),
      res: await one('field_data_field_expert_resources', 'field_expert_resources_value'), kind: await one('field_data_field_expert_or_parent', 'field_expert_or_parent_value'),
      hide: await one('field_data_field_expert_hide', 'field_expert_hide_value'), photo: await fileOf('field_data_field_profile_photo', 'field_profile_photo_fid'),
      cats: await many('field_data_field_expert_category', 'field_expert_category_tid'), intro: await one('field_data_field_expert_intro_video', 'field_expert_intro_video_video_id'),
    }
    const links = new Map<number, any[]>()
    for (const r of await rows<any>(c, `select entity_id, field_expert_links_url url, field_expert_links_title title from field_data_field_expert_links where entity_type='node' order by delta`)) (links.get(r.entity_id) ?? links.set(r.entity_id, []).get(r.entity_id)!).push({ url: r.url, title: r.title })
    const list = await nodes('expert')
    await pool(list, 8, async (n) => {
      await payload.create({ collection: 'experts', context: ctx, depth: 0, data: {
        name: n.title, path: alias.get(`node/${n.nid}`) ?? `node/${n.nid}`, firstName: clean(f.first.get(n.nid)), lastName: clean(f.last.get(n.nid)), shortName: clean(f.short.get(n.nid)),
        jobTitle: clean(f.job.get(n.nid)), bioHtml: clean(f.bio.get(n.nid)), booksHtml: clean(f.books.get(n.nid)), resourcesHtml: clean(f.res.get(n.nid)),
        kind: /parent/i.test(String(f.kind.get(n.nid) ?? '')) ? 'parent' : 'expert', hidden: Number(f.hide.get(n.nid)) === 1, photo: f.photo.get(n.nid), links: links.get(n.nid),
        categories: (f.cats.get(n.nid) ?? []).map((t: number) => cat.get(t)).filter(Boolean) as number[], introVideoId: clean(f.intro.get(n.nid)), seo: seoFrom(meta.get(n.nid)), legacyNid: n.nid,
      } })
    })
    log(`experts: ${list.length}`)
  },

  authors: async () => {
    const alias = await aliasMap(c, 'blog/')
    const us = await rows<any>(c, `select u.uid, u.name, f.uri picture, count(*) posts from node n join users u on u.uid=n.uid left join file_managed f on f.fid=u.picture where n.type='blog' and n.status=1 group by u.uid`)
    const first = await one('field_data_field_first_name', 'field_first_name_value', undefined, 'user'); const last = await one('field_data_field_last_name', 'field_last_name_value', undefined, 'user')
    const bio = await one('field_data_field_biography', 'field_biography_value', undefined, 'user'); const short = await one('field_data_field_short_description', 'field_short_description_value', undefined, 'user')
    const site = await one('field_data_field_website', 'field_website_url', undefined, 'user')
    // blogger profile fields (the ones the blog pages actually show)
    const bBio = await one('field_data_field_blogger_biography', 'field_blogger_biography_value', undefined, 'user'); const bTag = await one('field_data_field_blogger_tagline', 'field_blogger_tagline_value', undefined, 'user')
    const bSite = await one('field_data_field_blogger_company_website', 'field_blogger_company_website_url', undefined, 'user'); const bSiteTitle = await one('field_data_field_blogger_company_website', 'field_blogger_company_website_title', undefined, 'user')
    const bSocial = await many('field_data_field_blogger_social_profiles', 'field_blogger_social_profiles_url', 'user')
    // the path segment actually used by each author's posts
    const seg = new Map((await rows<any>(c, `select n.uid, substring_index(substring_index(a.alias,'/',2),'/',-1) s, count(*) k from node n join url_alias a on a.source=concat('node/',n.nid) where n.type='blog' and n.status=1 and a.alias like 'blogs/%/%' group by n.uid, s order by k`)).map((r) => [r.uid, r.s]))
    const used = new Set<string>()
    for (const u of us) {
      let slug = String(seg.get(u.uid) || alias.get(`blog/${u.uid}`)?.replace(/^blogs\//, '') || u.name || `author-${u.uid}`).toLowerCase().replace(/[^a-z0-9._-]+/g, '-')
      slug = slug.replace(/^-+|-+$/g, '') || `author-${u.uid}`
      if (used.has(slug)) slug = `${slug}-${u.uid}`
      used.add(slug)
      const real = [first.get(u.uid), last.get(u.uid)].map(clean).filter(Boolean).join(' ')
      await payload.create({ collection: 'authors', context: ctx, depth: 0, data: { name: real || u.name || slug, slug, path: `blogs/${slug}`, photo: fileUri(u.picture), bioHtml: clean(bBio.get(u.uid)) ?? clean(bio.get(u.uid)) ?? clean(short.get(u.uid)), tagline: clean(bTag.get(u.uid))?.replace(/<[^>]+>/g, '').slice(0, 200), website: clean(bSite.get(u.uid)) ?? clean(site.get(u.uid)), websiteTitle: clean(bSiteTitle.get(u.uid)), social: (bSocial.get(u.uid) as any) ?? undefined, postCount: u.posts, legacyUid: u.uid } })
    }
    log(`authors: ${us.length}`)
  },

  videos: async () => {
    const alias = await aliasMap(c, 'node/'); const meta = await metaMap('node'); const cat = await idMap('categories', 'legacyTid'); const exp = await idMap('experts', 'legacyNid')
    const f = {
      id: await one('field_data_field_video_source', 'field_video_source_value'), dur: await one('field_data_field_video_duration', 'field_video_duration_value'),
      tr: await one('field_data_field_transcription', 'field_transcription_value'), expert: await one('field_data_field_video_expert', 'field_video_expert_nid'),
      prim: await one('field_data_field_video_primary_category', 'field_video_primary_category_tid'), cats: await many('field_data_field_video_category', 'field_video_category_tid'),
      thumb: await fileOf('field_data_field_video_thumbnail', 'field_video_thumbnail_fid'), views: await one('field_data_field_vid_counter', 'field_vid_counter_value'),
    }
    const tags = new Map((await rows<any>(c, `select v.entity_id, group_concat(t.name order by v.delta separator ', ') k from field_data_field_video_tags v join taxonomy_term_data t on t.tid=v.field_video_tags_tid where v.entity_type='node' group by v.entity_id`)).map((r) => [r.entity_id, r.k]))
    await c.query('set session group_concat_max_len = 100000')
    const likes = new Map((await rows<any>(c, `select entity_id, count(*) k from votingapi_vote where entity_type='node' and value>0 group by entity_id`)).map((r) => [r.entity_id, Number(r.k)]))
    const list = await nodes('videos')
    const seen = new Set<string>()
    await pool(list, 10, async (n) => {
      let p = alias.get(`node/${n.nid}`) ?? `node/${n.nid}`
      if (seen.has(p)) p = `${p}-${n.nid}`
      seen.add(p)
      const cats = [...new Set((f.cats.get(n.nid) ?? []).map((t: number) => cat.get(t)).filter(Boolean))] as number[]
      await payload.create({ collection: 'videos', context: ctx, depth: 0, data: {
        title: n.title, path: p, videoId: clean(f.id.get(n.nid)), duration: f.dur.get(n.nid) ?? undefined, expert: exp.get(Number(f.expert.get(n.nid))), primaryCategory: cat.get(Number(f.prim.get(n.nid))) ?? cats[0],
        categories: cats, transcript: clean(f.tr.get(n.nid)), keywords: clean(tags.get(n.nid)), thumbnail: f.thumb.get(n.nid), views: Number(f.views.get(n.nid) ?? 0), likes: likes.get(n.nid) ?? 0,
        publishedAt: iso(n.created), seo: seoFrom(meta.get(n.nid)), legacyNid: n.nid, _status: 'published',
      } })
    })
    log(`videos: ${list.length}`)
  },

  posts: async () => importArticles('blog', 'posts'),
  articles: async () => importArticles('article', 'articles'),

  playlists: async () => {
    const alias = await aliasMap(c, 'node/'); const vid = await idMap('videos', 'legacyNid'); const meta = await metaMap('node')
    const refs = await many('field_data_kih_video_node_references', 'kih_video_node_references_nid'); const cover = await fileOf('field_data_field_playlist_cover_image', 'field_playlist_cover_image_fid')
    // curated playlists are the ones with a cover image (any author) plus staff ones; personal queues and tests are left out
    const have = await idMap('playlists', 'legacyNid')
    const list = (await nodes('playlist', `and (${STAFF} or n.nid in (select entity_id from field_data_field_playlist_cover_image where deleted=0))`)).filter((n: any) => !have.has(n.nid) && (cover.get(n.nid) || !PLAYLIST_JUNK.test(String(n.title).trim())))
    for (const n of list) await payload.create({ collection: 'playlists', context: ctx, depth: 0, data: { title: n.title, path: alias.get(`node/${n.nid}`) ?? `playlist/${n.nid}`, cover: cover.get(n.nid), videos: (refs.get(n.nid) ?? []).map((x: number) => vid.get(x)).filter(Boolean) as number[], featured: /must[- ]see/i.test(n.title), publishedAt: iso(n.created), seo: seoFrom(meta.get(n.nid)), legacyNid: n.nid } })
    log(`playlists: ${list.length}`)
  },

  pages: async () => {
    const alias = await aliasMap(c, 'node/'); const meta = await metaMap('node')
    const kinds: Record<string, string> = { page: 'page', press: 'press', cartoon: 'cartoon', top_products: 'top-product', landing_page: 'landing', livetv: 'livetv' }
    const img: Record<string, [string, string]> = { press: ['field_data_field_press_image', 'field_press_image_fid'], cartoon: ['field_data_field_cartoon', 'field_cartoon_fid'], top_products: ['field_data_field_product_image', 'field_product_image_fid'], landing_page: ['field_data_field_ld_featured_image', 'field_ld_featured_image_fid'], livetv: ['field_data_field_article_image', 'field_article_image_fid'] }
    const extras: Record<string, [string, string, string][]> = {
      press: [['source', 'field_data_field_press_source', 'field_press_source_url'], ['sourceTitle', 'field_data_field_press_source', 'field_press_source_title'], ['date', 'field_data_field_press_date', 'field_press_date_value'], ['videoId', 'field_data_field_press_video', 'field_press_video_video_id'], ['release', 'field_data_field_is_press_release', 'field_is_press_release_value']],
      cartoon: [['weekOf', 'field_data_field_week_of', 'field_week_of_value'], ['byline', 'field_data_field_other_author', 'field_other_author_value']],
      top_products: [['price', 'field_data_field_price_information', 'field_price_information_value'], ['shopUrl', 'field_data_field_shopping_url', 'field_shopping_url_url'], ['category', 'field_data_field_top_product_category', 'field_top_product_category_value'], ['video', 'field_data_field_top_product_video', 'field_top_product_video_value'], ['featured', 'field_data_field_featured_product', 'field_featured_product_value'], ['layout', 'field_data_field_product_layout_template', 'field_product_layout_template_value'], ['groupTid', 'field_data_field_top_product_taxonomy', 'field_top_product_taxonomy_tid']],
      landing_page: [['videoId', 'field_data_field_ld_featured_video', 'field_ld_featured_video_video_id'], ['imageLink', 'field_data_field_url_to_link_image', 'field_url_to_link_image_url']],
      livetv: [['subtitle', 'field_data_field_subtitle', 'field_subtitle_value'], ['eventDate', 'field_data_field_tv_event_date', 'field_tv_event_date_value'], ['embed', 'field_data_field_live_tv_code', 'field_live_tv_code_value'], ['sizzle', 'field_data_field_sizzle_reel', 'field_sizzle_reel_value']],
    }
    let total = 0
    for (const [type, kind] of Object.entries(kinds)) {
      const b = await body(type); const im = img[type] ? await fileOf(img[type][0], img[type][1]) : new Map()
      const ex: [string, Map<number, any>][] = []
      for (const [k, t, col] of extras[type] ?? []) ex.push([k, await one(t, col, type)])
      for (const n of await nodes(type)) {
        const extra: Record<string, any> = {}
        for (const [k, m] of ex) if (m.get(n.nid) != null && m.get(n.nid) !== '') extra[k] = m.get(n.nid)
        await payload.create({ collection: 'pages', context: ctx, depth: 0, data: { title: n.title, path: alias.get(`node/${n.nid}`) ?? `node/${n.nid}`, kind: kind as any, publishedAt: iso(n.created), image: im.get(n.nid), bodyHtml: clean(b.get(n.nid)?.v), extra: Object.keys(extra).length ? extra : undefined, seo: seoFrom(meta.get(n.nid)), legacyNid: n.nid, _status: 'published' } })
        total++
      }
    }
    log(`pages: ${total}`)
  },

  redirects: async () => {
    const alias = await aliasMap(c, ''); const taken = new Set<string>()
    const live = new Set<string>()
    for (const col of ['videos', 'posts', 'articles', 'experts', 'playlists', 'pages', 'categories', 'expert-categories', 'authors'] as const) {
      let page = 1
      for (;;) { const r = await payload.find({ collection: col, limit: 5000, page, depth: 0, select: { path: true } as any, overrideAccess: true }); for (const d of r.docs as any[]) live.add(d.path); if (!r.hasNextPage) break; page++ }
    }
    const data: { from: string; to: string; source: 'drupal' | 'member' }[] = []
    for (const r of await rows<any>(c, `select source, redirect from redirect where redirect like 'node/%' or redirect like 'taxonomy/term/%' or redirect like 'blog/%'`)) {
      const from = String(r.source).replace(/^\/+|\/+$/g, ''); const to = alias.get(r.redirect)
      if (!from || !to || from === to || live.has(from) || taken.has(from.toLowerCase()) || !live.has(to)) continue
      taken.add(from.toLowerCase()); data.push({ from, to, source: 'drupal' })
    }
    // member-made playlists are not migrated: send them to the playlists page
    for (const r of await rows<any>(c, `select coalesce(a.alias, concat('node/',n.nid)) alias from node n left join url_alias a on a.source=concat('node/',n.nid) where n.type='playlist' and n.status=1 and not ${STAFF}`)) {
      const from = String(r.alias).replace(/^\/+|\/+$/g, '')
      if (!live.has(from) && !taken.has(from.toLowerCase())) { taken.add(from.toLowerCase()); data.push({ from, to: 'playlists', source: 'member' }) }
    }
    await pool(data, 10, async (d) => { await payload.create({ collection: 'redirects', data: d, context: ctx, depth: 0 }) })
    log(`redirects: ${data.length}`)
  },

  finish: async () => {
    const db: any = payload.db
    await db.pool.query(`update experts e set video_count = (select count(*) from videos v where v.expert_id = e.id and v._status='published')`)
    await db.pool.query(`update authors a set post_count = (select count(*) from posts p where p.author_id = a.id and p._status='published')`)
    const cat = await idMap('categories', 'legacyTid'); const vid = await idMap('videos', 'legacyNid'); const pl = await idMap('playlists', 'legacyNid')
    const feat = await many('field_data_field_featured_category_videos', 'field_featured_category_videos_nid', 'taxonomy_term'); const plRef = await one('field_data_field_playlist_reference', 'field_playlist_reference_nid', undefined, 'taxonomy_term')
    let k = 0
    for (const [tid, id] of cat) {
      const fv = (feat.get(tid) ?? []).map((n: number) => vid.get(n)).filter(Boolean) as number[]; const p = pl.get(Number(plRef.get(tid)))
      if (fv.length || p) { await payload.update({ collection: 'categories', id, data: { featuredVideos: fv, featuredPlaylist: p }, context: ctx, depth: 0 }); k++ }
    }
    log(`finish: counts updated, ${k} categories with featured content`)
  },
}

async function importArticles(type: 'blog' | 'article', collection: 'posts' | 'articles') {
  const alias = await aliasMap(c, 'node/'); const meta = await metaMap('node'); const cat = await idMap('categories', 'legacyTid'); const exp = await idMap('experts', 'legacyNid'); const auth = await idMap('authors', 'legacyUid')
  const b = await body(type); const img = await fileOf('field_data_field_article_image', 'field_article_image_fid'); const cats = await many('field_data_field_video_category', 'field_video_category_tid')
  const other = await one('field_data_field_other_author', 'field_other_author_value', type); const expert = await one('field_data_field_article_expert_reference', 'field_article_expert_reference_nid', type)
  await c.query('set session group_concat_max_len = 100000')
  const tags = new Map((await rows<any>(c, `select v.entity_id, group_concat(t.name order by v.delta separator ', ') k from field_data_field_article_tags v join taxonomy_term_data t on t.tid=v.field_article_tags_tid where v.entity_type='node' group by v.entity_id`)).map((r) => [r.entity_id, r.k]))
  const sm = new Map((await rows<any>(c, `select id, (status=1 and access=1) inmap from xmlsitemap where type='node'`)).map((r) => [r.id, Number(r.inmap) === 1]))
  const outDir = path.resolve(process.cwd(), 'public/migrated/blog'); fs.mkdirSync(outDir, { recursive: true })
  const list = await nodes(type); const seen = new Set<string>(); let extracted = 0
  await pool(list, 8, async (n) => {
    let p = alias.get(`node/${n.nid}`) ?? `node/${n.nid}`
    if (seen.has(p)) p = `${p}-${n.nid}`
    seen.add(p)
    let html: string = b.get(n.nid)?.v ?? ''
    if (html.includes('data:image')) {
      let i = 0
      html = html.replace(/src=(["'])data:image\/(png|jpe?g|gif|webp);base64,([^"']+)\1/gi, (_m, q, ext, data) => {
        const name = `${n.nid}-${++i}.${ext.toLowerCase().replace('jpeg', 'jpg')}`
        fs.writeFileSync(path.join(outDir, name), Buffer.from(data, 'base64')); extracted++
        return `src=${q}/migrated/blog/${name}${q}`
      })
    }
    const cs = [...new Set((cats.get(n.nid) ?? []).map((t: number) => cat.get(t)).filter(Boolean))] as number[]
    await payload.create({ collection, context: ctx, depth: 0, data: {
      title: n.title, path: p, author: auth.get(n.uid), otherAuthor: clean(other.get(n.nid)), publishedAt: iso(n.created), primaryCategory: cs[cs.length - 1], categories: cs, topicSource: cs.length ? 'imported' : undefined,
      image: img.get(n.nid), summary: clean(b.get(n.nid)?.s), bodyHtml: clean(html), expert: exp.get(Number(expert.get(n.nid))), keywords: clean(tags.get(n.nid))?.slice(0, 500), inSitemap: true, seo: seoFrom(meta.get(n.nid)), legacyNid: n.nid, _status: 'published',
    } as any })
    void sm
  })
  log(`${collection}: ${list.length} (inline images extracted: ${extracted})`)
}

for (const s of steps) {
  log(`-> ${s}`)
  try { await run[s]() } catch (e: any) { console.error('STEP FAILED', s, JSON.stringify(e?.data?.errors ?? e?.message ?? e, null, 1).slice(0, 1500)); process.exit(1) }
}
await c.end()
log('done')
process.exit(0)
