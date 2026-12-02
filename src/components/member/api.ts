'use client'
/** Small helpers shared by the member pages. */
export const HINT = 'kith_m'
export const signedIn = () => typeof document !== 'undefined' && document.cookie.split(';').some((c) => c.trim() === `${HINT}=1`)
export const call = async (action: string, data?: unknown) => {
  const r = await fetch(`/api/member/${action}`, data === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
  const body = await r.json().catch(() => ({ error: 'Something went wrong. Please try again.' }))
  if (!r.ok) throw new Error(body.error || 'Something went wrong. Please try again.')
  return body
}
/** Only addresses on this site are followed after signing in. */
export const safeNext = (next: string | null | undefined, fallback = '/account') => (next && /^\/(?!\/)[^\s]*$/.test(next) ? next : fallback)
export const AGE_OPTIONS = [{ v: 0, label: 'Under 1' }, ...Array.from({ length: 17 }, (_, i) => ({ v: i + 1, label: String(i + 1) })), { v: 18, label: '18 or older' }]
export type Group = { id: number; name: string; topics: { id: number; name: string }[] }
