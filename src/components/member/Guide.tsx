'use client'
import React, { useEffect, useRef, useState } from 'react'
import { call } from './api'

type Turn = { role: 'user' | 'assistant'; content: string; videos?: { title: string; path: string; expert?: string; poster?: string }[] }
type Info = { member: boolean | null; name?: string; plan?: string; on: boolean; allowance?: number; used?: number; paid?: boolean }

/** Turns the guide's answer into safe elements: paragraphs, list items, bold, and links to pages of this site only. */
const render = (text: string) => text.split(/\n+/).filter((l) => l.trim()).map((line, i) => {
  const item = /^\s*(?:[-*•]|\d+[.)])\s+/.test(line)
  const parts: React.ReactNode[] = []
  const re = /\[([^\]]+)\]\((\/[^)\s]*)\)|\*\*([^*]+)\*\*/g
  let last = 0; let m: RegExpExecArray | null
  const body = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
  while ((m = re.exec(body))) {
    if (m.index > last) parts.push(body.slice(last, m.index))
    parts.push(m[1] ? <a key={m.index} href={m[2]}>{m[1]}</a> : <strong key={m.index}>{m[3]}</strong>)
    last = m.index + m[0].length
  }
  if (last < body.length) parts.push(body.slice(last))
  return item ? <li key={i}>{parts}</li> : <p key={i}>{parts}</p>
})

export default function Guide() {
  const [info, setInfo] = useState<Info | null>(null)
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { call('guide').then(setInfo).catch(() => setInfo({ member: null, on: false })) }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [turns, busy])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    const q = text.trim(); if (!q || busy) return
    const next: Turn[] = [...turns, { role: 'user', content: q }]
    setTurns(next); setText(''); setError(''); setBusy(true)
    try {
      const d = await call('chat', { messages: next.map(({ role, content }) => ({ role, content })) })
      setTurns([...next, { role: 'assistant', content: d.reply, videos: d.videos }])
      setInfo((i) => (i ? { ...i, used: d.used, allowance: d.allowance } : i))
    } catch (err) { setError((err as Error).message) }
    setBusy(false)
  }

  if (!info) return <p>Loading…</p>
  if (!info.member) return <p>The guide is for members. <a href="/login?next=/guide">Log in</a> or <a href="/join?next=/guide">create an account</a>.</p>
  if (!info.allowance) return (
    <div className="guide-upsell">
      <p>The Kids in the House guide answers your questions by pointing you to the right videos and experts in our library. It is part of <strong>Premium</strong> ($5 a month) and <strong>Premium+</strong> ($20 a month).</p>
      <p>{info.paid ? <a className="btn-red" href="/account">See the plans</a> : 'Paid plans will be available soon.'}</p>
    </div>
  )
  if (!info.on) return <p>The guide is not switched on yet. Please check back soon.</p>
  const left = Math.max(0, 100 - Math.round(((info.used || 0) / info.allowance) * 100))
  return (
    <div className="guide">
      <div className="guide-log" aria-live="polite">
        {turns.length === 0 && <p className="hint">Ask about anything you are dealing with at home, for example “My 3-year-old will not stay in bed” or “Which experts talk about picky eating?”. The guide suggests videos and experts from this site. It is not a doctor; for anything urgent about a child’s health, call your doctor or your local emergency number.</p>}
        {turns.map((t, i) => (
          <div key={i} className={`guide-turn ${t.role}`}>
            {t.role === 'user' ? <p>{t.content}</p> : render(t.content)}
            {t.videos && t.videos.length > 0 && (
              <div className="guide-videos">{t.videos.map((v) => (
                <a key={v.path} className="card video-card" href={v.path}><span className="thumb">{v.poster && <img src={v.poster} alt="" loading="lazy" width={320} height={180} />}<span className="play" aria-hidden /></span><span className="card-title">{v.title}</span>{v.expert && <span className="card-meta">{v.expert}</span>}</a>
              ))}</div>
            )}
          </div>
        ))}
        {busy && <div className="guide-turn assistant"><p className="hint">Looking through the library…</p></div>}
        <div ref={end} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <form className="guide-form" onSubmit={send}>
        <label className="sr-only" htmlFor="guide-q">Your question</label>
        <textarea id="guide-q" rows={2} maxLength={2000} placeholder="Type your question…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement).requestSubmit() } }} />
        <button type="submit" className="btn-red" disabled={busy || !text.trim()}>Ask</button>
      </form>
      <p className="hint">About {left}% of this month’s chat allowance is left. This conversation is not saved; it is gone when you leave the page.</p>
    </div>
  )
}
