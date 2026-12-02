'use client'
import Link from '@/components/Link'
import React, { useEffect, useRef, useState } from 'react'
import VideoPlayer from './VideoPlayer'

export type PlaylistItem = { id: number; videoId: string; title: string; path: string; poster?: string; expert?: string; expertPath?: string; text?: string }
type Files = { hls: string; mp4: { label: string; src: string }[] }

/** Player with the playlist beside it: click a video to play it here; the next one starts when one ends. */
export default function PlaylistPlayer({ items, first }: { items: PlaylistItem[]; first: Files | null }) {
  const [i, setI] = useState(0)
  const [files, setFiles] = useState<Record<string, Files | null>>(first && items[0] ? { [items[0].videoId]: first } : {})
  const started = useRef(false)
  const cur = items[i]

  useEffect(() => {
    if (!cur || files[cur.videoId] !== undefined) return
    let live = true
    fetch(`/video-files/${cur.videoId}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((f) => { if (live) setFiles((m) => ({ ...m, [cur.videoId]: f })) })
    return () => { live = false }
  }, [cur, files])

  if (!cur) return null
  const f = files[cur.videoId]
  const pick = (n: number) => { started.current = true; setI(n) }
  return (
    <div className="pl-player">
      <div className="pl-main">
        {f ? (
          <VideoPlayer key={cur.videoId} videoId={cur.videoId} hls={f.hls} mp4={f.mp4} poster={cur.poster} title={cur.title} autoPlay={started.current} onEnded={() => i < items.length - 1 && pick(i + 1)} />
        ) : (
          <div className="player-wrap"><div className="player">{cur.poster && <img src={cur.poster} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />}</div></div>
        )}
        <h2 className="pl-now"><Link href={`/${cur.path}`}>{cur.title}</Link></h2>
        <p className="pl-meta">{cur.expert && (cur.expertPath ? <Link href={`/${cur.expertPath}`}>{cur.expert}</Link> : cur.expert)}{cur.expert ? ' · ' : ''}Video {i + 1} of {items.length} · <Link href={`/${cur.path}`}>Transcript and details</Link></p>
      </div>
      <ol className="pl-list" aria-label="Videos in this playlist">
        {items.map((v, n) => (
          <li key={v.id} className={n === i ? 'active' : undefined}>
            <button type="button" onClick={() => pick(n)} aria-current={n === i ? 'true' : undefined}>
              {v.poster && <img src={v.poster} alt="" width={96} height={54} loading="lazy" />}
              <strong>{v.title}</strong>
              {v.text && <span>{v.text}</span>}
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
