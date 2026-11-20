import React from 'react'
import { search } from '@/lib/data'
import { VideoGrid, PostList, ExpertCard } from '@/components/ui'

export const metadata = { title: 'Search', robots: { index: false } }

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q || '').slice(0, 100)
  const r = await search(q)
  const none = !r.videos.length && !r.posts.length && !r.experts.length
  return (
    <>
      <h1>Search{q ? `: ${q}` : ''}</h1>
      {none && <p className="notice">{q.trim().length < 2 ? 'Type at least two letters in the search box above.' : 'Nothing matched. Try fewer or different words.'}</p>}
      {r.experts.length > 0 && (<><h2>Experts</h2><div className="experts-grid">{r.experts.map((e: any) => <ExpertCard key={e.id} e={e} />)}</div></>)}
      {r.videos.length > 0 && (<><h2>Videos</h2><VideoGrid videos={r.videos} /></>)}
      {r.posts.length > 0 && (<><h2>Articles</h2><PostList posts={r.posts} /></>)}
    </>
  )
}
