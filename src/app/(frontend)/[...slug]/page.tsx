import Link from '@/components/Link'
import React from 'react'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { resolvePath, db, list, topCategories, descendantIds, videosIn, postsIn, articlesIn, blogMonths, voices, archivePick, featuredVideosFor, sidePlaylist, playlistBoard, expertTopics, expertWall, cardVideo, cardPost, PAGE } from '@/lib/data'
import { href, abs, img, hls, poster, strip, fixHtml, fmtDate, isoDuration, SITE, THEME } from '@/lib/urls'
import { Html, JsonLd, Breadcrumb, VideoGrid, VideoCard, PostList, ExpertCard, Pagination, Voices, byline } from '@/components/ui'
import Video from '@/components/Video'
import PlaylistPlayer from '@/components/PlaylistPlayer'
import { videoFiles } from '@/lib/video'
import Comments from '@/components/Comments'
import { legacyBody, autopHtml } from '@/lib/autop'
import pressQuotes from '@/content/press-quotes.json'
import aboutQuotes from '@/content/about-quotes.json'
import { RichText } from '@payloadcms/richtext-lexical/react'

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
/** Product groups on the Top Products page (the old site's top_product_category terms). */
const PRODUCT_GROUPS = [
  { slug: 'award-winning-toys', name: 'Award Winning Toys', image: 'award-winning-toys2.jpg', tid: 144661 },
  { slug: 'baby-products', name: 'Baby Products', image: 'baby-products.jpg', tid: 144629 },
  { slug: 'board-games', name: 'Board Games', image: 'toppickboardgames.jpg', tid: 144667 },
  { slug: 'kids-and-family', name: 'Kids & Family Products', image: 'kids-family-products.jpg', tid: 144628 },
  { slug: 'sports-products', name: 'Sports Products', image: 'kids-sports-800.jpg', tid: 144649 },
]
const fixed: Record<string, { title: string; description: string }> = {
  ...Object.fromEntries(PRODUCT_GROUPS.map((g) => [`top-products/${g.slug}`, { title: `${g.name}: Top Picks for Parents`, description: `${g.name} chosen by Kids in the House: what they are, what they cost and where to buy them.` }])),
  playlists: { title: 'Top Parenting Video Playlists', description: 'Hand-picked playlists of must-see parenting videos from leading experts.' },
  experts: { title: 'Parenting Experts', description: 'Learn from our 500 experts and parents: doctors, therapists, educators, authors and parents.' },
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
  if (path.endsWith('/articles')) { const c = await resolvePath(path.slice(0, -'/articles'.length)); if (c && c.type === 'category') return { title: `${c.doc.name} articles${suffix}`, description: `Parenting articles about ${c.doc.name.toLowerCase()} from Kids in the House experts and parents.`, alternates: { canonical } } }
  if (fixed[path]) return { title: fixed[path].title + suffix, description: fixed[path].description, alternates: { canonical } }
  const r = await resolvePath(path)
  if (!r || r.type === 'redirect') return {}
  const d = r.doc
  // same title patterns as the old site: experts carry their job title, bloggers read "Name's blog"
  const own = r.type === 'expert' && !d.seo?.title ? [d.name, strip(d.jobTitle, 120)].filter(Boolean).join(' ') : r.type === 'author' ? `${d.name}'s blog` : d.seo?.title || d.title || d.name
  const title = own + suffix
  const description = d.seo?.description || (path === 'about-us' ? 'Kids in the House is the largest parenting video library in the world, with over 9,000 videos from 500 leading parenting experts to educate, inspire and entertain parents and caregivers.' : strip(fixHtml(d.summary || d.excerpt || d.transcript || d.bodyHtml || d.descriptionHtml || d.bioHtml), 160)) || undefined
  const image = r.type === 'video' ? poster(d) : img(d.image || d.photo || d.cover, d.imageUpload || d.photoUpload || d.coverUpload)
  return {
    title: d.seo?.title ? { absolute: title } : title, description, keywords: d.seo?.keywords || undefined, alternates: { canonical },
    robots: path === 'privacy-policy' ? { index: false, follow: true } : undefined,
    openGraph: { title, description, url: canonical, type: r.type === 'video' ? 'video.other' : r.type === 'post' || r.type === 'article' ? 'article' : 'website', images: image ? [image] : undefined },
  }
}

export default async function Page({ params }: Props): Promise<React.ReactElement> {
  const { path, page } = parse((await params).slug)
  const a = archive(path)
  if (a) return <BlogArchive year={a[1]} month={a[2]} page={page} path={path} />
  if (path === 'articles') return <BlogIndex page={page} />
  if (path.startsWith('articles/topic/')) permanentRedirect(href(`${path.slice('articles/topic/'.length)}/articles`))
  if (path.endsWith('/articles')) { const c = await resolvePath(path.slice(0, -'/articles'.length)); if (c && c.type === 'category') return <BlogTopic c={c.doc} page={page} path={path} /> }
  if (path.startsWith('search/site/') || path.startsWith('search/node/')) permanentRedirect(`/search?q=${encodeURIComponent(decodeURIComponent(path.split('/').slice(2).join(' ')))}`)
  if (path === 'experts') return <ExpertsIndex page={page} />
  if (path === 'experts/glossary') return <ExpertsAZ />
  if (path === 'playlists') return <PlaylistsIndex />
  const m = path.match(/^(node|taxonomy\/term)\/(\d+)$/)
  if (m) return legacyId(m[1], Number(m[2]))
  if (path === 'top-products') return <ProductsIndex />
  if (path === 'top-products/boardgames') permanentRedirect('/top-products/board-games')
  const pg = PRODUCT_GROUPS.find((g) => path === `top-products/${g.slug}`)
  if (pg) return <ProductGroup g={pg} />
  const kinds: Record<string, string> = { press: 'press', cartoons: 'cartoon', 'top-products': 'top-product', livetv: 'livetv' }
  if (path === 'cartoons') return <CartoonsIndex page={page} />
  if (path === 'livetv') return <LiveTvIndex />
  if (path === 'press') return <PressIndex />
  if (path === 'livetv/previous-episodes') permanentRedirect('/livetv')
  if (kinds[path]) return <PagesIndex kind={kinds[path]} path={path} page={page} />
  const r = await resolvePath(path)
  if (r?.type === 'redirect') permanentRedirect(/^https?:/.test(r.to) ? r.to : href(r.to))
  if (!r) {
    if (path === 'forum') return <><h1>Parent to Parent</h1><p className="notice">The Parent to Parent forum has been retired. Thousands of expert videos and articles answer the same questions: use the search above or <Link href="/all-parents">browse by topic</Link>.</p></>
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
    default: return r.doc.kind === 'livetv' ? <LiveTvPage p={r.doc} /> : r.doc.path === 'about-us' ? <AboutPage p={r.doc} /> : <GenericPage p={r.doc} />
  }
}

