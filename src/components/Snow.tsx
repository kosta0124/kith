'use client'
/**
 * Seasonal snowfall: CSS-only flakes (no canvas), moved with `translate` / `rotate` so the browser's compositor
 * animates them without re-laying out the page.
 *
 * When it shows: 1 December to 6 January by the visitor's own date, unless NEXT_PUBLIC_SNOW is "on" (always) or
 * "off" (never). Never for visitors whose device asks for less motion. Visitors can switch it off with the small
 * button (remembered in this browser). It fades out while a video plays and comes back when the video stops.
 * Flakes are made in the browser after the page loads, so pages stay cacheable and the HTML stays small.
 */
import { useEffect, useState } from 'react'

const SETTING = process.env.NEXT_PUBLIC_SNOW // 'on' | 'off' | unset = season
const KEY = 'kith-snow'

const inSeason = (d = new Date()) => (d.getMonth() === 11) || (d.getMonth() === 0 && d.getDate() <= 6)
const rand = (a: number, b: number) => a + Math.random() * (b - a)

type Flake = { style: React.CSSProperties; crystal: boolean }

function makeFlakes(): Flake[] {
  const w = window.innerWidth
  const count = w < 600 ? 60 : w < 1100 ? 110 : 170
  return Array.from({ length: count }, () => {
    const crystal = Math.random() < 0.12
    // depth: far flakes are small, dim and slow; near ones bigger, brighter and quicker
    const depth = Math.random()
    const size = crystal ? rand(11, 18) : 2.5 + depth * 6.5
    const fall = crystal ? rand(14, 22) : 24 - depth * 14 + rand(-2, 2)
    return {
      crystal,
      style: {
        '--x': `${rand(-2, 100).toFixed(2)}vw`,
        '--size': `${size.toFixed(1)}px`,
        '--alpha': (crystal ? rand(0.7, 0.95) : 0.35 + depth * 0.6).toFixed(2),
        '--fall': `${fall.toFixed(1)}s`,
        '--delay': `${(-Math.random() * fall).toFixed(1)}s`,
        '--sway': `${rand(2.5, 6).toFixed(1)}s`,
        '--sway-delay': `${(-Math.random() * 6).toFixed(1)}s`,
        '--drift': `${rand(10, 45).toFixed(0)}px`,
        '--spin': `${rand(6, 14).toFixed(1)}s`,
      } as React.CSSProperties,
    }
  })
}

export default function Snow() {
  const [season, setSeason] = useState(false)
  const [on, setOn] = useState(false)
  const [flakes, setFlakes] = useState<Flake[]>([])
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (SETTING === 'off') return
    if (SETTING !== 'on' && !inSeason()) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let stored: string | null = null
    try { stored = localStorage.getItem(KEY) } catch {}
    setSeason(true)
    setOn(stored !== 'off')
  }, [])

  useEffect(() => { if (on && !flakes.length) setFlakes(makeFlakes()) }, [on, flakes.length])

  // fade out while any video plays
  useEffect(() => {
    if (!on) return
    const update = () => setPaused(Array.from(document.querySelectorAll('video')).some((v) => !v.paused && !v.ended))
    for (const ev of ['play', 'playing', 'pause', 'ended']) document.addEventListener(ev, update, true)
    return () => { for (const ev of ['play', 'playing', 'pause', 'ended']) document.removeEventListener(ev, update, true) }
  }, [on])

  if (!season) return null
  const toggle = () => { const next = !on; setOn(next); try { localStorage.setItem(KEY, next ? 'on' : 'off') } catch {} }

  return (
    <>
      {on && (
        <div className={`snow${paused ? ' is-paused' : ''}`} aria-hidden="true">
          {flakes.map((f, i) => <div key={i} className={`snow__flake${f.crystal ? ' crystal' : ''}`} style={f.style}><i /></div>)}
        </div>
      )}
      <button type="button" className="snow-toggle" onClick={toggle} aria-pressed={on} title={on ? 'Stop the snow' : 'Let it snow'}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 2v20M4.2 6.5l15.6 11M4.2 17.5l15.6-11M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {on ? 'Snow off' : 'Snow on'}
      </button>
    </>
  )
}
