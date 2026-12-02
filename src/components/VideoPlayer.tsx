'use client'
import React, { useEffect, useRef, useState } from 'react'
import { report } from './Hit'

type Props = { hls?: string; mp4?: { label: string; src: string }[]; poster?: string; title: string; autoPlay?: boolean; onEnded?: () => void; videoId?: string | null }

/** Click-to-play player. Plays the MP4 renditions when they are known, otherwise the HLS stream. */
export default function VideoPlayer({ hls, mp4 = [], poster, title, autoPlay, onEnded, videoId }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const [on, setOn] = useState(false)
  const [failed, setFailed] = useState(false)
  const [q, setQ] = useState(0)
  const resume = useRef(0)
  const counted = useRef(false)
  // playlists start the next video without another click
  useEffect(() => { if (autoPlay) start() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => {
    if (mp4.length) {
      const want = typeof window !== 'undefined' && window.innerWidth < 700 ? 540 : 720
      const i = mp4.findIndex((s) => parseInt(s.label, 10) <= want)
      setQ(i < 0 ? mp4.length - 1 : i)
    }
    setOn(true)
    // one play per video per page view, for the statistics
    if (videoId && !counted.current) { counted.current = true; report({ play: String(videoId) }) }
  }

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
        {on ? (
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
