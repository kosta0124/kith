import Link from 'next/link'
import React from 'react'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { resolvePath, db, list, topCategories, descendantIds, videosIn, postsIn, articlesIn, blogMonths, cardVideo, cardPost, PAGE } from '@/lib/data'
import { href, abs, img, hls, poster, strip, fixHtml, fmtDate, isoDuration, SITE } from '@/lib/urls'
import { Html, JsonLd, Breadcrumb, VideoGrid, VideoCard, PostList, ExpertCard, Pagination, byline } from '@/components/ui'
import VideoPlayer from '@/components/VideoPlayer'
import Comments from '@/components/Comments'

const LIVE = 'https://www.kidsinthehouse.com'

export const revalidate = 3600
export const dynamicParams = true
export const generateStaticParams = async () => []

type Props = { params: Promise<{ slug: string[] }> }
const parse = (slug: string[]) => {
  const s = slug.map((x) => decodeURIComponent(x))
  let page = 1
  if (s.length > 2 && s[s.length - 2] === 'page' && /^\d+$/.test(s[s.length - 1])) { page = Number(s.pop()) + 1; s.pop() }
  return { path: s.join('/'), page }
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const fixed: Record<string, { title: string; description: string }> = {
  playlists: { title: 'Top Parenting Video Playlists', description: 'Hand-picked playlists of must-see parenting videos from leading experts.' },
  experts: { title: 'Parenting Experts', description: 'Browse more than 500 parenting experts: doctors, therapists, educators, authors and parents.' },
  'experts/glossary': { title: 'Parenting Experts A-Z', description: 'Every Kids in the House expert, listed alphabetically.' },
  articles: { title: 'Parenting Blog', description: 'Parenting articles and advice from experts and parents, organised by topic and date.' },
  press: { title: 'Press', description: 'Kids in the House in the news.' },
  cartoons: { title: 'Cartoon of the Week', description: 'Parenting cartoons from Kids in the House.' },
  'top-products': { title: 'Top Products for Parents', description: 'Products for families, picked by Kids in the House.' },
  livetv: { title: 'Kids in the House Live TV', description: 'Episodes of the Kids in the House parenting talk show.' },
  forum: { title: 'Parent to Parent forum', description: 'The Parent to Parent forum has been retired.' },
}
const archive = (path: string) => path.match(/^articles\/(\d{4})(?:\/(\d{2}))?$/)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path, page } = parse((await params).slug)
  const suffix = page > 1 ? ` (page ${page})` : ''
  const canonical = abs(path) + (page > 1 ? `?page=${page - 1}` : '')
  const a = archive(path)
  if (a) return { title: `Parenting blog posts from ${a[2] ? MONTHS[Number(a[2]) - 1] + ' ' : ''}${a[1]}${suffix}`, alternates: { canonical } }
  if (path.startsWith('articles/topic/')) { const c = await resolvePath(path.slice('articles/topic/'.length)); return c && c.type === 'category' ? { title: `Articles on ${c.doc.name.toLowerCase()}${suffix}`, alternates: { canonical } } : {} }
  if (fixed[path]) return { title: fixed[path].title + suffix, description: fixed[path].description, alternates: { canonical } }
  const r = await resolvePath(path)
  if (!r || r.type === 'redirect') return {}
  const d = r.doc
  const title = (d.seo?.title || d.title || d.name) + suffix
  const description = d.seo?.description || strip(d.summary || d.transcript || d.bodyHtml || d.descriptionHtml || d.bioHtml, 160) || undefined
  const image = r.type === 'video' ? poster(d) : img(d.image || d.photo || d.cover, d.imageUpload || d.photoUpload || d.coverUpload)
  return {
    title: d.seo?.title ? { absolute: title } : title, description, keywords: d.seo?.keywords || undefined, alternates: { canonical },
    openGraph: { title, description, url: canonical, type: r.type === 'video' ? 'video.other' : r.type === 'post' || r.type === 'article' ? 'article' : 'website', images: image ? [image] : undefined },
  }
}

