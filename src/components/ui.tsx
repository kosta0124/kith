import Link from '@/components/Link'
import React from 'react'
import { href, img, poster, duration, fmtDate, strip, abs } from '@/lib/urls'

export const Html = ({ html, className }: { html?: string | null; className?: string }) => (html ? <div className={className ?? 'prose'} dangerouslySetInnerHTML={{ __html: html }} /> : null)

export const JsonLd = ({ data }: { data: any }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />

export const Breadcrumb = ({ items }: { items: { name: string; path?: string }[] }) => (
  <>
    <nav className="breadcrumb" aria-label="Breadcrumb">
      <Link href="/">Home</Link>
      {items.map((i, k) => (<span key={k}> <span className="sep">›</span> {i.path && k < items.length - 1 ? <Link href={href(i.path)}>{i.name}</Link> : <span>{i.name}</span>}</span>))}
    </nav>
    <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: 'Home', path: '' }, ...items].map((i, k) => ({ '@type': 'ListItem', position: k + 1, name: i.name, item: i.path != null ? abs(i.path) : undefined })) }} />
  </>
)

export const VideoCard = ({ v }: { v: any }) => (
  <Link className="card video-card" href={href(v.path)}>
    <span className="thumb">
      {poster(v) && <img src={poster(v)} alt="" loading="lazy" width={320} height={180} />}
      <span className="play" aria-hidden />
      {v.duration ? <span className="dur">{duration(v.duration)}</span> : null}
    </span>
    <span className="card-title">{v.title}</span>
    {v.expert && typeof v.expert === 'object' ? <span className="card-meta"><strong>{v.expert.name}</strong>{v.expert.jobTitle ? <><br />{strip(v.expert.jobTitle, 70)}</> : null}</span> : null}
  </Link>
)
export const VideoGrid = ({ videos }: { videos: any[] }) => (videos.length ? <div className="grid videos">{videos.map((v) => <VideoCard key={v.id} v={v} />)}</div> : null)

export const byline = (p: any) => p.otherAuthor || (p.author && typeof p.author === 'object' ? p.author.name : '')
export const PostCard = ({ p }: { p: any }) => (
  <article className="post-card">
    {img(p.image, p.imageUpload) && <Link href={href(p.path)} className="post-thumb" tabIndex={-1} aria-hidden><img src={img(p.image, p.imageUpload)} alt="" loading="lazy" width={200} height={133} /></Link>}
    <div>
      <h3><Link href={href(p.path)}>{p.title}</Link></h3>
      <p className="card-meta">{p.author && typeof p.author === 'object' && !p.otherAuthor ? <Link href={href(p.author.path)}>{p.author.name}</Link> : byline(p)}{byline(p) && p.publishedAt ? ' · ' : ''}{fmtDate(p.publishedAt)}</p>
      <p>{strip(p.seo?.description || p.summary || p.excerpt, 220)}</p>
    </div>
  </article>
)
/** Blogger boxes for the blog sidebar: photo, name and latest post. */
export const Voices = ({ title, rows }: { title: string; rows: any[] }) => (rows.length ? (
  <section className="voices">
    <h3>{title}</h3>
    {rows.map((a) => (
      <div className="voice" key={a.id}>
        {a.photoUrl || a.photo ? <Link href={href(a.path)} tabIndex={-1} aria-hidden><img src={a.photoUrl || img(a.photo)} alt="" width={62} height={62} loading="lazy" /></Link> : null}
        <div><Link className="voice-name" href={href(a.path)}>{a.name}</Link>{a.tagline ? <span className="voice-tag">{a.tagline}</span> : null}<Link href={href(a.post_path)}>{a.title}</Link></div>
      </div>
    ))}
  </section>
) : null)
export const PostList = ({ posts }: { posts: any[] }) => (posts.length ? <div className="post-list">{posts.map((p) => <PostCard key={p.id} p={p} />)}</div> : null)

export const ExpertCard = ({ e }: { e: any }) => (
  <Link className="expert-card" href={href(e.path)}>
    <span className="polaroid">{img(e.photo, e.photoUpload) && <img src={img(e.photo, e.photoUpload)} alt="" loading="lazy" width={150} height={150} />}</span>
    <span className="card-title">{e.name}</span>
    {e.jobTitle ? <span className="card-meta">{strip(e.jobTitle, 60)}</span> : null}
  </Link>
)

/** Numbered pagination that keeps the old ?page=N addresses (page index starts at 0 as on the old site). */
export const Pagination = ({ base, page, totalPages }: { base: string; page: number; totalPages: number }) => {
  if (totalPages <= 1) return null
  const link = (n: number) => (n <= 1 ? href(base) : `${href(base)}?page=${n - 1}`)
  const nums = [...new Set([1, 2, page - 2, page - 1, page, page + 1, page + 2, totalPages - 1, totalPages].filter((n) => n >= 1 && n <= totalPages))].sort((a, b) => a - b)
  return (
    <nav className="pager" aria-label="Pages">
      {page > 1 && <Link rel="prev" href={link(page - 1)}>‹ Previous</Link>}
      {nums.map((n, i) => (<React.Fragment key={n}>{i > 0 && n - nums[i - 1] > 1 ? <span className="gap">…</span> : null}{n === page ? <strong>{n}</strong> : <Link href={link(n)}>{n}</Link>}</React.Fragment>))}
      {page < totalPages && <Link rel="next" href={link(page + 1)}>Next ›</Link>}
    </nav>
  )
}