async function legacyId(kind: string, id: number): Promise<never> {
  const p = await db()
  const cols: [any, string][] = kind === 'node' ? [['videos', 'legacyNid'], ['posts', 'legacyNid'], ['articles', 'legacyNid'], ['experts', 'legacyNid'], ['pages', 'legacyNid'], ['playlists', 'legacyNid']] : [['categories', 'legacyTid'], ['expert-categories', 'legacyTid']]
  for (const [collection, field] of cols) {
    const r = await p.find({ collection, where: { [field]: { equals: id } }, limit: 1, depth: 0, overrideAccess: false, select: { path: true } as any })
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
  const [related, posts, more, files, pl] = await Promise.all([
    catId ? list('videos', { and: [{ categories: { in: [catId] } }, { id: { not_equals: v.id } }] }, { limit: 6, sort: '-views', select: cardVideo }) : { docs: [] },
    ids.length ? postsIn(ids, 4) : { docs: [] },
    v.expert ? list('videos', { and: [{ expert: { equals: idOf(v.expert) } }, { id: { not_equals: v.id } }] }, { limit: 6, sort: '-views', select: cardVideo }) : { docs: [] },
    videoFiles(v.videoId),
    sidePlaylist(String(crumbs[0]?.path || '').split('/')[0]),
  ])
  const e = v.expert && typeof v.expert === 'object' ? v.expert : null
  const plVideos = ((pl as any)?.videos || []).filter((x: any) => x && typeof x === 'object').slice(0, 6)
  return (
    <>
      <Breadcrumb items={crumbs.map((c: any) => ({ name: c.name, path: c.path }))} />
      <h1>{v.title}</h1>
      <div className="video-layout">
        <article>
          {v.videoId ? <Video videoId={v.videoId} poster={poster(v)} title={v.title} /> : <p className="notice">This video is not available.</p>}
          <p className="video-actions"><a className="button-gray" href="#comments">Comment</a>{v.likes > 0 && <span className="likes" title="Likes on the old site">{v.likes}</span>}</p>
          {v.seo?.description && <p className="video-desc">{v.seo.description}</p>}
          {v.transcript && (<div className="transcript-box"><strong>Transcription:</strong><div className="transcript">{v.transcript}</div></div>)}
          {related.docs.length > 0 && (<section className="related-box"><h2>Related Videos</h2><div className="subcat-videos">{related.docs.map((x: any) => <VideoCard key={x.id} v={x} />)}</div></section>)}
          {posts.docs.length > 0 && (<section><h2>Related articles</h2><PostList posts={posts.docs} /></section>)}
          {more.docs.length > 0 && (<section><h2>More from {e?.shortName || e?.name || 'this expert'}</h2><div className="subcat-videos">{more.docs.map((x: any) => <VideoCard key={x.id} v={x} />)}</div></section>)}
          <div id="comments"><Comments identifier={v.legacyNid ? `node/${v.legacyNid}` : `video/${v.id}`} url={`${LIVE}/${v.path}`} title={v.title} /></div>
        </article>
        <aside className="cat-side">
          {e && (
            <div className="expert-side">
              {img(e.photo, e.photoUpload) && <Link href={href(e.path)}><img src={img(e.photo, e.photoUpload)} alt={e.name} width={90} height={90} /></Link>}
              <h3><Link href={href(e.path)}>{e.name}</Link></h3>
              {e.jobTitle ? <p className="job">{strip(e.jobTitle, 140)}</p> : null}
              {e.bioHtml ? <p>{strip(e.bioHtml, 330)}</p> : null}
              <p><Link href={href(e.path)}>More Parenting Videos From {e.name} ›</Link></p>
            </div>
          )}
          <DownloadBox />
          {pl && (
            <section className="side-playlist">
              <strong>Listen or Watch</strong>
              {img((pl as any).cover, (pl as any).coverUpload) && <Link href={href((pl as any).path)} className="thumb" tabIndex={-1} aria-hidden><img src={img((pl as any).cover, (pl as any).coverUpload)} alt="" width={300} height={169} loading="lazy" /><span className="play" aria-hidden /></Link>}
              <Link className="pl-title" href={href((pl as any).path)}>{(pl as any).title}</Link>
              <ul>{plVideos.map((x: any) => <li key={x.id}><Link href={href(x.path)}>{x.title}</Link></li>)}</ul>
            </section>
          )}
        </aside>
      </div>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'VideoObject', name: v.title, description: v.seo?.description || strip(v.transcript, 300) || v.title, thumbnailUrl: poster(v), uploadDate: v.publishedAt, duration: isoDuration(v.duration), contentUrl: files?.mp4[0]?.src || hls(v.videoId), embedUrl: abs(v.path), transcript: v.transcript || undefined, publisher: { '@type': 'Organization', name: 'Kids in the House', url: SITE } }} />
    </>
  )
}

/** Mailchimp sign-up plate used beside category pages (same list as the old site). */
const DownloadBox = () => (
  <form className="newsletter side" action="https://kidsinthehouse.us3.list-manage.com/subscribe/post?u=3bae18dd383e9eeee1cd5c630&amp;id=0d844cdf9e" method="post" target="_blank">
    <label htmlFor="mce-EMAIL"><strong>FREE Ten Tips for<br />Raising a Happy Child</strong>Enter your email to download &amp;<br />subscribe to our newsletter</label>
    <div className="nl-row"><input type="email" name="EMAIL" id="mce-EMAIL" placeholder="email address" required /><button type="submit" aria-label="Get download" /></div>
    <div style={{ position: 'absolute', left: -5000 }} aria-hidden><input type="text" name="b_3bae18dd383e9eeee1cd5c630_0d844cdf9e" tabIndex={-1} defaultValue="" /></div>
  </form>
)

async function CategorySidebar({ c, ids }: { c: any; ids?: number[] }) {
  const own = ids?.length ? await postsIn(ids, 4) : { docs: [] as any[] }
  const [latest, picked] = await Promise.all([own.docs.length >= 2 ? own : list('posts', {}, { limit: 4, select: cardPost }), c.featuredPlaylist && typeof c.featuredPlaylist === 'object' ? c.featuredPlaylist : sidePlaylist(String(c.path || '').split('/')[0])])
  const pl: any = picked
  const plVideos = (pl?.videos || []).filter((v: any) => v && typeof v === 'object').slice(0, 6)
  return (
    <aside className="cat-side">
      <section className="recent-posts">
        <h3>Recent Blog Posts</h3>
        {latest.docs.slice(0, 4).map((x: any) => (
          <div key={x.id}>{img(x.image, x.imageUpload) && <Link href={href(x.path)} tabIndex={-1} aria-hidden><img src={img(x.image, x.imageUpload)} alt="" width={80} height={53} loading="lazy" /></Link>}<Link href={href(x.path)}>{x.title}</Link></div>
        ))}
        <p><Link href={ids?.length && own.docs.length >= 2 ? `${href(c.path)}/articles` : '/articles'}>More articles ›</Link></p>
      </section>
      <DownloadBox />
      {pl && (
        <section className="side-playlist">
          <strong>Listen or Watch</strong>
          {img(pl.cover, pl.coverUpload) && <Link href={href(pl.path)} className="thumb" tabIndex={-1} aria-hidden><img src={img(pl.cover, pl.coverUpload)} alt="" width={300} height={169} loading="lazy" /><span className="play" aria-hidden /></Link>}
          <Link className="pl-title" href={href(pl.path)}>{pl.title}</Link>
          <ul>{plVideos.map((v: any) => <li key={v.id}><Link href={href(v.path)}>{v.title}</Link></li>)}</ul>
          <p><Link href="/playlists">More playlists ›</Link></p>
        </section>
      )}
    </aside>
  )
}

