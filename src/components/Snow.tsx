'use client'
/**
 * Seasonal snowfall: CSS-only flakes (no canvas), moved with `translate` / `rotate` so the browser's compositor
 * animates them without re-laying out the page.
 *
 * When it shows: 1 December to 6 January by the visitor's own date, unless NEXT_PUBLIC_SNOW is "on" (always) or
 * "off" (never). Never for visitors whose device asks for less motion. Visitors can switch it off with the small
 * button (remembered in this browser).
 * Idle snow: it only falls after IDLE_MS without mouse, keyboard, scroll or touch, and fades away at the next movement.
 * It also stays away while a video plays. While hidden the animations are paused, so it costs nothing.
 * Flakes are made in the browser the first time it shows, so pages stay cacheable and the HTML stays small.
 */
import { useEffect, useState } from 'react'

const SETTING = process.env.NEXT_PUBLIC_SNOW // 'on' | 'off' | unset = season
const KEY = 'kith-snow'
const IDLE_MS = 15000
const ACTIVITY = ['mousemove', 'mousedown', 'pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart'] as const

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
  const [idle, setIdle] = useState(false)

  useEffect(() => {
    if (SETTING === 'off') return
    if (SETTING !== 'on' && !inSeason()) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let stored: string | null = null
    try { stored = localStorage.getItem(KEY) } catch {}
    setSeason(true)
    setOn(stored !== 'off')
  }, [])

  useEffect(() => { if (on && idle && !flakes.length) setFlakes(makeFlakes()) }, [on, idle, flakes.length])

  // idle detection: any activity hides the snow and restarts the 15-second wait
  useEffect(() => {
    if (!on) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = 0
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => setIdle(true), IDLE_MS) }
    const active = () => {
      const now = Date.now()
      if (now - last < 200) return // mousemove fires constantly: react at most 5 times a second
      last = now
      setIdle(false)
      wait()
    }
    for (const ev of ACTIVITY) window.addEventListener(ev, active, { passive: true, capture: true })
    wait()
    return () => { clearTimeout(timer); for (const ev of ACTIVITY) window.removeEventListener(ev, active, { capture: true }) }
  }, [on])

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
      {on && flakes.length > 0 && (
        <div className={`snow${paused || !idle ? ' is-paused' : ''}`} aria-hidden="true">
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
