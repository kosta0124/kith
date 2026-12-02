import React from 'react'
import type { Metadata } from 'next'
import { SITE } from '@/lib/urls'

export const metadata: Metadata = { alternates: { canonical: `${SITE}/premium` }, title: 'Membership plans', description: 'Watch three videos free, join for unlimited videos, or go Premium for no ads and the Kids in the House guide.' }

/** The membership plans, behind the Premium tab. Paying happens from the member's account once paid plans are on. */
export default function PlansPage() {
  return (
    <div className="plans-page">
      <h1>Membership plans</h1>
      <p>Anyone can watch three videos without an account. Join free to keep watching and to get videos picked for your family.</p>
      <div className="plans-grid">
        <section className="plan-card">
          <h2>Free</h2>
          <div className="price">$0</div>
          <ul><li>Unlimited videos from our experts</li><li>Videos picked for your children’s ages and your interests</li><li>Supported by ads</li></ul>
          <a className="btn-red" href="/join">Join free</a>
        </section>
        <section className="plan-card best">
          <h2>Premium</h2>
          <div className="price">$5 <small>a month</small></div>
          <ul><li>Everything in Free</li><li>No ads</li><li>Text chat with the Kids in the House guide, which points you to the right videos and experts</li></ul>
          <a className="btn-red" href="/join">Join and choose Premium</a>
        </section>
        <section className="plan-card">
          <h2>Premium+</h2>
          <div className="price">$20 <small>a month</small></div>
          <ul><li>Everything in Premium</li><li>A much higher monthly chat allowance</li></ul>
          <a className="btn-red" href="/join">Join and choose Premium+</a>
        </section>
      </div>
      <p className="hint">Already a member? <a href="/account">Change your plan in your account</a>. Paid plans can be cancelled at any time.</p>
    </div>
  )
}
