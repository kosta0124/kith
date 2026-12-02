'use client'
import React, { useEffect, useState } from 'react'
import ProfileFields, { type Profile } from './ProfileFields'
import { call, type Group } from './api'

const PLAN: Record<string, string> = { free: 'Free (with ads)', premium: 'Premium', premium_plus: 'Premium+' }

export default function Account({ groups }: { groups: Group[] }) {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading')
  const [email, setEmail] = useState(''); const [plan, setPlan] = useState('free')
  const [profile, setProfile] = useState<Profile>({ name: '', role: 'parent', expecting: false, kidsAges: [], interests: [] })
  const [watched, setWatched] = useState<{ title: string; path: string }[]>([])
  const [msg, setMsg] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' })
  const [del, setDel] = useState('')
  const [paid, setPaid] = useState(false); const [hasBilling, setHasBilling] = useState(false); const [planStatus, setPlanStatus] = useState<string | null>(null)

  useEffect(() => {
    call('me').then((d) => {
      if (!d.member) { window.location.replace('/login?next=/account'); setState('out'); return }
      setEmail(d.member.email); setPlan(d.member.plan); setWatched(d.watched || [])
      setPaid(Boolean(d.paid)); setHasBilling(Boolean(d.member.hasBilling)); setPlanStatus(d.member.planStatus)
      const q = new URLSearchParams(window.location.search).get('plan')
      if (q === 'thanks') setMsg(d.member.plan === 'free' ? 'Thank you. Your plan will show here as soon as the payment is confirmed (reload in a moment).' : 'Thank you. Your plan is active.')
      if (q === 'cancelled') setMsg('No payment was made. You can choose a plan any time.')
      setProfile({ name: d.member.name, role: d.member.role, expecting: d.member.expecting, kidsAges: d.member.kidsAges, interests: d.member.interests })
      setState('in')
    }).catch((e) => { setError((e as Error).message); setState('out') })
  }, [])

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setMsg(''); setBusy(true)
    try {
      await call('me', { ...profile, kidsAges: profile.role === 'parent' ? profile.kidsAges : [], ...(pw.newPassword ? pw : {}) })
      setMsg('Saved.'); setPw({ currentPassword: '', newPassword: '' })
    } catch (err) { setError((err as Error).message) }
    setBusy(false)
  }
  const go = async (action: 'checkout' | 'portal', planWanted?: string) => {
    setError(''); setBusy(true)
    try { const d = await call(action, { plan: planWanted }); if (d.url) { window.location.assign(d.url); return } } catch (err) { setError((err as Error).message) }
    setBusy(false)
  }
  const logout = async () => { await call('logout', {}).catch(() => {}); window.location.assign('/') }

  if (state === 'loading') return <p>Loading your account…</p>
  if (state === 'out') return <p>{error || 'Taking you to the login page…'}</p>
  return (
    <div className="account">
      <p className="account-line">Signed in as <strong>{email}</strong> · Plan: <strong>{PLAN[plan] || plan}</strong> · <button type="button" className="linkish" onClick={logout}>Log out</button></p>
      <p><a href="/">See the videos picked for you on the home page</a> · <a href="/guide">Ask the guide</a></p>
      <section className="plan-box">
        <h2>Your plan</h2>
        {plan === 'free' ? (
          paid ? (
            <div className="plans">
              <div className="plan"><strong>Premium · $5 a month</strong><span>No ads, and text chat with the Kids in the House guide.</span><button type="button" className="btn-red" disabled={busy} onClick={() => go('checkout', 'premium')}>Choose Premium</button></div>
              <div className="plan"><strong>Premium+ · $20 a month</strong><span>Everything in Premium with a much higher chat allowance.</span><button type="button" className="btn-red" disabled={busy} onClick={() => go('checkout', 'premium_plus')}>Choose Premium+</button></div>
            </div>
          ) : <p className="hint">You are on the Free plan. Premium and Premium+ will be available here soon.</p>
        ) : (
          <p>You are on <strong>{PLAN[plan] || plan}</strong>{planStatus === 'past_due' ? ' (the last payment did not go through; please update your card)' : ''}. {hasBilling && <button type="button" className="linkish" disabled={busy} onClick={() => go('portal')}>Change card, switch plan or cancel</button>}</p>
        )}
      </section>
      {watched.length > 0 && (
        <section><h2>Recently watched</h2><ul className="watched">{watched.map((w) => <li key={w.path}><a href={`/${w.path}`}>{w.title}</a></li>)}</ul></section>
      )}
      <h2>Your profile</h2>
      <form className="member-form" onSubmit={save}>
        <ProfileFields value={profile} onChange={setProfile} groups={groups} />
        <fieldset>
          <legend>Change password <span className="hint">(leave empty to keep it)</span></legend>
          <label>Current password<input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></label>
          <label>New password<input type="password" minLength={8} autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></label>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        {msg && <p className="form-ok" role="status">{msg}</p>}
        <button type="submit" className="btn-red" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
      <details className="danger-zone">
        <summary>Delete my account</summary>
        <p className="hint">This removes your profile, interests, watch history and notes for good. It cannot be undone.</p>
        <form className="member-form narrow" onSubmit={async (e) => { e.preventDefault(); setError(''); setBusy(true); try { await call('delete', { password: del }); window.location.assign('/') } catch (err) { setError((err as Error).message); setBusy(false) } }}>
          <label>Your password<input type="password" required autoComplete="current-password" value={del} onChange={(e) => setDel(e.target.value)} /></label>
          <button type="submit" className="btn-red" disabled={busy || !del}>Delete my account for good</button>
        </form>
      </details>
    </div>
  )
}