async function CategoryPage({ c, page }: { c: any; page: number }) {
  const tree = await topCategories()
  const crumbs = await crumbsFor(c.id)
  const ids = await descendantIds(c.id)
  const group = tree.find((g: any) => g.id === c.id)
  const topic = tree.flatMap((g: any) => g.topics).find((t: any) => t.id === c.id)
  const sections = topic && topic.subtopics.length > 0
  const [posts, articles] = await Promise.all([postsIn(ids, 3), articlesIn(ids, 3)])
  const articleCount = posts.totalDocs + articles.totalDocs
  const related = articleCount > 0 && (<section><h2><Link href={`/${c.path}/articles`}>Related Articles</Link> <Link className="see-all" href={`/${c.path}/articles`}>See All ({articleCount})</Link></h2><PostList posts={[...articles.docs, ...posts.docs].slice(0, 3)} /></section>)
  const head = (
    <>
      <Breadcrumb items={crumbs.map((x: any) => ({ name: x.name, path: x.path }))} />
      <h1 style={group ? undefined : { textTransform: 'none' }}>{c.name}</h1>
    </>
  )
  // age group: intro, photo, shortcut buttons and the directory of topics
  if (group) {
    return (
      <>
        {head}
        <div className={img(c.image, c.imageUpload) ? 'lead' : undefined}>
          <Html html={fixHtml(c.descriptionHtml)} />
          {img(c.image, c.imageUpload) && <span className="polaroid"><img src={img(c.image, c.imageUpload)} alt="" width={270} height={180} /></span>}
        </div>
        <div className="cta-row"><Link className="cta" href="/top-products">Best New Products</Link><Link className="cta" href="/experts">Ask an Expert</Link><Link className="cta" href="/livetv">{group.name[0] + group.name.slice(1).toLowerCase()} TV Shows</Link></div>
        <h2>Categories</h2>
        <div className="directory">{group.topics.map((t: any) => (<section key={t.id}><h3><Link href={href(t.path)}>{t.name}</Link></h3><ul>{t.subtopics.map((s: any) => <li key={s.id}><Link href={href(s.path)}>{s.name}</Link></li>)}</ul></section>))}</div>
      </>
    )
  }
  // topic with subtopics: one section per subtopic with its three most-watched videos and a See All link
  if (sections) {
    const [rows, featured] = await Promise.all([Promise.all(topic.subtopics.map((s: any) => videosIn([s.id], 1, 3))), featuredVideosFor(topic.subtopics.map((s: any) => s.id))])
    return (
      <>
        {head}
        <div className="blog-layout cat-layout">
          <div>
            <Html html={fixHtml(c.descriptionHtml)} className="prose cat-description" />
            {topic.subtopics.map((s: any, i: number) => rows[i].totalDocs > 0 && (
              <section className="subcat" key={s.id}>
                <h2><Link href={href(s.path)}>{s.name}</Link></h2>
                <Link className="count-button" href={href(s.path)}>See All ({rows[i].totalDocs})</Link>
                <div className="subcat-videos">{[...(featured[s.id] || []), ...rows[i].docs.filter((v: any) => !(featured[s.id] || []).some((f: any) => f.id === v.id))].slice(0, 3).map((v: any) => <VideoCard key={v.id} v={v} />)}</div>
              </section>
            ))}
            {related}
          </div>
          <CategorySidebar c={c} ids={ids} />
        </div>
      </>
    )
  }
  // subtopic: featured player with the description beside it, then every video in the subtopic as a list
  const videos = await list('videos', { categories: { in: ids } }, { page, limit: 50, sort: '-views', select: { ...cardVideo, seo: true } })
  const first: any = page === 1 ? ((c.featuredVideos || []).find((x: any) => x && typeof x === 'object' && x.videoId) || videos.docs[0]) : null
  return (
    <>
      <Breadcrumb items={crumbs.slice(0, -1).map((x: any) => ({ name: x.name, path: x.path }))} />
      <div className="cat3-top">
        {first && first.videoId && <div className="cat3-video"><Video videoId={first.videoId} poster={poster(first)} title={first.title} /></div>}
        <h1>{c.name}{page > 1 ? `: page ${page}` : ''}</h1>
        {page === 1 && <Html html={fixHtml(c.descriptionHtml)} />}
      </div>
      <div className="blog-layout cat-layout">
        <div>
          <div className="video-rows">
            {videos.docs.map((v: any) => (
              <article key={v.id}>
                <Link href={href(v.path)} className="thumb" tabIndex={-1} aria-hidden>{poster(v) && <img src={poster(v)} alt="" loading="lazy" width={160} height={90} />}<span className="play" aria-hidden /></Link>
                <div>
                  <h2><Link href={href(v.path)}>{v.title}</Link></h2>
                  {v.expert && typeof v.expert === 'object' ? <p className="who"><Link href={href(v.expert.path)}>{v.expert.name}</Link>{v.expert.jobTitle ? <>, {strip(v.expert.jobTitle, 80)}</> : null}</p> : null}
                  {v.seo?.description ? <p>{strip(v.seo.description, 190)} <Link href={href(v.path)}>read more</Link></p> : null}
                </div>
              </article>
            ))}
          </div>
          <Pagination base={c.path} page={page} totalPages={videos.totalPages} />
          {page === 1 && related}
        </div>
        <CategorySidebar c={c} ids={ids} />
      </div>
    </>
  )
}

async function PostPage({ p, type }: { p: any; type: 'post' | 'article' }) {
  const catId = idOf(p.primaryCategory) ?? idOf(p.categories?.[0])
  const crumbs = await crumbsFor(catId)
  const ids = catId ? await descendantIds(catId) : []
  const author = p.author && typeof p.author === 'object' ? p.author : null
  const [related, videos, latest, bloggers] = await Promise.all([
    ids.length ? list('posts', { and: [{ or: [{ primaryCategory: { in: ids } }, { categories: { in: ids } }] }, { id: { not_equals: type === 'post' ? p.id : 0 } }] }, { limit: 5, select: cardPost }) : { docs: [] },
    (p.relatedVideos || []).filter((x: any) => typeof x === 'object').length ? { docs: p.relatedVideos } : ids.length ? videosIn(ids, 1, 4) : { docs: [] },
    list('posts', { id: { not_equals: type === 'post' ? p.id : 0 } }, { limit: 4, select: cardPost }),
    voices(11),
  ])
  const hero = img(p.image, p.imageUpload)
  const shareUrl = encodeURIComponent(abs(p.path)); const shareTitle = encodeURIComponent(p.title)
  return (
    <>
      <Breadcrumb items={[{ name: 'Blogs', path: 'articles' }, ...(author && !p.otherAuthor ? [{ name: `${author.name}'s blog`, path: author.path }] : crumbs.map((c: any) => ({ name: c.name, path: c.path })))]} />
      <div className="blog-layout">
        <article className="post">
          <h1>{p.title}</h1>
          <p className="post-meta"><time dateTime={p.publishedAt}>{fmtDate(p.publishedAt)}</time>{byline(p) && <> by {author && !p.otherAuthor ? <Link href={href(author.path)}>{author.name}</Link> : byline(p)}</>}
            <span className="share">Share: <a href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`} target="_blank" rel="noopener nofollow">Facebook</a> <a href={`https://twitter.com/intent/tweet?url=${shareUrl}&text=${shareTitle}`} target="_blank" rel="noopener nofollow">Twitter</a> <a href={`https://www.pinterest.com/pin/create/button/?url=${shareUrl}&description=${shareTitle}`} target="_blank" rel="noopener nofollow">Pinterest</a> <a href={`mailto:?subject=${shareTitle}&body=${shareUrl}`}>Email</a></span>
          </p>
          {hero && <img className="post-hero" src={hero} alt={(p.imageUpload && typeof p.imageUpload === 'object' && p.imageUpload.alt) || ''} />}
          <Html html={fixHtml(legacyBody(p.bodyHtml, p.legacyNid))} />
          {p.content?.root?.children?.length > 0 && <div className="prose"><RichText data={p.content} /></div>}
          {crumbs.length > 0 && <p className="post-topics">Filed under: {crumbs.map((c: any, i: number) => <React.Fragment key={c.id}>{i > 0 && ' › '}<Link href={`${href(c.path)}/articles`}>{c.name[0] + c.name.slice(1).toLowerCase()}</Link></React.Fragment>)}</p>}
          {videos.docs.length > 0 && (<section className="clear"><h2>Related videos</h2><VideoGrid videos={videos.docs} /></section>)}
          {related.docs.length > 0 && (<section className="clear"><h2>More on this topic</h2><PostList posts={related.docs} /></section>)}
          <Comments identifier={p.legacyNid ? `node/${p.legacyNid}` : `${type}/${p.id}`} url={`${LIVE}/${p.path}`} title={p.title} />
          {author && !p.otherAuthor && (
            <section className="blogger-bio">
              {img(author.photo, author.photoUpload) && <Link href={href(author.path)} tabIndex={-1} aria-hidden><img src={img(author.photo, author.photoUpload)} alt="" width={120} loading="lazy" /></Link>}
              <div><h2><Link href={href(author.path)}>{author.name}</Link></h2>{author.tagline ? <p className="tagline">{author.tagline}</p> : null}{author.bioHtml ? <p>{strip(author.bioHtml, 600)}</p> : null}<p><Link href={href(author.path)}>More posts by {author.name} ›</Link></p></div>
            </section>
          )}
        </article>
        <aside>
          <Voices title="Other Bloggers You May Like" rows={bloggers.filter((a) => a.id !== author?.id).slice(0, 10)} />
          <section className="latest-articles">
            <h3>Latest Articles</h3>
            {latest.docs.map((x: any) => (<div key={x.id}>{img(x.image, x.imageUpload) && <Link href={href(x.path)} tabIndex={-1} aria-hidden><img src={img(x.image, x.imageUpload)} alt="" width={86} height={60} loading="lazy" /></Link>}<Link href={href(x.path)}>{x.title}</Link></div>))}
          </section>
          <h2>Browse</h2><ul><li><Link href="/articles">All blog posts</Link></li>{crumbs.map((c: any) => <li key={c.id}><Link href={href(c.path)}>{c.name}</Link></li>)}{p.publishedAt && <li><Link href={`/articles/${p.publishedAt.slice(0, 4)}/${p.publishedAt.slice(5, 7)}`}>{MONTHS[Number(p.publishedAt.slice(5, 7)) - 1]} {p.publishedAt.slice(0, 4)}</Link></li>}</ul>
        </aside>
      </div>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, datePublished: p.publishedAt, dateModified: p.updatedAt, image: hero, author: byline(p) ? { '@type': 'Person', name: byline(p), url: author && !p.otherAuthor ? abs(author.path) : undefined } : undefined, publisher: { '@type': 'Organization', name: 'Kids in the House', url: SITE }, mainEntityOfPage: abs(p.path) }} />
    </>
  )
}

