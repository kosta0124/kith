import React from 'react'
import type { Metadata } from 'next'
import Guide from '@/components/member/Guide'

export const metadata: Metadata = { title: 'Ask the guide', robots: { index: false, follow: false } }

export default function GuidePage() {
  return (<div className="member-page guide-page"><h1>Ask the Kids in the House guide</h1><Guide /></div>)
}
