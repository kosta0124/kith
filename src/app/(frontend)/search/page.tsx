import React from 'react'
import Link from '@/components/Link'
import { searchPage } from '@/lib/data'
import { href, img, poster, strip, fmtDate } from '@/lib/urls'
import { byline } from '@/components/ui'

export const metadata = { title: 'Search', robots: { index: false } }

type Params = { q?: string; type?: string; page?: string }

export default async function Search({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams
  const q = (sp.q || '').slice(0, 100).trim()
  const type = sp.type === 'videos' || sp.type === 'articles' ? sp.type : 'all'
  const page = Math.min(500, Math.max(1, parseInt(sp.page || '1', 10) || 1))
  const r = await searchPage(q, type, page)
  const url = (t: string, n = 1) => `/search?q=${encodeURIComponent(q)}${t !== 'all' ? `&type=${t}` : ''}${n > 1 ? `&page=${n}` : ''}`
  const pages = [...new Set([1, 2, page - 2, page - 1, page, page + 1, page + 2, r.totalPages - 1, r.totalPages].filter((n) => n >= 1 && n <= r.totalPages))].sort((a, b) => a - b)
  return (
    <div className="search-page">
      <div>
        <h1>{q ? <>Parenting Resources on &ldquo;{q}&rdquo;</> : 'Search'}</h1>
        {q.length < 2 ? <p className="notice">Type at least two letters in the search box above.</p> : (
          <>
            <p className="search-count">About {r.total.toLocaleString('en-US')} results</p>
            <nav className="search-tabs" aria-label="Kind of result">
              <Link href={url('all')} className={type === 'all' ? 'on' : undefined}>All</Link>
              <Link href={url('videos')} className={type === 'videos' ? 'on' : undefined}>Videos ({r.videos.toLocaleString('en-US')})</Link>
              <Link href={url('articles')} className={type === 'articles' ? 'on' : undefined}>Articles ({r.articles.toLocaleString('en-US')})</Link>
            </nav>
            {r.rows.length === 0 && <p className="notice">Nothing matched. Try fewer or different words.</p>}
            <div className="video-rows search-rows">
              {r.rows.map(({ kind, doc: d }: any) => kind === 'video' ? (
                <article key={`v${d.id}`}>
                  <Link href={href(d.path)} className="thumb" tabIndex={-1} aria-hidden>{poster(d) && <img src={poster(d)} alt="" loading="lazy" width={160} height={90} />}<span className="play" aria-hidden /></Link>
                  <div>
                    <h2><Link href={href(d.path)}>{d.title}</Link></h2>
                    {d.expert && typeof d.expert === 'object' ? <p className="who"><Link href={href(d.expert.path)}>{d.expert.name}</Link>{d.expert.jobTitle ? <>, {strip(d.expert.jobTitle, 80)}</> : null}</p> : null}
                    {d.seo?.description ? <p>{strip(d.seo.description, 170)} <Link href={href(d.path)}>more</Link></p> : null}
                  </div>
                </article>
              ) : (
                <article key={`p${d.id}`}>
                  <Link href={href(d.path)} className="thumb article-thumb" tabIndex={-1} aria-hidden>{img(d.image, d.imageUpload) && <img src={img(d.image, d.imageUpload)} alt="" loading="lazy" width={160} height={90} />}</Link>
                  <div>
                    <h2><Link href={href(d.path)}>{d.title}</Link></h2>
                    <p className="who">Article{byline(d) ? ` by ${byline(d)}` : ''}{d.publishedAt ? ` · ${fmtDate(d.publishedAt)}` : ''}</p>
                    <p>{strip(d.seo?.description || d.summary || d.excerpt, 170)} <Link href={href(d.path)}>more</Link></p>
                  </div>
                </article>
              ))}
            </div>
            {r.totalPages > 1 && (
              <nav className="pager" aria-label="Pages">
                {page > 1 && <Link href={url(type, page - 1)}>‹ previous</Link>}
                {pages.map((n) => (n === page ? <strong key={n}>{n}</strong> : <Link key={n} href={url(type, n)}>{n}</Link>))}
                {page < r.totalPages && <Link href={url(type, page + 1)}>next ›</Link>}
              </nav>
            )}
          </>
        )}
      </div>
      {r.experts.length > 0 && (
        <aside>
          <h3>Experts</h3>
          <div className="search-experts">
            {r.experts.map((e: any) => (
              <Link key={e.id} href={href(e.path)} className="polaroid-card">
                {img(e.photo, e.photoUpload) ? <img src={img(e.photo, e.photoUpload)} alt="" width={130} height={130} loading="lazy" /> : <span className="no-photo" />}
                <strong>{e.shortName || e.name}</strong>
                {e.jobTitle ? <span>{strip(e.jobTitle, 44)}</span> : null}
              </Link>
            ))}
          </div>
        </aside>
      )}
    </div>
  )
}