export default async function Page({ params }: Props): Promise<React.ReactElement> {
  const { path, page } = parse((await params).slug)
  const a = archive(path)
  if (a) return <BlogArchive year={a[1]} month={a[2]} page={page} path={path} />
  if (path === 'articles') return <BlogIndex page={page} />
  if (path.startsWith('articles/topic/')) return <BlogTopic catPath={path.slice('articles/topic/'.length)} page={page} path={path} />
  if (path === 'experts') return <ExpertsIndex />
  if (path === 'experts/glossary') return <ExpertsAZ />
  if (path === 'playlists') return <PlaylistsIndex />
  const m = path.match(/^(node|taxonomy\/term)\/(\d+)$/)
  if (m) return legacyId(m[1], Number(m[2]))
  const r = await resolvePath(path)
  if (r?.type === 'redirect') permanentRedirect(/^https?:/.test(r.to) ? r.to : href(r.to))
  if (!r) {
    if (path === 'forum') return <><h1>Parent to Parent</h1><p className="notice">The Parent to Parent forum has been retired. Thousands of expert videos and articles answer the same questions: use the search above or <Link href="/all-parents">browse by topic</Link>.</p></>
    const kinds: Record<string, string> = { press: 'press', cartoons: 'cartoon', 'top-products': 'top-product', livetv: 'livetv' }
    if (kinds[path]) return <PagesIndex kind={kinds[path]} path={path} page={page} />
    return notFound()
  }
  switch (r.type) {
    case 'video': return <VideoPage v={r.doc} />
    case 'category': return <CategoryPage c={r.doc} page={page} />
    case 'post': case 'article': return <PostPage p={r.doc} type={r.type} />
    case 'expert': return <ExpertPage e={r.doc} page={page} />
    case 'expertCategory': return <ExpertCategoryPage c={r.doc} />
    case 'author': return <AuthorPage a={r.doc} page={page} />
    case 'playlist': return <PlaylistPage p={r.doc} />
    default: return <GenericPage p={r.doc} />
  }
}

async function legacyId(kind: string, id: number): Promise<never> {
  const p = await db()
  const cols: [any, string][] = kind === 'node' ? [['videos', 'legacyNid'], ['posts', 'legacyNid'], ['articles', 'legacyNid'], ['experts', 'legacyNid'], ['pages', 'legacyNid'], ['playlists', 'legacyNid']] : [['categories', 'legacyTid'], ['expert-categories', 'legacyTid']]
  for (const [collection, field] of cols) {
    const r = await p.find({ collection, where: { [field]: { equals: id } }, limit: 1, depth: 0, select: { path: true } as any })
    if (r.docs[0]) return permanentRedirect(href((r.docs[0] as any).path))
  }
  const red = await p.find({ collection: 'redirects', where: { from: { equals: `${kind}/${id}` } }, limit: 1, depth: 0 })
  if (red.docs[0]) return permanentRedirect(href((red.docs[0] as any).to))
  return notFound()
}

const crumbsFor = async (catId?: number | null) => {
  if (!catId) return []
  const tree = await topCategories()
  for (const g of tree) {
    if (g.id === catId) return [g]
    for (const t of g.topics) { if (t.id === catId) return [g, t]; const s = t.subtopics.find((x: any) => x.id === catId); if (s) return [g, t, s] }
  }
  return []
}
const idOf = (x: any) => (x && typeof x === 'object' ? x.id : x)

