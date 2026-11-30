'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React from 'react'

/** Main tabs; the one for the current section is drawn in red, as on the old site. */
export default function Tabs({ items }: { items: string[][] }) {
  const p = usePathname() || '/'
  const on = (u: string) =>
    u === '/' ? p === '/' : p === u || p.startsWith(u + '/') || (u === '/experts' && p.startsWith('/expert/')) || (u === '/articles' && p.startsWith('/blogs/')) || (u === '/playlists' && p.startsWith('/playlist/'))
  return (
    <nav className="wrap tabs" aria-label="Main">
      {items.map(([t, u]) => <Link key={u} href={u} className={on(u) ? 'active' : undefined} aria-current={on(u) ? 'page' : undefined}>{t}</Link>)}
    </nav>
  )
}
