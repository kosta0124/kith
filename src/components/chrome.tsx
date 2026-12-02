import MemberNav from './member/MemberNav'
import Link from '@/components/Link'
import React from 'react'
import { topCategories, expertTree } from '@/lib/data'
import { href, THEME } from '@/lib/urls'
import Tabs from './Tabs'

const primary = [['Home', '/'], ['Top Videos', '/playlists'], ['Experts', '/experts'], ['Live TV', '/livetv'], ['Blogs', '/articles'], ['Premium', '/premium'], ['Top Products', '/top-products']]

export async function Header() {
  const [groups, experts] = await Promise.all([topCategories(), expertTree()])
  return (
    <header className="site-header">
      <input type="checkbox" id="nav-toggle" className="nav-toggle" aria-label="Show or hide the menu" />
      <div className="wrap head-top">
        <Link href="/" className="logo" aria-label="Kids in the House home">
          <img src={`${THEME}/images/kith_logo.png`} alt="Kids in the House: the ultimate parenting resource" width={237} height={50} />
        </Link>
        <form className="search" action="/search" role="search">
          <input name="q" type="search" placeholder="Search & learn from 9,000 videos from top experts & parents" aria-label="Search videos" />
          <button type="submit">SEARCH</button>
        </form>
        <nav className="util" aria-label="Site"><Link href="/about-us">About Us</Link><Link href="/support">Support</Link><MemberNav /></nav>
        <label htmlFor="nav-toggle" className="nav-button"><span aria-hidden /><span aria-hidden /><span aria-hidden /><b>Menu</b></label>
      </div>
      <Tabs items={primary} />
      <nav className="wrap ages" aria-label="Age groups">
        {groups.map((g: any) => (
          <div className="age" key={g.id}>
            <Link href={href(g.path)}>{g.name}</Link>
            {g.topics.length > 0 && (
              <div className="menu">{g.topics.map((t: any) => <Link key={t.id} href={href(t.path)}>{t.name}</Link>)}</div>
            )}
          </div>
        ))}
      </nav>
      <nav className="wrap ages experts-nav" aria-label="Expert categories">
        <div className="age"><Link href="/experts/glossary">A-Z</Link></div>
        {['Medical', 'Therapists', 'Parents', 'Law & Money', 'Safety & Security', 'Educators', 'Special Needs', 'Other Specialties'].map((n) => experts.find((x: any) => x.name === n)).filter(Boolean).map((g: any) => (
          <div className="age" key={g.id}>
            <Link href={href(g.path)}>{g.name}</Link>
            {g.children.length > 0 && <div className="menu">{g.children.map((t: any) => <Link key={t.id} href={href(t.path)}>{t.name}</Link>)}</div>}
          </div>
        ))}
      </nav>
    </header>
  )
}

const expertCats = [['A-Z', '/experts/glossary'], ['Educators', '/experts/educators'], ['Law & Money', '/experts/law-money'], ['Medical', '/experts/medical'], ['Other Specialties', '/experts/other-specialties'], ['Parents', '/experts/parents'], ['Safety & Security', '/experts/safety-security'], ['Special Needs', '/experts/special-needs'], ['Therapists', '/experts/therapists']]

const footLinks = [['About Us', '/about-us'], ['Press', '/press'], ['Privacy Policy', '/privacy-policy'], ['Support', '/support'], ['Terms of Use', '/terms-use'], ['Affiliate Program', '/affiliate-program'], ['Site Maps', '/sitemaps']]
const social = [['Facebook', 'https://www.facebook.com/kidsinthehouse', 'facebook'], ['Twitter', 'https://twitter.com/kidsinthehouse', 'twitter'], ['Pinterest', 'https://www.pinterest.com/kidsinthehouse/', 'pinterest'], ['YouTube', 'https://www.youtube.com/kidsinthehousetv', 'youtube']]

export async function Footer() {
  const groups = await topCategories()
  return (
    <footer className="site-footer">
      <nav className="wrap foot-browse" aria-label="Browse videos">
        <span><strong>Videos by age:</strong> {groups.map((g: any) => <Link key={g.id} href={href(g.path)}>{g.name.toLowerCase().replace(/\b\w/g, (m: string) => m.toUpperCase())}</Link>)}</span>
        <span><strong>Experts:</strong> {expertCats.map(([t, u]) => <Link key={u} href={u}>{t}</Link>)}</span>
      </nav>
      <div className="foot">
        <p className="foot-tag">Parental Guidance and Parenting Tips.</p>
        <div className="foot-left">
          <span>©{new Date().getFullYear()} kidsinthehouse.com. 310–899-6026 All Rights Reserved</span>
          <nav aria-label="Footer">{footLinks.map(([t, u]) => <Link key={u} href={u}>{t}</Link>)}</nav>
        </div>
        <div className="foot-right">Follow us:{social.map(([t, u, i]) => <a key={u} href={u} rel="noopener" target="_blank" aria-label={t} className="socialicon" style={{ backgroundImage: `url(${THEME}/images/socialmedia/${i}-wht.png)` }} />)}</div>
      </div>
    </footer>
  )
}