async function VideoPage({ v }: { v: any }) {
  const catId = idOf(v.primaryCategory) ?? idOf(v.categories?.[0])
  const crumbs = await crumbsFor(catId)
  const ids = catId ? await descendantIds(catId) : []
  const [related, posts, more] = await Promise.all([
    catId ? list('videos', { and: [{ categories: { in: [catId] } }, { id: { not_equals: v.id } }] }, { limit: 8, sort: '-views', select: cardVideo }) : { docs: [] },
    ids.length ? postsIn(ids, 4) : { docs: [] },
    v.expert ? list('videos', { and: [{ expert: { equals: idOf(v.expert) } }, { id: { not_equals: v.id } }] }, { limit: 6, sort: '-views', select: cardVideo }) : { docs: [] },
  ])
  const e = v.expert && typeof v.expert === 'object' ? v.expert : null
  return (
    <>
      <Breadcrumb items={[...crumbs.map((c: any) => ({ name: c.name, path: c.path })), { name: v.title, path: v.path }]} />
      <div className="video-layout">
        <article>
          <h1>{v.title}</h1>
          {hls(v.videoId) ? <VideoPlayer src={hls(v.videoId)!} poster={poster(v)} title={v.title} /> : <p className="notice">This video is not available.</p>}
          {e && (
            <div className="expert-box">
              {img(e.photo, e.photoUpload) && <img src={img(e.photo, e.photoUpload)} alt="" width={90} height={90} />}
              <div><strong><Link href={href(e.path)}>{e.name}</Link></strong>{e.jobTitle ? <div className="card-meta">{strip(e.jobTitle, 120)}</div> : null}<div><Link href={href(e.path)}>More videos from {e.shortName || e.name} ›</Link></div></div>
            </div>
          )}
          {v.seo?.description && <p><em>{v.seo.description}</em></p>}
          {v.transcript && (<section><h2>Transcript</h2><div className="prose transcript">{v.transcript}</div></section>)}
          {posts.docs.length > 0 && (<section><h2>Related articles</h2><PostList posts={posts.docs} /></section>)}
          {more.docs.length > 0 && (<section><h2>More from {e?.shortName || e?.name || 'this expert'}</h2><VideoGrid videos={more.docs} /></section>)}
          <Comments identifier={v.legacyNid ? `node/${v.legacyNid}` : `video/${v.id}`} url={`${LIVE}/${v.path}`} title={v.title} />
        </article>
        <aside className="side-list"><h2>Related videos</h2>{related.docs.map((x: any) => <VideoCard key={x.id} v={x} />)}</aside>
      </div>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'VideoObject', name: v.title, description: v.seo?.description || strip(v.transcript, 300) || v.title, thumbnailUrl: poster(v), uploadDate: v.publishedAt, duration: isoDuration(v.duration), contentUrl: hls(v.videoId), embedUrl: abs(v.path), transcript: v.transcript || undefined, publisher: { '@type': 'Organization', name: 'Kids in the House', url: SITE } }} />
    </>
  )
}

async function CategoryPage({ c, page }: { c: any; page: number }) {
  const tree = await topCategories()
  const crumbs = await crumbsFor(c.id)
  const ids = await descendantIds(c.id)
  const group = tree.find((g: any) => g.id === c.id)
  const topic = tree.flatMap((g: any) => g.topics).find((t: any) => t.id === c.id)
  const [videos, posts, articles] = await Promise.all([group ? Promise.resolve(null) : videosIn(ids, page), postsIn(ids, 6), articlesIn(ids, 6)])
  const featured = (c.featuredVideos || []).filter((x: any) => x && typeof x === 'object')
  return (
    <>
      <Breadcrumb items={crumbs.map((x: any) => ({ name: x.name, path: x.path }))} />
      <h1>{c.name}</h1>
      <div className={img(c.image, c.imageUpload) ? 'lead' : undefined}>
        <Html html={fixHtml(c.descriptionHtml)} />
        {img(c.image, c.imageUpload) && <span className="polaroid"><img src={img(c.image, c.imageUpload)} alt="" width={270} height={180} /></span>}
      </div>
      {group && (
        <>
          <div className="cta-row"><Link className="cta" href="/top-products">Best New Products</Link><Link className="cta" href="/experts">Ask an Expert</Link><Link className="cta" href="/livetv">{group.name[0] + group.name.slice(1).toLowerCase()} TV Shows</Link></div>
          <h2>Categories</h2>
          <div className="directory">{group.topics.map((t: any) => (<section key={t.id}><h3><Link href={href(t.path)}>{t.name}</Link></h3><ul>{t.subtopics.map((s: any) => <li key={s.id}><Link href={href(s.path)}>{s.name}</Link></li>)}</ul></section>))}</div>
          {featured.length > 0 && (<><h2>Featured videos</h2><VideoGrid videos={featured.slice(0, 8)} /></>)}
        </>
      )}
      {topic && topic.subtopics.length > 0 && page === 1 && (<div className="directory"><section><ul>{topic.subtopics.map((s: any) => <li key={s.id}><Link href={href(s.path)}>{s.name}</Link></li>)}</ul></section></div>)}
      {videos && (<><h2>Videos</h2><VideoGrid videos={videos.docs} /><Pagination base={c.path} page={page} totalPages={videos.totalPages} /></>)}
      {page === 1 && posts.docs.length + articles.docs.length > 0 && (<><h2>Articles on {c.name.toLowerCase()}</h2><PostList posts={[...articles.docs, ...posts.docs]} />{posts.totalDocs > posts.docs.length && <p><Link href={`/articles/topic/${c.path}`}>All {posts.totalDocs} articles on {c.name.toLowerCase()} ›</Link></p>}</>)}
    </>
  )
}

