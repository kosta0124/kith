import Stripe from 'stripe'
import { getPayload } from 'payload'
import config from '@payload-config'

/**
 * Paid plans through Stripe: Premium ($5 a month) and Premium+ ($20 a month).
 *
 * Switched on by setting STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET (in Vercel, never in the repository).
 * A member chooses a plan, pays on Stripe's own checkout page, and Stripe tells the site what happened through the
 * webhook (/api/stripe/webhook); the member's plan is changed only there, never by the browser.
 * Optional STRIPE_PRICE_PREMIUM / STRIPE_PRICE_PREMIUM_PLUS: price IDs of products created in the Stripe dashboard.
 * Without them the price is given inline at checkout.
 */
export type PaidPlan = 'premium' | 'premium_plus'
export const PLANS: Record<PaidPlan, { name: string; cents: number; blurb: string }> = {
  premium: { name: 'Kids in the House Premium', cents: 500, blurb: 'No ads, and text chat with the Kids in the House guide.' },
  premium_plus: { name: 'Kids in the House Premium+', cents: 2000, blurb: 'Everything in Premium with a much higher chat allowance.' },
}
export const isPaidPlan = (p: unknown): p is PaidPlan => p === 'premium' || p === 'premium_plus'
export const billingOn = () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET)

let client: Stripe | null = null
export const stripe = () => (client ||= new Stripe(process.env.STRIPE_SECRET_KEY || ''))
const priceId = (plan: PaidPlan) => (plan === 'premium' ? process.env.STRIPE_PRICE_PREMIUM : process.env.STRIPE_PRICE_PREMIUM_PLUS)
const planOfPrice = (id?: string | null): PaidPlan | null => (id && id === process.env.STRIPE_PRICE_PREMIUM ? 'premium' : id && id === process.env.STRIPE_PRICE_PREMIUM_PLUS ? 'premium_plus' : null)

/** Address of Stripe's checkout page for this member and plan. */
export const checkoutUrl = async (member: { id: number; email: string; stripeCustomerId?: string | null }, plan: PaidPlan, origin: string) => {
  const meta = { memberId: String(member.id), plan }
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    line_items: [priceId(plan)
      ? { price: priceId(plan)!, quantity: 1 }
      : { quantity: 1, price_data: { currency: 'usd', unit_amount: PLANS[plan].cents, recurring: { interval: 'month' }, product_data: { name: PLANS[plan].name, description: PLANS[plan].blurb } } }],
    ...(member.stripeCustomerId ? { customer: member.stripeCustomerId } : { customer_email: member.email }),
    client_reference_id: String(member.id),
    metadata: meta,
    subscription_data: { metadata: meta },
    success_url: `${origin}/account?plan=thanks`,
    cancel_url: `${origin}/account?plan=cancelled`,
  })
  return session.url
}

/** Address of Stripe's page where the member changes the card, switches plan or cancels. */
export const portalUrl = async (customerId: string, origin: string) => (await stripe().billingPortal.sessions.create({ customer: customerId, return_url: `${origin}/account` })).url

// subscription states in which the member keeps the paid plan (past_due = Stripe is still retrying the card)
const KEEPS = new Set(['active', 'trialing', 'past_due'])

/**
 * Applies one verified Stripe event to the member it belongs to. Events can arrive late or twice, so an event older
 * than the last one applied to that member is ignored.
 */
export const applyEvent = async (event: Stripe.Event): Promise<string> => {
  const payload: any = await getPayload({ config })
  const pg = payload.db.pool
  const set = async (memberId: number, fields: { plan: string; status: string; customer?: string | null; subscription?: string | null }) => {
    const r = await pg.query(
      `update members set plan = $2::enum_members_plan, plan_status = $3, stripe_customer_id = coalesce($4, stripe_customer_id), stripe_subscription_id = coalesce($5, stripe_subscription_id), stripe_event_at = $6, updated_at = now()
       where id = $1 and coalesce(stripe_event_at, 0) <= $6 returning id`,
      [memberId, fields.plan, fields.status, fields.customer || null, fields.subscription || null, event.created])
    return r.rowCount ? `member ${memberId}: ${fields.plan} (${fields.status})` : `member ${memberId}: older event ignored`
  }
  const memberFor = async (meta: Record<string, string> | null | undefined, customer: unknown) => {
    const fromMeta = Number(meta?.memberId)
    if (Number.isInteger(fromMeta) && fromMeta > 0) return fromMeta
    const c = typeof customer === 'string' ? customer : (customer as any)?.id
    if (!c) return null
    return (await pg.query('select id from members where stripe_customer_id = $1 limit 1', [c])).rows[0]?.id ?? null
  }
  const id = (x: unknown) => (typeof x === 'string' ? x : (x as any)?.id) || null

  if (event.type === 'checkout.session.completed') {
    const s = event.data.object as Stripe.Checkout.Session
    if (s.mode !== 'subscription') return 'not a subscription checkout'
    const memberId = await memberFor(s.metadata as any, s.customer)
    const plan = s.metadata?.plan
    if (!memberId || !isPaidPlan(plan)) return 'checkout without a known member or plan'
    if (s.payment_status !== 'paid' && s.payment_status !== 'no_payment_required') return 'checkout not paid yet'
    return set(memberId, { plan, status: 'active', customer: id(s.customer), subscription: id(s.subscription) })
  }
  if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
    const sub = event.data.object as Stripe.Subscription
    const memberId = await memberFor(sub.metadata as any, sub.customer)
    if (!memberId) return 'subscription without a known member'
    const plan = isPaidPlan(sub.metadata?.plan) ? sub.metadata.plan : planOfPrice(sub.items?.data?.[0]?.price?.id)
    const keeps = event.type !== 'customer.subscription.deleted' && KEEPS.has(sub.status) && plan
    return set(memberId, { plan: keeps ? plan! : 'free', status: event.type === 'customer.subscription.deleted' ? 'canceled' : sub.status, customer: id(sub.customer), subscription: sub.id })
  }
  return `ignored ${event.type}`
}
