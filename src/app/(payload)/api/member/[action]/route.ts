import { getPayload } from 'payload'
import config from '@payload-config'
import { homeFor } from '@/lib/recommend'
import { ALLOWANCE, ask, guideOn, usedThisMonth } from '@/lib/guide'
import { billingOn, checkoutUrl, isPaidPlan, portalUrl } from '@/lib/billing'
import { checkPassword, hashPassword, memberIdFrom, planCookie, ROLES, sameOrigin, signInCookies, signOutCookies, validEmail } from '@/lib/member-auth'

/**
 * Member accounts: /api/member/signup, login, logout, me (GET = my profile and history, POST = save my profile).
 * Answers are never cached. Passwords are stored hashed; the session is a signed cookie of its own.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const json = (data: unknown, status = 200, cookies: string[] = []) => {
  const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' })
  for (const c of cookies) h.append('set-cookie', c)
  return new Response(JSON.stringify(data), { status, headers: h })
}
const fail = (message: string, status = 400) => json({ error: message }, status)

// a little friction against password guessing (per running copy of the site)
const tries = new Map<string, { n: number; until: number }>()
const blocked = (key: string, max = 10) => { const t = tries.get(key); return Boolean(t && t.n >= max && t.until > Date.now()) }
const failed = (key: string, minutes = 15) => { const t = tries.get(key); const now = Date.now(); tries.set(key, t && t.until > now ? { n: t.n + 1, until: t.until } : { n: 1, until: now + minutes * 60e3 }); if (tries.size > 5000) tries.clear() }

const profileFrom = async (payload: any, body: any) => {
  const out: Record<string, unknown> = {}
  if (body.name !== undefined) { const n = String(body.name).trim(); if (n.length < 1 || n.length > 100) throw new Error('Please enter your name.'); out.name = n }
  if (body.role !== undefined) { if (!ROLES.includes(body.role)) throw new Error('Please choose what describes you best.'); out.role = body.role }
  if (body.expecting !== undefined) out.expecting = Boolean(body.expecting)
  if (body.kidsAges !== undefined) {
    const ages = (Array.isArray(body.kidsAges) ? body.kidsAges : []).map(Number).filter((a: number) => Number.isInteger(a) && a >= 0 && a <= 30).slice(0, 12)
    out.kidsAges = ages; out.kidsCount = ages.length
  }
  if (body.interests !== undefined) {
    const ids = [...new Set((Array.isArray(body.interests) ? body.interests : []).map(Number).filter((n: number) => Number.isInteger(n) && n > 0))].slice(0, 60)
    const ok = ids.length ? (await payload.db.pool.query('select id from categories where id = any($1::int[]) and level in (0, 1)', [ids])).rows.map((r: any) => r.id) : []
    out.interests = ok
  }
  return out
}

const publicMember = (m: any) => ({ id: m.id, email: m.email, name: m.name, role: m.role, expecting: Boolean(m.expecting), kidsAges: m.kidsAges || [], interests: (m.interests || []).map((c: any) => (typeof c === 'object' ? c.id : c)), plan: m.plan, planStatus: m.planStatus || null, hasBilling: Boolean(m.stripeCustomerId) })

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (!sameOrigin(req)) return fail('This request did not come from the site.', 403)
  if (action === 'logout') return json({ ok: true }, 200, signOutCookies())
  let body: any
  try { const text = await req.text(); if (text.length > 20000) return fail('Too much data.'); body = JSON.parse(text || '{}') } catch { return fail('Could not read the form.') }
  const payload: any = await getPayload({ config })

  if (action === 'signup') {
    // two cheap guards against scripted sign-ups: a box people never see or fill, and a limit per address
    if (body.website) return json({ ok: true }) // a robot filled the hidden box: say yes, create nothing
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
    if (blocked(`signup:${ip}`, 5)) return fail('Too many accounts were created from this connection. Please try again in an hour.', 429)
    failed(`signup:${ip}`, 60)
    const email = String(body.email || '').trim().toLowerCase()
    if (!validEmail(email)) return fail('Please enter a valid email address.')
    const password = String(body.password || '')
    if (password.length < 8 || password.length > 200) return fail('Please choose a password of at least 8 characters.')
    let profile: Record<string, unknown>
    try { profile = await profileFrom(payload, { role: 'parent', kidsAges: [], interests: [], ...body }) } catch (e) { return fail((e as Error).message) }
    if (!profile.name) return fail('Please enter your name.')
    const existing = await payload.find({ collection: 'members', where: { email: { equals: email } }, limit: 1, depth: 0, pagination: false })
    if (existing.docs.length) return fail('An account with this email already exists. Please log in instead.', 409)
    const m = await payload.create({ collection: 'members', data: { ...profile, email, plan: 'free', passwordHash: await hashPassword(password), lastLoginAt: new Date().toISOString() }, depth: 0 })
    return json({ ok: true, member: publicMember(m) }, 200, signInCookies(m.id, m.plan))
  }

  if (action === 'login') {
    const email = String(body.email || '').trim().toLowerCase()
    const password = String(body.password || '')
    const wrong = () => fail('The email or password is not correct.', 401)
    if (!validEmail(email) || !password) return wrong()
    if (blocked(email)) return fail('Too many attempts. Please wait 15 minutes and try again.', 429)
    const r = await payload.find({ collection: 'members', where: { email: { equals: email } }, limit: 1, depth: 0, pagination: false, showHiddenFields: true })
    const m = r.docs[0]
    if (!m || !(await checkPassword(password, m.passwordHash))) { failed(email); return wrong() }
    tries.delete(email)
    await payload.db.pool.query('update members set last_login_at = now() where id = $1', [m.id])
    return json({ ok: true, member: publicMember(m) }, 200, signInCookies(m.id, m.plan))
  }

  if (action === 'me') {
    const id = memberIdFrom(req.headers.get('cookie'))
    if (!id) return fail('Please log in.', 401)
    let profile: Record<string, unknown>
    try { profile = await profileFrom(payload, body) } catch (e) { return fail((e as Error).message) }
    if (typeof body.newPassword === 'string' && body.newPassword) {
      if (body.newPassword.length < 8 || body.newPassword.length > 200) return fail('Please choose a password of at least 8 characters.')
      const cur = (await payload.find({ collection: 'members', where: { id: { equals: id } }, limit: 1, depth: 0, pagination: false, showHiddenFields: true })).docs[0]
      if (!cur || !(await checkPassword(String(body.currentPassword || ''), cur.passwordHash))) return fail('Your current password is not correct.', 401)
      profile.passwordHash = await hashPassword(body.newPassword)
    }
    const m = await payload.update({ collection: 'members', id, data: profile, depth: 0 })
    return json({ ok: true, member: publicMember(m) })
  }
  if (action === 'delete') {
    // a member removes their own account: profile, interests, watch history, chat allowance and notes all go
    const id = memberIdFrom(req.headers.get('cookie'))
    if (!id) return fail('Please log in.', 401)
    const cur = (await payload.find({ collection: 'members', where: { id: { equals: id } }, limit: 1, depth: 0, pagination: false, showHiddenFields: true })).docs[0]
    if (!cur) return json({ ok: true }, 200, signOutCookies())
    if (!(await checkPassword(String(body.password || ''), cur.passwordHash))) return fail('Your password is not correct.', 401)
    if (cur.plan !== 'free' && cur.stripeSubscriptionId) return fail('Please cancel your paid plan first (Change card, switch plan or cancel), then delete the account.', 409)
    await payload.delete({ collection: 'members', id })
    return json({ ok: true }, 200, signOutCookies())
  }
  if (action === 'chat') {
    // one question to the guide; the conversation so far comes from the browser and is not stored
    const id = memberIdFrom(req.headers.get('cookie'))
    if (!id) return fail('Please log in.', 401)
    if (!guideOn()) return fail('The guide is not available yet.', 503)
    const turns = (Array.isArray(body.messages) ? body.messages : []).filter((t: any) => (t?.role === 'user' || t?.role === 'assistant') && typeof t.content === 'string' && t.content.trim()).slice(-16)
    if (!turns.length || turns[turns.length - 1].role !== 'user') return fail('Please type a question.')
    if (turns[turns.length - 1].content.length > 2000) return fail('Please keep the question under 2,000 characters.')
    try { return json(await ask(id, turns)) } catch (e) {
      const status = (e as any)?.status
      if (status === 402 || status === 429) return fail((e as Error).message, status)
      console.error('guide', (e as Error).message)
      return fail('The guide could not answer just now. Please try again in a moment.', 502)
    }
  }
  if (action === 'checkout' || action === 'portal') {
    // paying happens on Stripe's own pages; this only hands out the address to go to
    const id = memberIdFrom(req.headers.get('cookie'))
    if (!id) return fail('Please log in.', 401)
    if (!billingOn()) return fail('Paid plans are not available yet.', 503)
    const m = (await payload.find({ collection: 'members', where: { id: { equals: id } }, limit: 1, depth: 0, pagination: false })).docs[0]
    if (!m) return fail('Please log in.', 401)
    const origin = new URL(req.url).origin
    try {
      if (action === 'portal') {
        if (!m.stripeCustomerId) return fail('There is no paid plan on this account.', 400)
        return json({ url: await portalUrl(m.stripeCustomerId, origin) })
      }
      if (!isPaidPlan(body.plan)) return fail('Please choose a plan.')
      if (m.plan !== 'free' && m.stripeCustomerId) return json({ url: await portalUrl(m.stripeCustomerId, origin) }) // already paying: change it on Stripe's page
      return json({ url: await checkoutUrl(m, body.plan, origin) })
    } catch (e) {
      console.error('stripe', action, (e as Error).message)
      return fail('The payment page could not be opened. Please try again in a moment.', 502)
    }
  }
  return fail('Not found.', 404)
}

export async function GET(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (action === 'guide') {
    // what the chat page needs to know: is the guide on, may this member use it, how much is left this month
    const mid = memberIdFrom(req.headers.get('cookie'))
    if (!mid) return json({ member: null, on: guideOn() })
    const p: any = await getPayload({ config })
    const row = (await p.db.pool.query('select plan::text, name from members where id = $1', [mid])).rows[0]
    if (!row) return json({ member: null, on: guideOn() }, 200, signOutCookies())
    const allowance = ALLOWANCE[row.plan] || 0
    return json({ member: true, name: row.name, plan: row.plan, on: guideOn(), allowance, used: allowance ? await usedThisMonth(mid) : 0, paid: billingOn() }, 200, [planCookie(row.plan)])
  }
  if (action === 'plans') return json({ paid: billingOn() }) // whether paid plans can be bought yet
  if (action !== 'me' && action !== 'home') return fail('Not found.', 404)
  const id = memberIdFrom(req.headers.get('cookie'))
  if (!id) return json({ member: null }, 200)
  if (action === 'home') {
    // the signed-in member's own home page rows (recommendations)
    const home = await homeFor(id)
    return home ? json({ member: true, name: home.name, rows: home.rows }, 200, [planCookie(home.plan)]) : json({ member: null }, 200, signOutCookies())
  }
  const payload: any = await getPayload({ config })
  const m = (await payload.find({ collection: 'members', where: { id: { equals: id } }, limit: 1, depth: 0, pagination: false })).docs[0]
  if (!m) return json({ member: null }, 200, signOutCookies())
  const watched = (await payload.db.pool.query(
    `select v.title, v.path, v.video_id as "videoId", w.last_at as "lastAt" from kith_watch w join videos v on v.id = w.video_id where w.member_id = $1 and v._status = 'published' order by w.last_at desc limit 24`, [id])).rows
  return json({ member: publicMember(m), watched, paid: billingOn() }, 200, [planCookie(m.plan)]) // keeps the plan cookie in step with Stripe
}