async function PostPage({ p, type }: { p: any; type: 'post' | 'article' }) {
  const catId = idOf(p.primaryCategory) ?? idOf(p.categories?.[0])
  const crumbs = await crumbsFor(catId)
  const ids = catId ? await descendantIds(catId) : []
  const author = p.author && typeof p.author === 'object' ? p.author : null
  const [related, videos, latest] = await Promise.all([
    ids.length ? list('posts', { and: [{ or: [{ primaryCategory: { in: ids } }, { categories: { in: ids } }] }, { id: { not_equals: type === 'post' ? p.id : 0 } }] }, { limit: 5, select: cardPost }) : { docs: [] },
    (p.relatedVideos || []).filter((x: any) => typeof x === 'object').length ? { docs: p.relatedVideos } : ids.length ? videosIn(ids, 1, 4) : { docs: [] },
    list('posts', { id: { not_equals: type === 'post' ? p.id : 0 } }, { limit: 5, select: cardPost }),
  ])
  const hero = img(p.image, p.imageUpload)
  return (
    <>
      <Breadcrumb items={[{ name: 'Blog', path: 'articles' }, ...crumbs.map((c: any) => ({ name: c.name, path: c.path })), { name: p.title, path: p.path }]} />
      <div className="blog-layout">
        <article>
          <h1 style={{ textTransform: 'none' }}>{p.title}</h1>
          <p className="card-meta">{byline(p) && <>By {author && !p.otherAuthor ? <Link href={href(author.path)}>{author.name}</Link> : byline(p)} · </>}<time dateTime={p.publishedAt}>{fmtDate(p.publishedAt)}</time></p>
          {hero && <img className="post-hero" src={hero} alt="" />}
          <Html html={fixHtml(p.bodyHtml)} />
          {videos.docs.length > 0 && (<section><h2>Related videos</h2><VideoGrid videos={videos.docs} /></section>)}
          {related.docs.length > 0 && (<section><h2>More on this topic</h2><PostList posts={related.docs} /></section>)}
          <Comments identifier={p.legacyNid ? `node/${p.legacyNid}` : `${type}/${p.id}`} url={`${LIVE}/${p.path}`} title={p.title} />
        </article>
        <aside>
          <h2 style={{ marginTop: 0 }}>Latest articles</h2><ul>{latest.docs.map((x: any) => <li key={x.id}><Link href={href(x.path)}>{x.title}</Link></li>)}</ul>
          <h2>Browse</h2><ul><li><Link href="/articles">All blog posts</Link></li>{crumbs.map((c: any) => <li key={c.id}><Link href={href(c.path)}>{c.name}</Link></li>)}{p.publishedAt && <li><Link href={`/articles/${p.publishedAt.slice(0, 4)}/${p.publishedAt.slice(5, 7)}`}>{MONTHS[Number(p.publishedAt.slice(5, 7)) - 1]} {p.publishedAt.slice(0, 4)}</Link></li>}</ul>
        </aside>
      </div>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, datePublished: p.publishedAt, dateModified: p.updatedAt, image: hero, author: byline(p) ? { '@type': 'Person', name: byline(p), url: author && !p.otherAuthor ? abs(author.path) : undefined } : undefined, publisher: { '@type': 'Organization', name: 'Kids in the House', url: SITE }, mainEntityOfPage: abs(p.path) }} />
    </>
  )
}

