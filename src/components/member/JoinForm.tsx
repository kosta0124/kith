'use client'
import React, { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import ProfileFields, { type Profile } from './ProfileFields'
import { call, safeNext, type Group } from './api'

export default function JoinForm({ groups }: { groups: Group[] }) {
  const next = useSearchParams().get('next')
  const [profile, setProfile] = useState<Profile>({ name: '', role: 'parent', expecting: false, kidsAges: [], interests: [] })
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const [paid, setPaid] = useState(false); const [plan, setPlan] = useState('free')
  const [trap, setTrap] = useState('')
  useEffect(() => { call('plans').then((d) => setPaid(Boolean(d.paid))).catch(() => {}) }, [])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      await call('signup', { ...profile, kidsAges: profile.role === 'parent' ? profile.kidsAges : [], expecting: profile.role === 'parent' && profile.expecting, email, password, website: trap })
      if (paid && plan !== 'free') {
        // the account exists now; paying happens on Stripe's page, and the plan changes when Stripe confirms it
        try { const d = await call('checkout', { plan }); if (d.url) { window.location.assign(d.url); return } } catch { /* fall through: they can choose the plan again from their account */ }
        window.location.assign('/account'); return
      }
      window.location.assign(safeNext(next))
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return (
    <form className="member-form" onSubmit={submit}>
      <label>Email<input type="email" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {/* not for people: robots that fill every box give themselves away */}
      <div aria-hidden style={{ position: 'absolute', left: -5000 }}><label>Website<input type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label></div>
      <label>Password <span className="hint">(at least 8 characters)</span><input type="password" required minLength={8} maxLength={200} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <ProfileFields value={profile} onChange={setProfile} groups={groups} />
      <fieldset>
        <legend>Your plan</legend>
        <div className="plans">
          <label className={`plan ${plan === 'free' ? 'on' : ''}`}><input type="radio" name="plan" checked={plan === 'free'} onChange={() => setPlan('free')} /> <strong>Free</strong><span>Unlimited videos, with ads</span></label>
          {paid ? (<>
            <label className={`plan ${plan === 'premium' ? 'on' : ''}`}><input type="radio" name="plan" checked={plan === 'premium'} onChange={() => setPlan('premium')} /> <strong>Premium · $5 a month</strong><span>No ads, and text chat with the Kids in the House guide.</span></label>
            <label className={`plan ${plan === 'premium_plus' ? 'on' : ''}`}><input type="radio" name="plan" checked={plan === 'premium_plus'} onChange={() => setPlan('premium_plus')} /> <strong>Premium+ · $20 a month</strong><span>Everything in Premium with a much higher chat allowance.</span></label>
          </>) : (<>
            <div className="plan soon"><strong>Premium · $5 a month</strong><span>No ads, and text chat with the Kids in the House guide. Available soon.</span></div>
            <div className="plan soon"><strong>Premium+ · $20 a month</strong><span>Everything in Premium with a much higher chat allowance. Available soon.</span></div>
          </>)}
        </div>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn-red" disabled={busy}>{busy ? 'Creating your account…' : plan === 'free' ? 'Create my free account' : 'Create my account and continue to payment'}</button>
      <p className="hint">Already a member? <a href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Log in</a>. By joining you agree to our <a href="/terms-use">Terms of Use</a> and <a href="/privacy-policy">Privacy Policy</a>.</p>
    </form>
  )
}
