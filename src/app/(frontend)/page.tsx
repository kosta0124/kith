import Link from 'next/link'
import React from 'react'
import { trendingVideos, featuredExperts, latestPosts, list } from '@/lib/data'
import { href, img, strip, SITE, THEME, LEGACY_FILES } from '@/lib/urls'
import { VideoGrid, JsonLd } from '@/components/ui'

export const revalidate = 600

const SIZZLE = 'https://content.jwplatform.com/videos/44f0v9MW-9qQYkhQE.mp4'

export default async function Home() {
  const [videos, experts, posts, cartoons] = await Promise.all([trendingVideos(8), featuredExperts(4), latestPosts(6), list('pages', { kind: { equals: 'cartoon' } }, { limit: 1, depth: 0 })])
  const cartoon: any = cartoons.docs[0]
  return (
    <div className="home">
      <section className="home-hero">
        <img src={`${THEME}/images/homepages/baby-using-computer.jpg`} alt="" width={307} height={246} />
        <div>
          <h1><span className="black">Search Over 9,000 Parenting Videos<br />From Pregnancy to College</span><span className="red">Learn From Over 450 Experts &amp; Parents</span></h1>
          <form className="search" action="/search" role="search">
            <input name="q" type="search" placeholder="Search & learn from 9,000 videos from top experts & parents" aria-label="Search videos" />
            <button type="submit">Search</button>
          </form>
        </div>
      </section>

      <section>
        <h2 className="block-title">Trending Videos</h2>
        <div className="home-tiles">
          <video controls preload="none" poster={`${LEGACY_FILES}/slider/baby_house6.jpg`} src={SIZZLE} aria-label="Kids in the House sizzle reel" />
          <Link href="/livetv"><img src={`${LEGACY_FILES}/slider/live-tv.jpg`} alt="Check out what's happening on Kids in the House Live TV" width={444} height={264} loading="lazy" /></Link>
        </div>
        <VideoGrid videos={videos} />
      </section>

      <section className="home-experts">
        <h2 className="block-title"><Link href="/experts">Featured Experts</Link></h2>
        <div className="home-experts-row">
          {experts.map((e: any) => (
            <Link key={e.id} href={href(e.path)}>
              {img(e.photo, e.photoUpload) && <img src={img(e.photo, e.photoUpload)} alt="" width={228} height={228} loading="lazy" />}
              <strong>{e.name}</strong>
              {e.jobTitle ? <span>{strip(e.jobTitle, 90)}</span> : null}
            </Link>
          ))}
        </div>
      </section>

      <div className="home-cols">
        <section className="happening">
          <h2 className="block-title"><Link href="/articles">Happening in The House</Link></h2>
          {posts.map((p: any) => (
            <article key={p.id}>
              {img(p.image, p.imageUpload) && <Link href={href(p.path)} tabIndex={-1} aria-hidden><img src={img(p.image, p.imageUpload)} alt="" width={172} height={134} loading="lazy" /></Link>}
              <div>
                <h3><Link href={href(p.path)}>{p.title}</Link></h3>
                <p>{strip(p.seo?.description || p.summary, 260)} <Link href={href(p.path)}>Read more</Link></p>
              </div>
            </article>
          ))}
          <p className="more"><Link href="/articles">More from the blog ›</Link></p>
          <img className="ambassadors" src={`${THEME}/images/homepages/ambassadors.jpg`} alt="Meet our ambassadors" width={563} height={179} loading="lazy" />
          <form className="newsletter" action="https://kidsinthehouse.us3.list-manage.com/subscribe/post?u=3bae18dd383e9eeee1cd5c630&amp;id=0d844cdf9e" method="post" target="_blank">
            <label htmlFor="mce-EMAIL"><strong>FREE Ten Tips for<br />Raising a Happy Child</strong>Enter your email to download &amp;<br />subscribe to our newsletter</label>
            <div className="nl-row"><input type="email" name="EMAIL" id="mce-EMAIL" placeholder="email address" required /><button type="submit" aria-label="Get download" /></div>
            <div style={{ position: 'absolute', left: -5000 }} aria-hidden><input type="text" name="b_3bae18dd383e9eeee1cd5c630_0d844cdf9e" tabIndex={-1} defaultValue="" /></div>
          </form>
        </div>
      </section>

      <section>
        <h2 className="block-title">Trending Videos</h2>
        <div className="home-tiles">
          <video controls preload="none" poster={`${LEGACY_FILES}/slider/baby_house6.jpg`} src={SIZZLE} aria-label="Kids in the House sizzle reel" />
          <Link href="/livetv"><img src={`${LEGACY_FILES}/slider/live-tv.jpg`} alt="Check out what's happening on Kids in the House Live TV" width={444} height={264} loading="lazy" /></Link>
        </div>
        <VideoGrid videos={videos} />
      </section>

      <section className="home-experts">
        <h2 className="block-title"><Link href="/experts">Featured Experts</Link></h2>
        <div className="home-experts-row">
          {experts.map((e: any) => (
            <Link key={e.id} href={href(e.path)}>
              {img(e.photo, e.photoUpload) && <img src={img(e.photo, e.photoUpload)} alt="" width={228} height={228} loading="lazy" />}
              <strong>{e.name}</strong>
              {e.jobTitle ? <span>{strip(e.jobTitle, 90)}</span> : null}
            </Link>
          ))}
        </div>
      </section>

      <div className="home-cols">
        <section className="happening">
          <h2 className="block-title"><Link href="/articles">Happening in The House</Link></h2>
          {posts.map((p: any) => (
            <article key={p.id}>
              {img(p.image, p.imageUpload) && <Link href={href(p.path)} tabIndex={-1} aria-hidden><img src={img(p.image, p.imageUpload)} alt="" width={172} height={134} loading="lazy" /></Link>}
              <div>
                <h3><Link href={href(p.path)}>{p.title}</Link></h3>
                <p>{strip(p.seo?.description || p.summary, 260)} <Link href={href(p.path)}>Read more</Link></p>
              </div>
            </article>
          ))}
          <p className="more"><Link href="/articles">More from the blog ›</Link></p>
          <img className="ambassadors" src={`${THEME}/images/homepages/ambassadors.jpg`} alt="Meet our ambassadors" width={563} height={179} loading="lazy" />
          <form className="newsletter" action="https://kidsinthehouse.us3.list-manage.com/subscribe/post?u=3bae18dd383e9eeee1cd5c630&amp;id=0d844cdf9e" method="post" target="_blank">
            <label htmlFor="mce-EMAIL"><strong>FREE Ten Tips for<br />Raising a Happy Child</strong>Enter your email to download &amp;<br />subscribe to our newsletter</label>
            <input type="email" name="EMAIL" id="mce-EMAIL" placeholder="email address" required />
            <div style={{ position: 'absolute', left: -5000 }} aria-hidden><input type="text" name="b_3bae18dd383e9eeee1cd5c630_0d844cdf9e" tabIndex={-1} defaultValue="" /></div>
            <button type="submit" aria-label="Get download" />
          </form>
        </section>
        <aside>
          {cartoon && img(cartoon.image) && (
            <div className="cartoon-week">
              <Link href="/cartoons"><img src={`${THEME}/images/cartoon-week-title-block.jpg`} alt="Kidsinthehouse.com cartoon of the week" width={239} height={66} /></Link>
              <Link href="/cartoons"><img src={img(cartoon.image)} alt={cartoon.title} width={228} loading="lazy" /></Link>
            </div>
          )}
          <Link href="/support" className="ask"><img src={`${THEME}/images/ask-questions.jpg`} alt="Click to get help with any parenting question" width={296} height={87} loading="lazy" /></Link>
        </aside>
      </div>

      <section className="about">
        <img className="about-banner" src={`${THEME}/images/about_banner.png`} alt="Inspire. Educate. Entertain." width={1020} height={153} loading="lazy" />
        <div className="about-main">
          <div className="about-text">
            <h2>What is Kidsinthehouse?</h2>
            <Link href="/about-us"><img src={`${THEME}/images/about-us-read-more.png`} alt="Read about us here" width={241} height={47} loading="lazy" /></Link>
            <Link href="/about-us"><img src={`${THEME}/images/about-us-ceo-leana.png`} alt="About CEO Leana Greene" width={245} height={104} loading="lazy" /></Link>
          </div>
          <iframe title="Kids in the House" width={560} height={315} src="https://www.youtube-nocookie.com/embed/KkDevPT9Uf4" loading="lazy" allowFullScreen />
        </div>
        <p className="about-seo">Kids in the House is the world&rsquo;s largest parenting video library, with more than 9,000 short videos from 500 experts and parents covering pregnancy through the teenage years.</p>
        <div className="press-row">
          <Link href="/press"><img src={`${THEME}/images/press/press-logo-block.jpg`} alt="Press coverage of Kids in the House" width={602} height={117} loading="lazy" /></Link>
          <Link href="/press"><img src={`${THEME}/images/press-page-red-rect-link.jpg`} alt="See our press page" width={329} height={127} loading="lazy" /></Link>
        </div>
      </section>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Kids in the House', url: SITE, potentialAction: { '@type': 'SearchAction', target: `${SITE}/search?q={search_term_string}`, 'query-input': 'required name=search_term_string' } }} />
    </div>
  )
}
