'use client'
import React, { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import ProfileFields, { type Profile } from './ProfileFields'
import { call, safeNext, type Group } from './api'

export default function JoinForm({ groups }: { groups: Group[] }) {
  const next = useSearchParams().get('next')
  const [profile, setProfile] = useState<Profile>({ name: '', role: 'parent', expecting: false, kidsAges: [], interests: [] })
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      await call('signup', { ...profile, kidsAges: profile.role === 'parent' ? profile.kidsAges : [], expecting: profile.role === 'parent' && profile.expecting, email, password })
      window.location.assign(safeNext(next))
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return (
    <form className="member-form" onSubmit={submit}>
      <label>Email<input type="email" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Password <span className="hint">(at least 8 characters)</span><input type="password" required minLength={8} maxLength={200} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <ProfileFields value={profile} onChange={setProfile} groups={groups} />
      <fieldset>
        <legend>Your plan</legend>
        <div className="plans">
          <label className="plan on"><input type="radio" name="plan" defaultChecked readOnly /> <strong>Free</strong><span>Unlimited videos, with ads</span></label>
          <div className="plan soon"><strong>Premium · $5 a month</strong><span>No ads, and text chat with the Kids in the House guide. Available soon.</span></div>
          <div className="plan soon"><strong>Premium+ · $20 a month</strong><span>Everything in Premium with a much higher chat allowance. Available soon.</span></div>
        </div>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn-red" disabled={busy}>{busy ? 'Creating your account…' : 'Create my free account'}</button>
      <p className="hint">Already a member? <a href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Log in</a>. By joining you agree to our <a href="/terms-use">Terms of Use</a> and <a href="/privacy-policy">Privacy Policy</a>.</p>
    </form>
  )
}
