'use client'
import React, { useEffect, useRef, useState } from 'react'

/** HLS player: native on Safari/iOS, hls.js elsewhere. Loads nothing until the visitor presses play. */
export default function VideoPlayer({ src, poster, title, autoPlay = false }: { src: string; poster?: string; title: string; autoPlay?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [on, setOn] = useState(autoPlay)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!on || !ref.current) return
    const video = ref.current
    let hls: any
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src
      video.play().catch(() => {})
    } else {
      import('hls.js').then(({ default: Hls }) => {
        if (!Hls.isSupported()) return setFailed(true)
        hls = new Hls({ capLevelToPlayerSize: true })
        hls.loadSource(src)
        hls.attachMedia(video)
        hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}))
        hls.on(Hls.Events.ERROR, (_e: any, d: any) => d.fatal && setFailed(true))
      })
    }
    return () => hls?.destroy()
  }, [on, src])
  return (
    <div className="player">
      {on ? (
        <video ref={ref} controls playsInline poster={poster} aria-label={title} />
      ) : (
        <button type="button" className="player-poster" onClick={() => setOn(true)} aria-label={`Play video: ${title}`}>
          {poster && <img src={poster} alt="" />}
          <span className="play big" aria-hidden />
        </button>
      )}
      {failed && <p className="player-error">This video could not be loaded. Please try again later.</p>}
    </div>
  )
}
