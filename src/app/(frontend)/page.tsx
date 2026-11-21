import Link from 'next/link'
import React from 'react'
import { topCategories, trendingVideos, featuredExperts, latestPosts, list } from '@/lib/data'
import { href, img, SITE, THEME } from '@/lib/urls'
import { VideoGrid, PostList, ExpertCard, JsonLd } from '@/components/ui'

export const revalidate = 600

export default async function Home() {
  const [groups, videos, experts, posts, cartoons] = await Promise.all([topCategories(), trendingVideos(8), featuredExperts(6), latestPosts(6), list('pages', { kind: { equals: 'cartoon' } }, { limit: 1, depth: 0 })])
  const cartoon: any = cartoons.docs[0]
  return (
    <>
      <section className="hero">
        <h1>Search Over 9,000 Parenting Videos</h1>
        <p>Advice from the world&rsquo;s top parenting experts, organised by your child&rsquo;s age.</p>
        <div className="tiles">{groups.map((g: any) => <Link key={g.id} href={href(g.path)}>{g.name}</Link>)}</div>
      </section>
      <h2>Trending Videos</h2><VideoGrid videos={videos} />
      <h2>Featured Experts</h2><div className="experts-grid">{experts.map((e: any) => <ExpertCard key={e.id} e={e} />)}</div>
      <p><Link href="/experts">See all experts ›</Link></p>
      <h2>Happening in The House</h2><PostList posts={posts} />
      <p><Link href="/articles">More from the blog ›</Link></p>
      {cartoon && img(cartoon.image) && (<><h2>Cartoon of the week</h2><p><Link href={href(cartoon.path)}><img src={img(cartoon.image)} alt={cartoon.title} loading="lazy" style={{ maxWidth: 480 }} /></Link></p><p><Link href="/cartoons">More cartoons ›</Link></p></>)}
      <h2>What is Kidsinthehouse?</h2>
      <p>Kids in the House is the world&rsquo;s largest parenting video library, with more than 9,000 short videos from 500 experts and parents covering pregnancy through the teenage years. <Link href="/about-us">Read more ›</Link></p>
      <h2>As seen in</h2>
      <p><Link href="/press"><img src={`${THEME}/images/press/press-logo-block.jpg`} alt="Press coverage of Kids in the House" loading="lazy" /></Link></p>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Kids in the House', url: SITE, potentialAction: { '@type': 'SearchAction', target: `${SITE}/search?q={search_term_string}`, 'query-input': 'required name=search_term_string' } }} />
    </>
  )
}
