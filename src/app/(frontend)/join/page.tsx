import React, { Suspense } from 'react'
import type { Metadata } from 'next'
import { topCategories } from '@/lib/data'
import JoinForm from '@/components/member/JoinForm'

export const metadata: Metadata = { title: 'Join free', robots: { index: false, follow: true } }

export default async function JoinPage() {
  const groups = (await topCategories()).map((g: any) => ({ id: g.id, name: g.name, topics: g.topics.map((t: any) => ({ id: t.id, name: t.name })) }))
  return (
    <div className="member-page">
      <h1>Join Kids in the House</h1>
      <p className="lead-line">A free account gives you unlimited videos from our experts, picked for your family.</p>
      <Suspense fallback={null}><JoinForm groups={groups} /></Suspense>
    </div>
  )
}
