import Link from '@/components/Link'
import React from 'react'
import { topCategories } from '@/lib/data'
import { href } from '@/lib/urls'

export const metadata = { title: 'Page not found' }

/** Shown for addresses that do not exist: a search box and the main ways into the site. */
export default async function NotFound() {
  const groups = await topCategories()
  return (
    <div className="not-found">
      <h1>Sorry, we can&rsquo;t find that page</h1>
      <p>The page may have moved or the address may be mistyped. Try a search, or pick a section below.</p>
      <form className="search" action="/search" role="search">
        <input name="q" type="search" placeholder="Search & learn from 9,000 videos from top experts & parents" aria-label="Search videos" />
        <button type="submit">Search</button>
      </form>
      <h2>Videos by age</h2>
      <div className="tiles">{groups.map((g: any) => <Link key={g.id} href={href(g.path)}>{g.name}</Link>)}</div>
      <h2>More</h2>
      <p className="nf-links"><Link href="/playlists">Top Videos</Link><Link href="/experts">Experts</Link><Link href="/articles">Blog</Link><Link href="/livetv">Live TV</Link><Link href="/top-products">Top Products</Link><Link href="/">Home</Link></p>
    </div>
  )
}
