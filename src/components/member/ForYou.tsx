'use client'
import React, { useEffect, useState } from 'react'
import { call, signedIn } from './api'

type Card = { id: number; title: string; path: string; poster?: string; duration?: string; expert?: string; job?: string }
type Row = { title: string; link?: string; videos: Card[] }

/** The signed-in member's part of the home page: rows of videos picked for them. Visitors see nothing here. */
export default function ForYou() {
  const [data, setData] = useState<{ name: string; rows: Row[] } | null>(null)
  useEffect(() => { if (signedIn()) call('home').then((d) => d.member && setData(d)).catch(() => {}) }, [])
  if (!data || !data.rows.length) return null
  return (
    <section className="for-you" aria-label="Videos picked for you">
      <h2 className="block-title">Welcome back, {data.name.split(' ')[0]}. Picked for you</h2>
      {data.rows.map((r) => (
        <div className="for-you-row" key={r.title}>
          <h3>{r.title}{r.link && <a className="see-all" href={r.link}>See all</a>}</h3>
          <div className="grid videos">
            {r.videos.map((v) => (
              <a className="card video-card" key={v.id} href={`/${v.path}`}>
                <span className="thumb">
                  {v.poster && <img src={v.poster} alt="" loading="lazy" width={320} height={180} />}
                  <span className="play" aria-hidden />
                  {v.duration ? <span className="dur">{v.duration}</span> : null}
                </span>
                <span className="card-title">{v.title}</span>
                {v.expert ? <span className="card-meta"><strong>{v.expert}</strong>{v.job ? <><br />{v.job}</> : null}</span> : null}
              </a>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}
