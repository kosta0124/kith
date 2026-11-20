import Link from 'next/link'
import React from 'react'
import { topCategories } from '@/lib/data'
import { href } from '@/lib/urls'

const primary = [['Home', '/'], ['Top Videos', '/playlists'], ['Experts', '/experts'], ['Blogs', '/articles'], ['Live TV', '/livetv'], ['Top Products', '/top-products']]

export async function Header() {
  const groups = await topCategories()
  return (
    <header className="site-header">
      <div className="wrap head-top">
        <Link href="/" className="logo" aria-label="Kids in the House home">
          <span className="logo-word">kidsinthehouse</span>
          <span className="logo-tag">THE ULTIMATE PARENTING RESOURCE</span>
        </Link>
        <form className="search" action="/search" role="search">
          <input name="q" type="search" placeholder="Search & learn from 9,000 videos from top experts & parents" aria-label="Search videos" />
          <button type="submit">SEARCH</button>
        </form>
        <nav className="util" aria-label="Site"><Link href="/about-us">About Us</Link></nav>
      </div>
      <nav className="wrap tabs" aria-label="Main">
        {primary.map(([t, u]) => <Link key={u} href={u}>{t}</Link>)}
      </nav>
      <nav className="wrap ages" aria-label="Age groups">
        {groups.map((g: any) => (
          <div className="age" key={g.id}>
            <Link href={href(g.path)}>{g.name}<span className="dd" aria-hidden /></Link>
            {g.topics.length > 0 && (
              <div className="menu">{g.topics.map((t: any) => <Link key={t.id} href={href(t.path)}>{t.name}</Link>)}</div>
            )}
          </div>
        ))}
      </nav>
    </header>
  )
}

const expertCats = [['A-Z', '/experts/glossary'], ['Educators', '/experts/educators'], ['Law & Money', '/experts/law-money'], ['Medical', '/experts/medical'], ['Other Specialties', '/experts/other-specialties'], ['Parents', '/experts/parents'], ['Safety & Security', '/experts/safety-security'], ['Special Needs', '/experts/special-needs'], ['Therapists', '/experts/therapists']]

export async function Footer() {
  const groups = await topCategories()
  return (
    <footer className="site-footer">
      <div className="wrap">
        <h2>Parental Guidance and Parenting Tips</h2>
        <div className="foot-cols">
          <div><h3>Kids in the House</h3>{[['About Us', '/about-us'], ['Press', '/press'], ['Privacy Policy', '/privacy-policy'], ['Support', '/support'], ['Terms of Use', '/terms-use'], ['Affiliate Program', '/affiliate-program'], ['Site Maps', '/sitemaps']].map(([t, u]) => <Link key={u} href={u}>{t}</Link>)}</div>
          <div><h3>Quick links</h3>{[['Home', '/'], ['Live TV', '/livetv'], ['Top Products', '/top-products'], ['Blog', '/articles'], ['Playlists', '/playlists']].map(([t, u]) => <Link key={u} href={u}>{t}</Link>)}</div>
          <div><h3>Videos by Category</h3>{groups.map((g: any) => <Link key={g.id} href={href(g.path)}>{g.name.toLowerCase().replace(/\b\w/g, (m: string) => m.toUpperCase())}</Link>)}</div>
          <div><h3>Videos by Expert</h3>{expertCats.map(([t, u]) => <Link key={u} href={u}>{t}</Link>)}</div>
          <div><h3>Follow us</h3>{[['Facebook', 'https://www.facebook.com/kidsinthehouse'], ['Twitter', 'https://twitter.com/kidsinthehouse'], ['Pinterest', 'https://www.pinterest.com/kidsinthehouse/'], ['YouTube', 'https://www.youtube.com/kidsinthehousetv']].map(([t, u]) => <a key={u} href={u} rel="noopener" target="_blank">{t}</a>)}</div>
        </div>
        <p className="copy">©{new Date().getFullYear()} kidsinthehouse.com. 310-899-6026 All Rights Reserved</p>
      </div>
    </footer>
  )
}
