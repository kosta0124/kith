import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'crypto'
import { promisify } from 'util'

/**
 * Sign-in for site members (parents, experts, educators). Kept apart from the admin login on purpose: a member
 * session lives in its own cookie, so being signed in as a member never touches the staff session in /admin.
 */
const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
export const COOKIE = 'kith_member' // signed, HttpOnly: who is signed in
export const HINT = 'kith_m' // readable by the page: "someone is signed in" (no identity in it)
export const PLAN = 'kith_p' // readable by the page: the member's plan (free | premium | premium_plus), so the player knows about ads
const DAYS = 30
const secret = () => process.env.PAYLOAD_SECRET || 'dev-secret'

export const hashPassword = async (password: string) => {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('base64url')}$${(await scrypt(password, salt, 64)).toString('base64url')}`
}

export const checkPassword = async (password: string, stored: string | null | undefined) => {
  const [kind, salt, hash] = String(stored || '').split('$')
  if (kind !== 'scrypt' || !salt || !hash) return false
  const want = Buffer.from(hash, 'base64url')
  const got = await scrypt(password, Buffer.from(salt, 'base64url'), want.length)
  return got.length === want.length && timingSafeEqual(got, want)
}

const sign = (data: string) => createHmac('sha256', secret()).update(data).digest('base64url')

export const sessionValue = (memberId: number) => {
  const body = Buffer.from(JSON.stringify({ id: memberId, exp: Date.now() + DAYS * 864e5 })).toString('base64url')
  return `${body}.${sign(body)}`
}

/** Member id from the cookie header, or null. */
export const memberIdFrom = (cookieHeader: string | null | undefined): number | null => {
  const m = String(cookieHeader || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))
  if (!m) return null
  const [body, sig] = m[1].split('.')
  if (!body || !sig) return null
  const want = Buffer.from(sign(body)); const got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  try { const d = JSON.parse(Buffer.from(body, 'base64url').toString()); return typeof d.id === 'number' && d.exp > Date.now() ? d.id : null } catch { return null }
}

const attrs = (maxAge: number, httpOnly: boolean) => `Path=/; Max-Age=${maxAge}; SameSite=Lax${httpOnly ? '; HttpOnly' : ''}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
export const planCookie = (plan: string) => `${PLAN}=${['premium', 'premium_plus'].includes(plan) ? plan : 'free'}; ${attrs(DAYS * 86400, false)}`
export const signInCookies = (memberId: number, plan = 'free') => [`${COOKIE}=${sessionValue(memberId)}; ${attrs(DAYS * 86400, true)}`, `${HINT}=1; ${attrs(DAYS * 86400, false)}`, planCookie(plan)]
export const signOutCookies = () => [`${COOKIE}=; ${attrs(0, true)}`, `${HINT}=; ${attrs(0, false)}`, `${PLAN}=; ${attrs(0, false)}`]

/** Requests that change something must come from the site's own pages. */
export const sameOrigin = (req: Request) => {
  const origin = req.headers.get('origin'); const host = req.headers.get('host')
  if (!origin) return true // same-origin navigations and older browsers send none; the cookie is SameSite=Lax as well
  try { return new URL(origin).host === host } catch { return false }
}

export const ROLES = ['parent', 'expert', 'educator', 'contributor'] as const
export const validEmail = (e: unknown): e is string => typeof e === 'string' && e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)