async function BlogSidebar() {
  const [months, tree] = await Promise.all([blogMonths(), topCategories()])
  const years = [...new Set(months.map((m) => m.ym.slice(0, 4)))]
  return (
    <aside>
      <h2 style={{ marginTop: 0 }}>By topic</h2><ul>{tree.map((g: any) => <li key={g.id}><Link href={`/articles/topic/${g.path}`}>{g.name[0] + g.name.slice(1).toLowerCase()}</Link></li>)}</ul>
      <h2>By date</h2><ul>{years.map((y) => <li key={y}><Link href={`/articles/${y}`}>{y}</Link> ({months.filter((m) => m.ym.startsWith(y)).reduce((n, m) => n + m.n, 0)})</li>)}</ul>
    </aside>
  )
}
async function BlogIndex({ page }: { page: number }) {
  const posts = await list('posts', {}, { page, limit: 20, select: cardPost })
  return (<><Breadcrumb items={[{ name: 'Blog', path: 'articles' }]} /><h1>Parenting Blog</h1><div className="blog-layout"><div><PostList posts={posts.docs} /><Pagination base="articles" page={page} totalPages={posts.totalPages} /></div><BlogSidebar /></div></>)
}
async function BlogTopic({ catPath, page, path }: { catPath: string; page: number; path: string }) {
  const r = await resolvePath(catPath)
  if (!r || r.type !== 'category') return notFound()
  const c = r.doc; const ids = await descendantIds(c.id); const crumbs = await crumbsFor(c.id)
  const posts = await postsIn(ids, 20, page)
  return (<><Breadcrumb items={[{ name: 'Blog', path: 'articles' }, ...crumbs.map((x: any) => ({ name: x.name, path: x.path })), { name: 'Articles', path }]} /><h1>Articles on {c.name}</h1><div className="blog-layout"><div><PostList posts={posts.docs} /><Pagination base={path} page={page} totalPages={posts.totalPages} /></div><BlogSidebar /></div></>)
}
async function BlogArchive({ year, month, page, path }: { year: string; month?: string; page: number; path: string }) {
  const from = new Date(Date.UTC(Number(year), month ? Number(month) - 1 : 0, 1)); const to = new Date(Date.UTC(Number(year) + (month ? 0 : 1), month ? Number(month) : 0, 1))
  if (isNaN(from.getTime()) || (month && (Number(month) < 1 || Number(month) > 12))) notFound()
  const [posts, months] = await Promise.all([list('posts', { and: [{ publishedAt: { greater_than_equal: from.toISOString() } }, { publishedAt: { less_than: to.toISOString() } }] }, { page, limit: 50, select: cardPost }), blogMonths()])
  if (!posts.totalDocs) notFound()
  const label = `${month ? MONTHS[Number(month) - 1] + ' ' : ''}${year}`
  return (
    <>
      <Breadcrumb items={[{ name: 'Blog', path: 'articles' }, ...(month ? [{ name: year, path: `articles/${year}` }] : []), { name: label, path }]} />
      <h1>Blog posts from {label}</h1>
      <div className="az">{months.filter((m) => m.ym.startsWith(year)).reverse().map((m) => <Link key={m.ym} href={`/articles/${m.ym.replace('-', '/')}`}>{MONTHS[Number(m.ym.slice(5)) - 1]} ({m.n})</Link>)}</div>
      <div className="blog-layout"><div><PostList posts={posts.docs} /><Pagination base={path} page={page} totalPages={posts.totalPages} /></div><BlogSidebar /></div>
    </>
  )
}
async function AuthorPage({ a, page }: { a: any; page: number }) {
  const posts = await list('posts', { author: { equals: a.id } }, { page, limit: 20, select: cardPost })
  return (<><Breadcrumb items={[{ name: 'Blog', path: 'articles' }, { name: a.name, path: a.path }]} /><h1 style={{ textTransform: 'none' }}>{a.name}</h1>{img(a.photo, a.photoUpload) && <span className="polaroid"><img src={img(a.photo, a.photoUpload)} alt="" width={150} /></span>}<Html html={fixHtml(a.bioHtml)} /><h2>Posts by {a.name}</h2><PostList posts={posts.docs} /><Pagination base={a.path} page={page} totalPages={posts.totalPages} /></>)
}

