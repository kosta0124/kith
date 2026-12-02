'use client'
import React, { useEffect, useRef, useState } from 'react'
import { report } from './Hit'
import { adTag, loadAd, ping, type Ad } from '@/lib/vast'

type Props = { hls?: string; mp4?: { label: string; src: string }[]; poster?: string; title: string; autoPlay?: boolean; onEnded?: () => void; videoId?: string | null }

/**
 * Visitors may play three different videos; after that the player asks them to create a free account.
 * Counted in this browser only (the page text and transcript stay open to everyone, including search engines).
 * Signed-in members are not limited.
 */
const FREE_VIDEOS = 3
const mayPlay = (videoId?: string | null) => {
  if (!videoId || typeof window === 'undefined') return true
  try {
    if (document.cookie.split(';').some((c) => c.trim() === 'kith_m=1')) return true
    const seen: string[] = JSON.parse(localStorage.getItem('kith-free') || '[]')
    if (seen.includes(String(videoId))) return true
    if (seen.length >= FREE_VIDEOS) return false
    localStorage.setItem('kith-free', JSON.stringify([...seen, String(videoId)]))
  } catch { /* storage switched off: do not block the video */ }
  return true
}

/** Click-to-play player. Plays the MP4 renditions when they are known, otherwise the HLS stream. */
export default function VideoPlayer({ hls, mp4 = [], poster, title, autoPlay, onEnded, videoId }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const [on, setOn] = useState(false)
  const [failed, setFailed] = useState(false)
  const [q, setQ] = useState(0)
  const resume = useRef(0)
  const counted = useRef(false)
  const [wall, setWall] = useState(false)
  const [ad, setAd] = useState<Ad | null>(null)
  const [adTime, setAdTime] = useState(0)
  const adRef = useRef<HTMLVideoElement>(null)
  const fired = useRef(new Set<string>())
  // playlists start the next video without another click
  useEffect(() => { if (autoPlay) start() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => {
    if (!mayPlay(videoId)) { setWall(true); return }
    if (mp4.length) {
      const want = typeof window !== 'undefined' && window.innerWidth < 700 ? 540 : 720
      const i = mp4.findIndex((s) => parseInt(s.label, 10) <= want)
      setQ(i < 0 ? mp4.length - 1 : i)
    }
    // free members see one ad first; if there is none, or it cannot load within four seconds, the video just starts
    const tag = adTag()
    if (tag && !fired.current.has('tried')) {
      fired.current.add('tried')
      Promise.race([loadAd(tag), new Promise<null>((r) => setTimeout(() => r(null), 4000))]).then((a) => (a ? setAd(a) : setOn(true))).catch(() => setOn(true))
    } else setOn(true)
    // one play per video per page view, for the statistics
    if (videoId && !counted.current) { counted.current = true; report({ play: String(videoId) }) }
  }

  const endAd = () => { setAd(null); setOn(true) }

  useEffect(() => {
    const video = ref.current
    if (!on || !video) return
    let player: any
    if (mp4.length) {
      video.src = mp4[q].src
      const t = resume.current
      const seek = () => { if (t > 0) video.currentTime = t }
      video.addEventListener('loadedmetadata', seek, { once: true })
      video.play().catch(() => {})
      return () => video.removeEventListener('loadedmetadata', seek)
    }
    if (!hls) return
    import('hls.js').then(({ default: Hls }) => {
      if (Hls.isSupported()) {
        player = new Hls({ capLevelToPlayerSize: true })
        player.loadSource(hls)
        player.attachMedia(video)
        player.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}))
        player.on(Hls.Events.ERROR, (_e: any, d: any) => d.fatal && setFailed(true))
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = hls
        video.play().catch(() => {})
      } else setFailed(true)
    })
    return () => player?.destroy()
  }, [on, q, hls, mp4])

  return (
    <div className="player-wrap">
      <div className="player">
        {ad ? (
          <div className="player-ad">
            <video ref={adRef} src={ad.media} autoPlay playsInline aria-label="Advertisement"
              onPlay={() => { if (!fired.current.has('impression')) { fired.current.add('impression'); ping(ad.impressions); ping(ad.tracking.start); ping(ad.tracking.creativeView) } }}
              onTimeUpdate={(e) => { const v = e.currentTarget; setAdTime(v.currentTime); const q = v.duration ? v.currentTime / v.duration : 0; for (const [name, at] of [['firstQuartile', 0.25], ['midpoint', 0.5], ['thirdQuartile', 0.75]] as const) if (q >= at && !fired.current.has(name)) { fired.current.add(name); ping(ad.tracking[name]) } }}
              onEnded={() => { ping(ad.tracking.complete); endAd() }}
              onError={() => { ping(ad.errors); endAd() }}
              onClick={() => { if (ad.click) { ping(ad.clickTracking); window.open(ad.click, '_blank', 'noopener'); adRef.current?.pause() } }} />
            <span className="ad-label">Advertisement{ad.click ? ' · click to learn more' : ''}</span>
            {ad.skipAfter !== undefined && (adTime >= ad.skipAfter
              ? <button type="button" className="ad-skip" onClick={() => { ping(ad.tracking.skip); endAd() }}>Skip ad</button>
              : <span className="ad-skip">Skip in {Math.ceil(ad.skipAfter - adTime)}</span>)}
            {adRef.current?.paused && adTime > 0 && <button type="button" className="ad-resume" onClick={() => adRef.current?.play()}>Continue</button>}
          </div>
        ) : wall ? (
          <div className="player-wall" role="dialog" aria-label="Create a free account to keep watching">
            {poster && <img src={poster} alt="" />}
            <div className="player-wall-box">
              <strong>You have watched your {FREE_VIDEOS} free videos</strong>
              <p>Create a free account to keep watching. It takes a minute, and we will suggest videos for your family.</p>
              <p><a className="btn-red" href={`/join?next=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname : '/')}`}>Create my free account</a> <a className="wall-login" href={`/login?next=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname : '/')}`}>Log in</a></p>
            </div>
          </div>
        ) : on ? (
          <video ref={ref} controls playsInline poster={poster} aria-label={title} onError={() => setFailed(true)} onEnded={onEnded} />
        ) : (
          <button type="button" className="player-poster" onClick={start} aria-label={`Play video: ${title}`}>
            {poster && <img src={poster} alt="" />}
            <span className="play big" aria-hidden />
          </button>
        )}
        {failed && <p className="player-error">This video could not be loaded. Please try again later.</p>}
      </div>
      {on && mp4.length > 1 && (
        <label className="quality">Quality{' '}
          <select value={q} onChange={(e) => { resume.current = ref.current?.currentTime || 0; setFailed(false); setQ(Number(e.target.value)) }}>
            {mp4.map((s, i) => <option key={s.label} value={i}>{s.label}</option>)}
          </select>
        </label>
      )}
    </div>
  )
}
