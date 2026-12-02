import React from 'react'
import type { Metadata } from 'next'
import { topCategories } from '@/lib/data'
import Account from '@/components/member/Account'

export const metadata: Metadata = { title: 'My account', robots: { index: false, follow: false } }

export default async function AccountPage() {
  const groups = (await topCategories()).map((g: any) => ({ id: g.id, name: g.name, topics: g.topics.map((t: any) => ({ id: t.id, name: t.name })) }))
  return (<div className="member-page"><h1>My account</h1><Account groups={groups} /></div>)
}
