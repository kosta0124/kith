import { applyEvent, billingOn, stripe } from '@/lib/billing'

/**
 * Stripe calls this address when a payment or subscription changes. The call is accepted only when its signature
 * matches STRIPE_WEBHOOK_SECRET; the body is read as raw text because the signature covers the exact bytes.
 */
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  if (!billingOn()) return new Response('Paid plans are not switched on.', { status: 503 })
  const body = await req.text()
  let event
  try { event = stripe().webhooks.constructEvent(body, req.headers.get('stripe-signature') || '', process.env.STRIPE_WEBHOOK_SECRET!) } catch {
    return new Response('Signature check failed.', { status: 400 })
  }
  try {
    const result = await applyEvent(event)
    return Response.json({ received: true, result })
  } catch (e) {
    console.error('stripe webhook failed', event.type, (e as Error).message)
    return new Response('Could not apply the event.', { status: 500 }) // Stripe will send it again
  }
}