async function BlogSidebar() {
  const [months, tree, bloggers] = await Promise.all([blogMonths(), topCategories(), voices(10)])
  const years = [...new Set(months.map((m) => m.ym.slice(0, 4)))]
  return (
    <aside>
      <form className="blog-search" action="/search" role="search"><input type="search" name="q" placeholder="Search All Articles" aria-label="Search all articles" /><button type="submit">Go</button></form>
      <Voices title="KITH Voices" rows={bloggers} />
      <h2 style={{ marginTop: 0 }}>By topic</h2><ul>{tree.map((g: any) => <li key={g.id}><Link href={`/${g.path}/articles`}>{g.name[0] + g.name.slice(1).toLowerCase()}</Link></li>)}</ul>
      <h2>By date</h2><ul>{years.map((y) => <li key={y}><Link href={`/articles/${y}`}>{y}</Link> ({months.filter((m) => m.ym.startsWith(y)).reduce((n, m) => n + m.n, 0)})</li>)}</ul>
    </aside>
  )
}
async function BlogIndex({ page }: { page: number }) {
  const [posts, pick] = await Promise.all([list('posts', {}, { page, limit: 20, select: cardPost }), page === 1 ? archivePick(Math.floor(Date.now() / 86400000)) : null])
  return (
    <>
      <div className="blog-layout blog-index">
        <div>
          {pick && (
            <div className="featured-post">
              <div><h2><Link href={href(pick.path)}>{pick.title}</Link></h2>{byline(pick) && <p className="by">{byline(pick)}</p>}<p>{strip(pick.seo?.description || pick.summary || pick.excerpt, 130)}</p></div>
              {img(pick.image, pick.imageUpload) && <Link href={href(pick.path)} tabIndex={-1} aria-hidden><img src={img(pick.image, pick.imageUpload)} alt="" width={200} height={200} /></Link>}
            </div>
          )}
          <h1 className="latest-title">{page > 1 ? `Parenting Blog Posts: page ${page}` : 'Latest Parenting Blog Posts'}</h1>
          <PostList posts={posts.docs} /><Pagination base="articles" page={page} totalPages={posts.totalPages} />
        </div>
        <BlogSidebar />
      </div>
    </>
  )
}
async function BlogTopic({ c, page, path }: { c: any; page: number; path: string }) {
  const ids = await descendantIds(c.id); const crumbs = await crumbsFor(c.id)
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
const socialName = (u: string) => { const h = u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0].toLowerCase(); return h.includes('twitter') || h === 'x.com' ? 'Twitter' : h.includes('facebook') ? 'Facebook' : h.includes('pinterest') ? 'Pinterest' : h.includes('instagram') ? 'Instagram' : h.includes('linkedin') ? 'LinkedIn' : h.includes('youtube') ? 'YouTube' : h.includes('plus.google') ? '' : h }
async function AuthorPage({ a, page }: { a: any; page: number }) {
  const [posts, bloggers, latest] = await Promise.all([list('posts', { author: { equals: a.id } }, { page, limit: 10, select: cardPost }), voices(11), list('posts', {}, { limit: 4, select: cardPost })])
  const photo = img(a.photo, a.photoUpload)
  const social = (Array.isArray(a.social) ? a.social : []).filter((u: any) => typeof u === 'string' && /^https?:\/\//.test(u) && socialName(u))
  const ownSite = a.website && /kidsinthehouse\.com/.test(a.website) ? a.website.replace(/^https?:\/\/(www\.)?kidsinthehouse\.com/, '') || '/' : null
  return (
    <div className="blog-layout">
      <div>
        <header className="blogger-bio blogger-top">
          {photo && <img src={photo} alt="" width={100} />}
          <div>
            <h1>{a.name}</h1>
            {a.tagline && <p className="tagline">{a.tagline}</p>}
            {a.website && (ownSite ? <p><Link href={ownSite}>{a.websiteTitle || 'Kids in the House'}</Link></p> : <p><a href={a.website} target="_blank" rel="noopener">{a.websiteTitle || a.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></p>)}
            {social.length > 0 && <p className="blogger-social">{social.map((u: string) => <a key={u} href={u} target="_blank" rel="noopener">{socialName(u)}</a>)}</p>}
            <Html html={fixHtml(autopHtml(a.bioHtml))} className="prose bio" />
          </div>
        </header>
        <h2 className="latest-title">{page > 1 ? `Posts by ${a.name}: page ${page}` : `Posts by ${a.name}`}</h2>
        <PostList posts={posts.docs} />
        <Pagination base={a.path} page={page} totalPages={posts.totalPages} />
      </div>
      <aside>
        <Voices title="Other Bloggers You May Like" rows={bloggers.filter((x) => x.id !== a.id).slice(0, 10)} />
        <section className="latest-articles">
          <h3>Latest Articles</h3>
          {latest.docs.map((x: any) => (<div key={x.id}>{img(x.image, x.imageUpload) && <Link href={href(x.path)} tabIndex={-1} aria-hidden><img src={img(x.image, x.imageUpload)} alt="" width={86} height={60} loading="lazy" /></Link>}<Link href={href(x.path)}>{x.title}</Link></div>))}
        </section>
      </aside>
    </div>
  )
}

async function ExpertPage({ e, page }: { e: any; page: number }) {
  const catIds = (e.categories || []).map(idOf).filter(Boolean)
  const [videos, written, topics, related, latest] = await Promise.all([
    list('videos', { expert: { equals: e.id } }, { page, limit: 100, sort: '-views', depth: 0, select: { title: true, path: true } }),
    Promise.all([list('articles', { expert: { equals: e.id } }, { limit: 30, select: { title: true, path: true }, depth: 0 }), list('posts', { expert: { equals: e.id } }, { limit: 30, select: { title: true, path: true }, depth: 0 })]),
    expertTopics(e.id),
    catIds.length ? list('experts', { and: [{ categories: { in: catIds } }, { id: { not_equals: e.id } }, { hidden: { not_equals: true } }, { videoCount: { greater_than: 0 } }] }, { limit: 3, sort: '-videoCount', depth: 1, select: { name: true, path: true, photo: true, photoUpload: true, jobTitle: true } }) : { docs: [] },
    list('posts', {}, { limit: 4, select: cardPost }),
  ])
  const posts = { docs: [...written[0].docs, ...written[1].docs] as any[] }
  const photo = img(e.photo, e.photoUpload)
  const bio = fixHtml(autopHtml(e.bioHtml))
  const long = strip(bio, 0).length > 620
  return (
    <div className="expert-context">
      <div className="blog-layout expert-layout">
        <div>
          <div className="expert-top">
            <h1>{e.name}</h1>
            {e.jobTitle && <p className="job">{strip(e.jobTitle, 300)}</p>}
            <div className="expert-body">
              {photo && <img className="expert-photo" src={photo} alt={e.name} width={228} />}
              <div className="expert-bio">
                {long && <input type="checkbox" id="bio-more" className="bio-toggle" aria-label="Show the full biography" />}
                <Html html={bio} className={long ? 'prose bio clipped' : 'prose bio'} />
                {long && <label htmlFor="bio-more" className="bio-more"><span className="more">Read more &gt;&gt;</span><span className="less">&lt;&lt; Show less</span></label>}
              </div>
            </div>
            {topics.length > 0 && <p className="expert-topics"><strong>Topics:</strong> {topics.map((t, i) => <React.Fragment key={t.id}>{i > 0 && ', '}<Link href={href(t.path)}>{t.name}</Link></React.Fragment>)}</p>}
          </div>
          <div className="qtabs">
            <input type="radio" name="qt" id="qt-videos" defaultChecked /><label htmlFor="qt-videos">My Videos</label>
            {posts.docs.length > 0 && page === 1 && <><input type="radio" name="qt" id="qt-articles" /><label htmlFor="qt-articles">My Articles</label></>}
            <div className="qtab" id="qtab-videos">
              {videos.docs.map((v: any) => <Link key={v.id} href={href(v.path)}>{v.title}</Link>)}
              {videos.totalDocs === 0 && <p>No videos yet.</p>}
              <Pagination base={e.path} page={page} totalPages={videos.totalPages} />
            </div>
            {posts.docs.length > 0 && page === 1 && <div className="qtab" id="qtab-articles">{posts.docs.map((x: any) => <Link key={x.path} href={href(x.path)}>{x.title}</Link>)}</div>}
          </div>
          {e.introVideoId && page === 1 && (<section><h2>Meet {e.shortName || e.name}</h2><Video videoId={e.introVideoId} title={`Meet ${e.name}`} /></section>)}
          {e.resourcesHtml && (<section className="expert-extra"><Html html={fixHtml(autopHtml(e.resourcesHtml))} /></section>)}
          {e.booksHtml && (<section className="expert-extra"><h2>Books Written By This Expert</h2><Html html={fixHtml(autopHtml(e.booksHtml))} /></section>)}
        </div>
        <aside>
          {related.docs.length > 0 && (
            <section className="related-experts">
              <h3>Related Experts You May Like</h3>
              {related.docs.map((x: any) => (
                <Link key={x.id} href={href(x.path)}>{img(x.photo, x.photoUpload) && <img src={img(x.photo, x.photoUpload)} alt="" width={200} height={200} loading="lazy" />}<strong>{x.name}</strong>{x.jobTitle ? <span>{strip(x.jobTitle, 90)}</span> : null}</Link>
              ))}
            </section>
          )}
          <section className="latest-articles">
            <h3>Latest Articles</h3>
            {latest.docs.map((x: any) => (<div key={x.id}>{img(x.image, x.imageUpload) && <Link href={href(x.path)} tabIndex={-1} aria-hidden><img src={img(x.image, x.imageUpload)} alt="" width={86} height={60} loading="lazy" /></Link>}<Link href={href(x.path)}>{x.title}</Link></div>))}
          </section>
        </aside>
      </div>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'Person', name: e.name, jobTitle: strip(e.jobTitle, 200) || undefined, image: photo, url: abs(e.path), description: strip(e.bioHtml, 300) || undefined }} />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Experts', item: abs('experts') }, { '@type': 'ListItem', position: 2, name: e.name, item: abs(e.path) }] }} />
    </div>
  )
}
const expertCats = async () => { const p = await db(); return (await p.find({ collection: 'expert-categories', limit: 300, depth: 0, sort: 'name' })).docs as any[] }
const wallSelect = { name: true, shortName: true, path: true, photo: true, photoUpload: true, jobTitle: true, cardTitle: true } as const
/** Wall card line: keeps only line breaks, italics and bold from the stored text. */
const cardHtml = (s: string) => s.replace(/<(?!\/?(?:i|b|br)\s*\/?>)[^>]*>/gi, '').replace(/&(?!(?:amp|quot|#39|#\d+|rsquo|lsquo|nbsp);)/g, '&amp;')
/** Experts as polaroids on the brick wall. */
const Wall = ({ experts }: { experts: any[] }) => (
  <div className="wall-grid">
    {experts.map((e: any, i: number) => (
      <Link key={e.id} href={href(e.path)} className={`polaroid-card p${(i * 7 + (e.id % 5)) % 4 + 1}`}>
        {img(e.photo, e.photoUpload) ? <img src={img(e.photo, e.photoUpload)} alt="" width={130} height={130} loading={i < 12 ? undefined : 'lazy'} /> : <span className="no-photo" />}
        <strong>{e.shortName || e.name}</strong>
        {e.cardTitle ? <span dangerouslySetInnerHTML={{ __html: cardHtml(String(e.cardTitle)) }} /> : e.jobTitle ? <span>{strip(e.jobTitle, 44)}</span> : null}
      </Link>
    ))}
  </div>
)
async function ExpertsIndex({ page }: { page: number }) {
  const [cats, top] = await Promise.all([expertCats(), expertWall(page, 120)])
  const roots = cats.filter((c) => !c.parent)
  return (
    <div className="expert-context expert-wall">
      <img className="handprints" src="/theme/images/handprints.png" alt="" width={156} height={142} />
      <img className="bw-sign" src="/theme/images/black-and-white.png" alt="" width={153} height={113} />
      <h1>Learn from Our 500 Experts and Parents</h1>
      <Wall experts={top.docs} />
      <Pagination base="experts" page={page} totalPages={top.totalPages} />
      <section className="wall-box">
        <h2>Find an expert by specialty</h2>
        <p><Link href="/experts/glossary">See all experts A–Z ›</Link></p>
        <div className="directory">{roots.map((r) => (<section key={r.id}><h3><Link href={href(r.path)}>{r.name}</Link></h3><ul>{cats.filter((c) => c.parent === r.id).map((c) => <li key={c.id}><Link href={href(c.path)}>{c.name}</Link></li>)}</ul></section>))}</div>
      </section>
    </div>
  )
}
async function ExpertsAZ() {
  const all = (await list('experts', { hidden: { not_equals: true } }, { limit: 1000, sort: 'lastName', depth: 0, select: { name: true, path: true, lastName: true, jobTitle: true } })).docs as any[]
  const key = (e: any) => ((e.lastName || e.name.split(' ').pop() || '#')[0] || '#').toUpperCase()
  const letters = [...new Set(all.map(key))].sort()
  return (<><i className="expert-context" hidden /><Breadcrumb items={[{ name: 'Experts', path: 'experts' }, { name: 'A-Z', path: 'experts/glossary' }]} /><h1>Experts A–Z</h1><div className="az">{letters.map((l) => <a key={l} href={`#${l}`}>{l}</a>)}</div>{letters.map((l) => (<section key={l} id={l}><h2>{l}</h2><div className="directory"><section><ul>{all.filter((e) => key(e) === l).map((e) => <li key={e.id}><Link href={href(e.path)}>{e.name}</Link></li>)}</ul></section></div></section>))}</>)
}
async function ExpertCategoryPage({ c }: { c: any }) {
  const cats = await expertCats(); const ids = [c.id, ...cats.filter((x) => x.parent === c.id).map((x) => x.id)]
  const experts = await list('experts', { and: [{ categories: { in: ids } }, { hidden: { not_equals: true } }] }, { limit: 500, sort: '-videoCount', depth: 1, select: wallSelect })
  const parent = cats.find((x) => x.id === idOf(c.parent))
  const subs = cats.filter((x) => x.parent === c.id)
  return (
    <div className="expert-context expert-wall">
      <Breadcrumb items={[{ name: 'Experts', path: 'experts' }, ...(parent ? [{ name: parent.name, path: parent.path }] : [])]} />
      <h1>{c.name}</h1>
      {(c.descriptionHtml || subs.length > 0) && <div className="wall-box"><Html html={fixHtml(c.descriptionHtml)} />{subs.length > 0 && <div className="az">{subs.map((x) => <Link key={x.id} href={href(x.path)}>{x.name}</Link>)}</div>}</div>}
      <Wall experts={experts.docs} />
    </div>
  )
}

async function PlaylistsIndex() {
  const pls = await playlistBoard()
  return (
    <>
      <h1 className="board-title">Top Videos</h1>
      <div className="playlist-board">
        {pls.map((p: any) => {
          const cover = p.coverUrl || img(p.cover) || (p.first[0] && poster(p.first[0]))
          const experts = [...new Map(p.first.filter((v: any) => v.expert).map((v: any) => [v.expert.path, v.expert])).values()] as any[]
          return (
            <article key={p.id}>
              <Link href={href(p.path)} className="pl-thumb" tabIndex={-1} aria-hidden>{cover && <img src={cover} alt="" loading="lazy" width={280} height={158} />}<span className="play" aria-hidden /></Link>
              <h2><Link href={href(p.path)}>{p.title}</Link></h2>
              <ul>{p.first.map((v: any) => <li key={v.id}><Link href={href(v.path)}>{v.title}</Link></li>)}{p.count > p.first.length && <li><Link href={href(p.path)}>All {p.count} videos ›</Link></li>}</ul>
              {experts.length > 0 && <p><strong>Featured Experts:</strong> {experts.map((e, i) => <React.Fragment key={e.path}>{i > 0 && ', '}<Link href={href(e.path)}>{e.name}</Link></React.Fragment>)}</p>}
            </article>
          )
        })}
      </div>
    </>
  )
}
async function PlaylistPage({ p }: { p: any }) {
  const vids = (p.videos || []).filter((v: any) => v && typeof v === 'object' && v.videoId)
  const items = vids.map((v: any) => ({ id: v.id, videoId: String(v.videoId), title: v.title, path: v.path, poster: poster(v), expert: v.expert && typeof v.expert === 'object' ? v.expert.name : undefined, expertPath: v.expert && typeof v.expert === 'object' ? v.expert.path : undefined, text: strip(v.seo?.description || v.transcript, 150) || undefined }))
  const [first, board] = await Promise.all([items[0] ? videoFiles(items[0].videoId) : null, playlistBoard()])
  const others = board.filter((x: any) => x.id !== p.id && (x.cover || x.coverUrl)).sort((a: any, b: any) => ((a.id * 31 + p.id) % 17) - ((b.id * 31 + p.id) % 17)).slice(0, 4)
  return (
    <>
      <PlaylistPlayer items={items} first={first} />
      <h1 className="pl-heading">{p.title}</h1>
      <Html html={fixHtml(p.descriptionHtml)} />
      <VideoGrid videos={vids} />
      {others.length > 0 && (
        <section className="other-playlists">
          <h2>Other Playlists You May Like</h2>
          <div>{others.map((x: any) => (<Link key={x.id} href={href(x.path)}><img src={x.coverUrl || img(x.cover)} alt="" width={220} height={124} loading="lazy" /><strong>{x.title}</strong></Link>))}</div>
        </section>
      )}
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'ItemList', name: p.title, numberOfItems: vids.length, itemListElement: vids.slice(0, 50).map((v: any, i: number) => ({ '@type': 'ListItem', position: i + 1, url: abs(v.path), name: v.title })) }} />
    </>
  )
}
const ProductsBar = () => (
  <div className="products-bar">
    <div className="products-text"><p className="red-eraser">Leana&rsquo;s Favorite New Products</p></div>
    <div className="leana-photo"><img src={`${THEME}/images/top_products/leana.png`} alt="Leana Greene" width={245} height={219} /></div>
  </div>
)
function ProductsIndex() {
  return (
    <>
      <h1 className="products-title">Top Products</h1>
      <ProductsBar />
      <div className="product-groups">
        {PRODUCT_GROUPS.map((g) => <Link key={g.slug} href={`/top-products/${g.slug}`}><img src={img(g.image)} alt={g.name} width={432} height={258} /></Link>)}
      </div>
    </>
  )
}
async function ProductGroup({ g }: { g: (typeof PRODUCT_GROUPS)[number] }) {
  const all = (await list('pages', { kind: { equals: 'top-product' } }, { limit: 200, depth: 0 })).docs as any[]
  const items = all.filter((d) => (d.extra?.group || PRODUCT_GROUPS.find((x) => x.tid === Number(d.extra?.groupTid))?.slug) === g.slug)
  return (
    <>
      <Breadcrumb items={[{ name: 'Top Products', path: 'top-products' }]} />
      <ProductsBar />
      <h1 className="product-group-title">{g.name}</h1>
      <div className="product-rows">
        {items.map((d) => {
          const x = d.extra || {}; const layout = Number.isInteger(Number(x.layout)) ? Number(x.layout) : 3
          const video = String(x.video || '').includes('<iframe') ? String(x.video) : ''
          return (
            <article key={d.id} className={`product-row product-layout-${layout}`}>
              <div className="product-desc">
                <h2 className="product-cat"><Link href={href(d.path)}>{strip(String(x.category || d.title), 90)}</Link></h2>
                <Html className="product-body" html={fixHtml(legacyBody(d.bodyHtml, d.legacyNid))} />
                {x.price && <div className="product-price">{strip(String(x.price), 120)}</div>}
                {x.shopUrl && !/\/checkout\//.test(String(x.shopUrl)) && <div className="product-url"><a href={x.shopUrl} target="_blank" rel="noopener">Buy Now</a></div>}
              </div>
              {img(d.image, d.imageUpload) && <div className="product-img"><Link href={href(d.path)} tabIndex={-1} aria-hidden><img src={img(d.image, d.imageUpload)} alt={d.title} loading="lazy" /></Link></div>}
              {video && (layout === 0 || !img(d.image, d.imageUpload)) && <Html className="product-video" html={fixHtml(video)} />}
            </article>
          )
        })}
      </div>
      <p className="product-more">More: {PRODUCT_GROUPS.filter((x) => x.slug !== g.slug).map((x, i) => <React.Fragment key={x.slug}>{i > 0 && ' · '}<Link href={`/top-products/${x.slug}`}>{x.name}</Link></React.Fragment>)}</p>
    </>
  )
}
async function CartoonsIndex({ page }: { page: number }) {
  const r = await list('pages', { kind: { equals: 'cartoon' } }, { page, limit: 12, depth: 1, select: { title: true, path: true, image: true, imageUpload: true } })
  const card = (d: any) => (<Link key={d.id} href={href(d.path)} className="cartoon-card">{img(d.image, d.imageUpload) && <img src={img(d.image, d.imageUpload)} alt={d.title} width={252} loading="lazy" />}</Link>)
  return (
    <div className="cartoons-page">
      <h1>Kids in the House Cartoons of the Day</h1>
      <div className="cartoon-grid">{r.docs.slice(0, 3).map(card)}</div>
      {page === 1 && (
        <div className="cartoonist">
          <img src={`${THEME}/images/about-jerry-king.png`} alt="Cartoonist Jerry King" width={228} height={221} loading="lazy" />
          <div>
            <h2>About Jerry King</h2>
            <p>Jerry King is one of the most published and prolific cartoonists in the world today, selling nearly 300 cartoons a month to clients, worldwide.</p>
            <p>His client list consists of Disney, American Greetings and many other companies throughout the world.</p>
            <p>Jerry was recognized as one of the top cartoonists in the world while serving in the U.S. Army. He then was recognized as the top college editorial cartoonist in America, and after graduating from The Ohio State University, The National Cartoonists Society voted him the best magazine cartoonist in America.</p>
            <p>Drawing cartoons about kids comes easy to Jerry, as he has two daughters who think he&rsquo;s unemployed, because he works from home.</p>
          </div>
        </div>
      )}
      <div className="cartoon-grid">{r.docs.slice(3).map(card)}</div>
      <Pagination base="cartoons" page={page} totalPages={r.totalPages} />
    </div>
  )
}
async function LiveTvIndex() {
  const r = await list('pages', { kind: { equals: 'livetv' } }, { limit: 60, depth: 0 })
  return (
    <>
      <div className="livetv-home"><h1>Check out what&rsquo;s happening on Kids in the House Live TV!</h1></div>
      <div className="livetv-grid">
        {r.docs.map((d: any) => (
          <article key={d.id}>
            {img(d.image, d.imageUpload) && <Link href={href(d.path)} tabIndex={-1} aria-hidden><img src={img(d.image, d.imageUpload)} alt="" width={228} height={128} loading="lazy" /></Link>}
            <h2><Link href={href(d.path)}>{d.title}</Link></h2>
            <p>{strip(legacyBody(d.bodyHtml, d.legacyNid), 95)} <Link href={href(d.path)}>more</Link></p>
          </article>
        ))}
      </div>
    </>
  )
}
/** People on a Live TV episode, as polaroids. */
const TvPeople = ({ title, rows }: { title: string; rows?: any[] }) => (rows?.length ? (
  <section className="tv-people">
    <h2>{title}</h2>
    <div>{rows.map((g, i) => { const inner = (<>{g.photo && <img src={img(g.photo)} alt="" width={130} height={130} loading="lazy" />}<strong>{g.name}</strong>{g.career ? <span>{strip(String(g.career), 60)}</span> : null}</>); return g.path ? <Link key={i} href={href(g.path)}>{inner}</Link> : <div key={i}>{inner}</div> })}</div>
  </section>
) : null)
const TvLogos = ({ title, rows }: { title: string; rows?: any[] }) => (rows?.length ? (
  <section className="tv-logos">
    <h2>{title}</h2>
    <div>{rows.map((g, i) => { const inner = (<>{g.image && <img src={img(g.image)} alt={g.name} width={136} loading="lazy" />}<span>{g.name}</span></>); return g.url ? <a key={i} href={g.url} target="_blank" rel="noopener">{inner}</a> : <div key={i}>{inner}</div> })}</div>
  </section>
) : null)
function LiveTvPage({ p }: { p: any }) {
  const x = p.extra || {}
  const embed = String(x.embed || '').includes('<iframe') ? String(x.embed) : String(x.sizzle || '').includes('<iframe') ? String(x.sizzle) : ''
  return (
    <>
      <div className="livetv-layout">
        <div className="livetv-content">
          <h1 className="red-eraser-2">{p.title}</h1>
          {embed ? <Html className="livetv-container" html={fixHtml(embed.replace(/<!--[\s\S]*?-->/g, ''))} /> : img(p.image, p.imageUpload) ? <p><img src={img(p.image, p.imageUpload)} alt="" /></p> : null}
          <div className="livetv-body">
            {x.subtitle && <h3>Live Broadcast: {strip(String(x.subtitle), 120)}</h3>}
            <Html html={fixHtml(legacyBody(p.bodyHtml, p.legacyNid))} />
          </div>
          <TvPeople title="Appearing on the show:" rows={x.guests} />
          <TvPeople title="Host:" rows={x.hosts} />
          <TvLogos title="Books and Products:" rows={x.books} />
          <TvLogos title="Sponsors:" rows={x.sponsors} />
          <TvLogos title="Media Partners:" rows={x.partners} />
        </div>
        <aside className="livetv-right">
          <Link href="/livetv" className="prev-episodes"><img src={`${THEME}/images/livetv/previouse_episodes.jpg`} alt="View previous episodes" width={300} height={47} /></Link>
          <div className="livetv-right-content">
            <img src={`${THEME}/images/livetv/askexpert2.png`} alt="Ask an expert" width={280} />
            <Comments identifier={p.legacyNid ? `node/${p.legacyNid}` : `page/${p.id}`} url={`${LIVE}/${p.path}`} title={p.title} />
          </div>
        </aside>
      </div>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Live TV', item: abs('livetv') }, { '@type': 'ListItem', position: 2, name: p.title, item: abs(p.path) }] }} />
    </>
  )
}
async function PressIndex() {
  const all = (await list('pages', { kind: { equals: 'press' } }, { limit: 200, depth: 0 })).docs as any[]
  // newest coverage first, by the date of the press item (falls back to when it was added)
  const when = (d: any) => String(d.extra?.date || d.publishedAt || '')
  all.sort((a, b) => when(b).localeCompare(when(a)))
  const isRelease = (d: any) => d.extra?.release === true || d.extra?.release === 1 || d.extra?.release === '1'
  const table = (rows: any[]) => (
    <table className="press-table"><tbody>
      {rows.map((d) => (
        <tr key={d.id}>
          <td>{d.extra?.logo ? <img src={img(String(d.extra.logo))} alt={strip(String(d.extra?.sourceTitle || ''), 60)} loading="lazy" /> : null}</td>
          <td><Link href={href(d.path)}>{d.title}</Link>{d.extra?.sourceTitle && !d.extra?.logo ? <span> - {strip(String(d.extra.sourceTitle), 60)}</span> : null}</td>
        </tr>
      ))}
    </tbody></table>
  )
  const news = all.filter((d) => !isRelease(d)); const releases = all.filter(isRelease)
  return (
    <>
      <h1 className="press-h1">Press</h1>
      <div className="blog-layout press-layout">
        <div className="qtabs press-tabs">
          <input type="radio" name="pt" id="qt-videos" defaultChecked /><label htmlFor="qt-videos">News &amp; Media</label>
          {releases.length > 0 && <><input type="radio" name="pt" id="qt-articles" /><label htmlFor="qt-articles">Releases</label></>}
          <div className="qtab" id="qtab-videos"><img className="presstop" src={`${THEME}/images/press/press-logo-block.jpg`} alt="" hidden />{table(news)}</div>
          {releases.length > 0 && <div className="qtab" id="qtab-articles">{table(releases)}</div>}
        </div>
        <aside>
          {(pressQuotes as { text: string; source: string }[]).map((q, i) => (
            <React.Fragment key={i}>
              <blockquote className="press-quote"><p>{q.text}{q.source ? <em> - {q.source}</em> : null}</p></blockquote>
              {i === 0 && <img className="press-baby" src={`${THEME}/images/press/press-media-main-baby-photo.jpg`} alt="" width={300} loading="lazy" />}
            </React.Fragment>
          ))}
        </aside>
      </div>
    </>
  )
}
/** About page: banner, the "What is Kidsinthehouse?" panel with its two read-more texts, quotes and awards. */
async function AboutPage({ p }: { p: any }) {
  const body = fixHtml(String(p.bodyHtml || ''))
  const cut = (id: string, until: RegExp) => { const i = body.search(new RegExp(`<div[^>]*id="${id}"[^>]*>`)); if (i < 0) return ''; const from = body.indexOf('>', i) + 1; const rest = body.slice(from); const j = rest.search(until); return (j < 0 ? rest : rest.slice(0, j)).replace(/<\/div>\s*$/, '') }
  const about = cut('about-content', /<div[^>]*id="about-ceo-text"/)
  const ceo = cut('about-ceo-text', /<\/div>/)
  const q = aboutQuotes as { left: any[]; right: any[] }
  const paths = [...q.left, ...q.right].map((x) => x.expert).filter(Boolean)
  const people = (await list('experts', { path: { in: paths } }, { limit: 20, depth: 0, sort: 'name', select: { name: true, path: true, photo: true, jobTitle: true } })).docs as any[]
  const item = (x: any, i: number) => {
    if (x.tweet) return <p key={i} className="about-tweet"><a href={x.tweet} target="_blank" rel="noopener">{/ariannahuff/.test(x.tweet) ? 'Arianna Huffington' : /mariashriver/.test(x.tweet) ? 'Maria Shriver' : 'A friend'} on Twitter about Kids in the House ›</a></p>
    const e = people.find((d) => d.path === x.expert)
    return (
      <blockquote key={i} className="expert-quote">
        {e && img(e.photo) && <Link href={href(e.path)} className="expert-quote-thumbnail" tabIndex={-1} aria-hidden><img src={img(e.photo)} alt="" width={90} height={90} loading="lazy" /></Link>}
        <div><p className="expert-quote-text">{x.text}</p>{e && <footer><Link href={href(e.path)}>{e.name}</Link>{e.jobTitle ? <span>{strip(e.jobTitle, 90)}</span> : null}</footer>}</div>
      </blockquote>
    )
  }
  return (
    <div className="about-page">
      <h1 className="sr-only">About Kids in the House</h1>
      <img className="about-banner" src={`${THEME}/images/about_banner.png`} alt="Inspire. Educate. Entertain." width={1020} height={153} />
      <div className="about-main">
        <div className="about-text">
          <h2>What is Kidsinthehouse?</h2>
          <a href="#about-content"><img src={`${THEME}/images/about-us-read-more.png`} alt="Read about us here" width={241} height={47} /></a>
          <a href="#about-ceo-text"><img src={`${THEME}/images/about-us-ceo-leana.png`} alt="About CEO Leana Greene" width={245} height={104} /></a>
        </div>
        <iframe title="Kids in the House" width={560} height={315} src="https://www.youtube-nocookie.com/embed/KkDevPT9Uf4" loading="lazy" allowFullScreen />
      </div>
      {about && <section id="about-content" className="about-copy"><h2>About Kids in the House</h2><Html html={about} /></section>}
      {ceo && <section id="about-ceo-text" className="about-copy"><h2>About CEO Leana Greene</h2><Html html={ceo} /></section>}
      <div className="blog-layout about-quotes">
        <div>{q.left.map(item)}</div>
        <aside><Link href="/press"><img src={`${THEME}/images/press-page-red-rect-link.jpg`} alt="See our press page" width={300} loading="lazy" /></Link>{q.right.map(item)}</aside>
      </div>
      <p className="awards"><img src={`${THEME}/images/edison-winner.jpg`} alt="2014 Edison Award Winner" width={184} loading="lazy" /><img src={`${THEME}/images/gold-steve.jpg`} alt="2014 Gold Stevie Winner" width={268} loading="lazy" /></p>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'AboutPage', name: 'About Kids in the House', url: abs('about-us'), publisher: { '@type': 'Organization', name: 'Kids in the House', url: SITE } }} />
    </div>
  )
}
async function PagesIndex({ kind, path, page }: { kind: string; path: string; page: number }) {
  const r = await list('pages', { kind: { equals: kind } }, { page, limit: 30, depth: 0 })
  return (<><Breadcrumb items={[{ name: fixed[path].title, path }]} /><h1>{fixed[path].title}</h1><div className="post-list">{r.docs.map((d: any) => (<article className="post-card" key={d.id}>{img(d.image, d.imageUpload) && <Link className="post-thumb" href={href(d.path)}><img src={img(d.image, d.imageUpload)} alt="" loading="lazy" /></Link>}<div><h3><Link href={href(d.path)}>{d.title}</Link></h3><p>{strip(d.bodyHtml, 200)}</p></div></article>))}</div><Pagination base={path} page={page} totalPages={r.totalPages} /></>)
}
function GenericPage({ p }: { p: any }) {
  const x = p.extra || {}
  if (p.kind === 'press') {
    return (
      <article className="press-item">
        <Breadcrumb items={[{ name: 'Press', path: 'press' }]} />
        <p className="press-meta">{x.source ? <a href={x.source} target="_blank" rel="noopener">{x.sourceTitle || 'Source'}</a> : x.sourceTitle || null}{x.date ? <span>{fmtDate(String(x.date).replace(' ', 'T') + 'Z')}</span> : null}</p>
        <h1>{p.title}</h1>
        {x.videoId && <Video videoId={String(x.videoId)} title={p.title} />}
        {img(p.image, p.imageUpload) && <p className="press-image">{x.source ? <a href={x.source} target="_blank" rel="noopener"><img src={img(p.image, p.imageUpload)} alt="" /></a> : <img src={img(p.image, p.imageUpload)} alt="" />}</p>}
        <Html html={fixHtml(legacyBody(p.bodyHtml, p.legacyNid))} />
        {x.logo && <p className="press-source-logo"><img src={img(String(x.logo))} alt={strip(String(x.sourceTitle || ''), 60)} loading="lazy" /></p>}
        <p><Link href="/press">‹ All press coverage</Link></p>
      </article>
    )
  }
  return (
    <>
      <Breadcrumb items={[{ name: p.title, path: p.path }]} /><h1>{p.title}</h1>
      {x.subtitle && <p><strong>{x.subtitle}</strong></p>}
      {img(p.image, p.imageUpload) && <p><img src={img(p.image, p.imageUpload)} alt="" /></p>}
      {x.videoId && <Video videoId={String(x.videoId)} title={p.title} />}
      {x.embed && <Html className="prose embed" html={fixHtml(String(x.embed))} />}
      {x.sizzle && !x.embed && <Html className="prose embed" html={fixHtml(String(x.sizzle))} />}
      {x.video && <Html className="prose embed" html={fixHtml(String(x.video))} />}
      <Html html={fixHtml(legacyBody(p.bodyHtml, p.legacyNid))} />
      {p.content?.root?.children?.length > 0 && <div className="prose"><RichText data={p.content} /></div>}
      {x.price && <p><strong>{strip(String(x.price), 200)}</strong></p>}
      {x.shopUrl && !/\/checkout\//.test(String(x.shopUrl)) && <p><a className="cta" style={{ maxWidth: 260 }} href={x.shopUrl} target="_blank" rel="noopener">Shop now</a></p>}
      {x.source && <p>Source: <a href={x.source} target="_blank" rel="noopener">{x.sourceTitle || x.source}</a></p>}
    </>
  )
}
