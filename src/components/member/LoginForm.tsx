'use client'
import React, { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { call, safeNext } from './api'

export default function LoginForm() {
  const next = useSearchParams().get('next')
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true)
    try { await call('login', { email, password }); window.location.assign(safeNext(next)) } catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return (
    <form className="member-form narrow" onSubmit={submit}>
      <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Password<input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn-red" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      <p className="hint">New here? <a href={`/join${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create a free account</a>.</p>
    </form>
  )
}