async function ExpertPage({ e, page }: { e: any; page: number }) {
  const [videos, posts] = await Promise.all([list('videos', { expert: { equals: e.id } }, { page, sort: '-views', select: cardVideo }), list('posts', { expert: { equals: e.id } }, { limit: 10, select: cardPost })])
  return (
    <>
      <Breadcrumb items={[{ name: 'Experts', path: 'experts' }, { name: e.name, path: e.path }]} />
      <h1 style={{ textTransform: 'none' }}>{e.name}</h1>
      {e.jobTitle && <p><strong>{strip(e.jobTitle, 300)}</strong></p>}
      <div className={img(e.photo, e.photoUpload) ? 'lead' : undefined}><Html html={fixHtml(e.bioHtml)} />{img(e.photo, e.photoUpload) && <span className="polaroid"><img src={img(e.photo, e.photoUpload)} alt={e.name} width={270} /></span>}</div>
      {e.introVideoId && hls(e.introVideoId) && (<section><h2>Meet {e.shortName || e.name}</h2><VideoPlayer src={hls(e.introVideoId)!} poster={`${hls(e.introVideoId)!.replace('index.m3u8', 'thumb_270p_0.jpg')}`} title={`Meet ${e.name}`} /></section>)}
      {e.booksHtml && (<section><h2>Books</h2><Html html={fixHtml(e.booksHtml)} /></section>)}
      {e.resourcesHtml && (<section><h2>Resources</h2><Html html={fixHtml(e.resourcesHtml)} /></section>)}
      {videos.totalDocs > 0 && (<section><h2>Videos with {e.shortName || e.name} ({videos.totalDocs})</h2><VideoGrid videos={videos.docs} /><Pagination base={e.path} page={page} totalPages={videos.totalPages} /></section>)}
      {posts.docs.length > 0 && page === 1 && (<section><h2>Articles</h2><PostList posts={posts.docs} /></section>)}
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'Person', name: e.name, jobTitle: strip(e.jobTitle, 200) || undefined, image: img(e.photo, e.photoUpload), url: abs(e.path), description: strip(e.bioHtml, 300) || undefined }} />
    </>
  )
}
const expertCats = async () => { const p = await db(); return (await p.find({ collection: 'expert-categories', limit: 300, depth: 0, sort: 'name' })).docs as any[] }
async function ExpertsIndex() {
  const [cats, top] = await Promise.all([expertCats(), list('experts', { hidden: { not_equals: true } }, { limit: 48, sort: '-videoCount', depth: 0 })])
  const roots = cats.filter((c) => !c.parent)
  return (
    <>
      <Breadcrumb items={[{ name: 'Experts', path: 'experts' }]} /><h1>Parenting Experts</h1>
      <p>More than 500 doctors, therapists, educators, authors and parents share their advice. <Link href="/experts/glossary">See all experts A–Z ›</Link></p>
      <div className="directory">{roots.map((r) => (<section key={r.id}><h3><Link href={href(r.path)}>{r.name}</Link></h3><ul>{cats.filter((c) => c.parent === r.id).map((c) => <li key={c.id}><Link href={href(c.path)}>{c.name}</Link></li>)}</ul></section>))}</div>
      <h2>Featured experts</h2><div className="experts-grid">{top.docs.map((e: any) => <ExpertCard key={e.id} e={e} />)}</div>
    </>
  )
}
async function ExpertsAZ() {
  const all = (await list('experts', { hidden: { not_equals: true } }, { limit: 1000, sort: 'lastName', depth: 0, select: { name: true, path: true, lastName: true, jobTitle: true } })).docs as any[]
  const key = (e: any) => ((e.lastName || e.name.split(' ').pop() || '#')[0] || '#').toUpperCase()
  const letters = [...new Set(all.map(key))].sort()
  return (<><Breadcrumb items={[{ name: 'Experts', path: 'experts' }, { name: 'A-Z', path: 'experts/glossary' }]} /><h1>Experts A–Z</h1><div className="az">{letters.map((l) => <a key={l} href={`#${l}`}>{l}</a>)}</div>{letters.map((l) => (<section key={l} id={l}><h2>{l}</h2><div className="directory"><section><ul>{all.filter((e) => key(e) === l).map((e) => <li key={e.id}><Link href={href(e.path)}>{e.name}</Link></li>)}</ul></section></div></section>))}</>)
}
async function ExpertCategoryPage({ c }: { c: any }) {
  const cats = await expertCats(); const ids = [c.id, ...cats.filter((x) => x.parent === c.id).map((x) => x.id)]
  const experts = await list('experts', { and: [{ categories: { in: ids } }, { hidden: { not_equals: true } }] }, { limit: 500, sort: 'lastName', depth: 0 })
  const parent = cats.find((x) => x.id === idOf(c.parent))
  return (<><Breadcrumb items={[{ name: 'Experts', path: 'experts' }, ...(parent ? [{ name: parent.name, path: parent.path }] : []), { name: c.name, path: c.path }]} /><h1>{c.name}</h1><Html html={fixHtml(c.descriptionHtml)} /><div className="az">{cats.filter((x) => x.parent === c.id).map((x) => <Link key={x.id} href={href(x.path)}>{x.name}</Link>)}</div><div className="experts-grid">{experts.docs.map((e: any) => <ExpertCard key={e.id} e={e} />)}</div></>)
}

