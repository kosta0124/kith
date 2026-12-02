import React, { Suspense } from 'react'
import type { Metadata } from 'next'
import LoginForm from '@/components/member/LoginForm'

export const metadata: Metadata = { title: 'Log in', robots: { index: false, follow: true } }

export default function LoginPage() {
  return (
    <div className="member-page">
      <h1>Log in</h1>
      <Suspense fallback={null}><LoginForm /></Suspense>
    </div>
  )
}
