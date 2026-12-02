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

  useEffect(() => {
    call('me').then((d) => {
      if (!d.member) { window.location.replace('/login?next=/account'); setState('out'); return }
      setEmail(d.member.email); setPlan(d.member.plan); setWatched(d.watched || [])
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
  const logout = async () => { await call('logout', {}).catch(() => {}); window.location.assign('/') }

  if (state === 'loading') return <p>Loading your account…</p>
  if (state === 'out') return <p>{error || 'Taking you to the login page…'}</p>
  return (
    <div className="account">
      <p className="account-line">Signed in as <strong>{email}</strong> · Plan: <strong>{PLAN[plan] || plan}</strong> · <button type="button" className="linkish" onClick={logout}>Log out</button></p>
      <p><a href="/">See the videos picked for you on the home page</a></p>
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
    </div>
  )
}
