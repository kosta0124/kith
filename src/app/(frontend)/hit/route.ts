import { record } from '@/lib/stats'
import { memberIdFrom } from '@/lib/member-auth'

/** Pages report a view (and the player a play) here. Always answers 204 quickly; counting happens in the background. */
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const text = await req.text()
    if (text.length <= 600) record(JSON.parse(text), req.headers.get('user-agent') || '', (req.headers.get('host') || '').toLowerCase(), memberIdFrom(req.headers.get('cookie')))
  } catch { /* a malformed report is ignored */ }
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
}
