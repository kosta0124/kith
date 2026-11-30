'use client'
import React, { useState } from 'react'

/** Disqus comments, loaded only when the visitor asks for them so pages stay light. */
export default function Comments({ identifier, url, title }: { identifier: string; url: string; title: string }) {
  const [on, setOn] = useState(false)
  const shortname = process.env.NEXT_PUBLIC_DISQUS_SHORTNAME || 'kidsinthehouse'
  if (!shortname) return null
  const load = () => {
    setOn(true)
    ;(window as any).disqus_config = function (this: any) { this.page.identifier = identifier; this.page.url = url; this.page.title = title }
    const s = document.createElement('script')
    s.src = `https://${shortname}.disqus.com/embed.js`
    s.setAttribute('data-timestamp', String(Date.now()))
    document.body.appendChild(s)
  }
  return (
    <section className="comments">
      <h2>Comments</h2>
      {!on && <button type="button" className="btn" onClick={load}>Show comments</button>}
      <div id="disqus_thread" />
    </section>
  )
}