async function PlaylistsIndex() {
  const pls = await list('playlists', {}, { limit: 100, sort: '-featured', depth: 1, select: { title: true, path: true, cover: true, videos: true } })
  return (<><Breadcrumb items={[{ name: 'Top Videos', path: 'playlists' }]} /><h1>Top Videos</h1><div className="grid videos">{pls.docs.map((p: any) => { const f = (p.videos || []).find((v: any) => typeof v === 'object'); return (<Link key={p.id} className="card" href={href(p.path)}><span className="thumb">{(img(p.cover) || (f && poster(f))) && <img src={img(p.cover) || poster(f)} alt="" loading="lazy" />}<span className="dur">{(p.videos || []).length} videos</span></span><span className="card-title">{p.title}</span></Link>) })}</div></>)
}
async function PlaylistPage({ p }: { p: any }) {
  const vids = (p.videos || []).filter((v: any) => v && typeof v === 'object')
  return (<><Breadcrumb items={[{ name: 'Top Videos', path: 'playlists' }, { name: p.title, path: p.path }]} /><h1>{p.title}</h1><Html html={fixHtml(p.descriptionHtml)} />{vids[0] && hls(vids[0].videoId) && <VideoPlayer src={hls(vids[0].videoId)!} poster={poster(vids[0])} title={vids[0].title} />}<h2>{vids.length} videos in this playlist</h2><VideoGrid videos={vids} /></>)
}

async function PagesIndex({ kind, path, page }: { kind: string; path: string; page: number }) {
  const r = await list('pages', { kind: { equals: kind } }, { page, limit: 30, depth: 0 })
  return (<><Breadcrumb items={[{ name: fixed[path].title, path }]} /><h1>{fixed[path].title}</h1><div className="post-list">{r.docs.map((d: any) => (<article className="post-card" key={d.id}>{img(d.image, d.imageUpload) && <Link className="post-thumb" href={href(d.path)}><img src={img(d.image, d.imageUpload)} alt="" loading="lazy" /></Link>}<div><h3><Link href={href(d.path)}>{d.title}</Link></h3><p>{strip(d.bodyHtml, 200)}</p></div></article>))}</div><Pagination base={path} page={page} totalPages={r.totalPages} /></>)
}
function GenericPage({ p }: { p: any }) {
  const x = p.extra || {}
  return (
    <>
      <Breadcrumb items={[{ name: p.title, path: p.path }]} /><h1>{p.title}</h1>
      {x.subtitle && <p><strong>{x.subtitle}</strong></p>}
      {img(p.image, p.imageUpload) && <p><img src={img(p.image, p.imageUpload)} alt="" /></p>}
      {x.videoId && hls(String(x.videoId)) && <VideoPlayer src={hls(String(x.videoId))!} title={p.title} />}
      {x.embed && <Html className="prose embed" html={fixHtml(String(x.embed))} />}
      {x.sizzle && !x.embed && <Html className="prose embed" html={fixHtml(String(x.sizzle))} />}
      {x.video && <Html className="prose embed" html={fixHtml(String(x.video))} />}
      <Html html={fixHtml(p.bodyHtml)} />
      {x.price && <p><strong>{strip(String(x.price), 200)}</strong></p>}
      {x.shopUrl && <p><a className="cta" style={{ maxWidth: 260 }} href={x.shopUrl} target="_blank" rel="noopener">Shop now</a></p>}
      {x.source && <p>Source: <a href={x.source} target="_blank" rel="noopener">{x.sourceTitle || x.source}</a></p>}
    </>
  )
}
