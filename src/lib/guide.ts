import Anthropic from '@anthropic-ai/sdk'
import { getPayload } from 'payload'
import config from '@payload-config'
import { topCategories } from './data'

/**
 * The Kids in the House guide: text chat for Premium and Premium+ members that recommends videos and experts from
 * the site's own library.
 *
 * - Conversations are not stored. The browser keeps the current conversation and sends it with each question.
 * - What the guide learns about a family's interests is kept as short notes on the member (members.notes).
 * - Each plan has a monthly allowance of tokens (AI_TOKENS_PREMIUM, AI_TOKENS_PREMIUM_PLUS); use is counted in
 *   kith_ai_usage. Switched on by ANTHROPIC_API_KEY. AI_MODEL / AI_MODEL_PLUS choose the model for each plan.
 * - GUIDE_FAKE=1 replaces the model with a stand-in for local tests.
 */
const FAKE = process.env.GUIDE_FAKE === '1'
export const guideOn = () => FAKE || Boolean(process.env.ANTHROPIC_API_KEY)
export const ALLOWANCE: Record<string, number> = { premium: Number(process.env.AI_TOKENS_PREMIUM) || 300000, premium_plus: Number(process.env.AI_TOKENS_PREMIUM_PLUS) || 3000000 }
const MODEL: Record<string, string> = { premium: process.env.AI_MODEL || 'claude-haiku-5-5', premium_plus: process.env.AI_MODEL_PLUS || process.env.AI_MODEL || 'claude-haiku-5-5' }
const pool = async () => ((await getPayload({ config })) as any).db.pool
const month = () => new Date().toISOString().slice(0, 7)

export const usedThisMonth = async (memberId: number) => Number((await (await pool()).query('select coalesce(tokens_in + tokens_out, 0) n from kith_ai_usage where member_id = $1 and month = $2', [memberId, month()])).rows[0]?.n || 0)
const addUse = async (memberId: number, tin: number, tout: number) => (await pool()).query(
  `insert into kith_ai_usage (member_id, month, tokens_in, tokens_out, questions) values ($1, $2, $3, $4, 1)
   on conflict (member_id, month) do update set tokens_in = kith_ai_usage.tokens_in + excluded.tokens_in, tokens_out = kith_ai_usage.tokens_out + excluded.tokens_out, questions = kith_ai_usage.questions + 1`, [memberId, month(), tin, tout])

// ---- what the guide can look up ----
export type VideoHit = { title: string; path: string; expert?: string; description?: string; poster?: string }
const VEC = `to_tsvector('english', coalesce(v.title,'') || ' ' || coalesce(v.keywords,'') || ' ' || coalesce(v.transcript,''))`
const CDN = process.env.NEXT_PUBLIC_VIDEO_CDN || 'https://d1kw3mr4aru3di.cloudfront.net'
export const searchVideos = async (query: string): Promise<VideoHit[]> => {
  const q = String(query || '').slice(0, 200)
  const run = (tsq: string) => pool().then((pg) => pg.query(
    `select v.title, v.path, v.video_id, v.seo_description, e.name as expert, e.job_title
     from videos v left join experts e on e.id = v.expert_id
     where v._status = 'published' and ${VEC} @@ ${tsq} order by ts_rank(${VEC}, ${tsq}) * (1 + ln(1 + coalesce(v.views, 0)) / 10) desc limit 6`, [q]))
  let rows = (await run(`websearch_to_tsquery('english', $1)`)).rows
  // nothing for all the words together: fall back to any of them
  if (!rows.length) rows = (await run(`to_tsquery('english', array_to_string(tsvector_to_array(to_tsvector('english', $1)), ' | '))`).catch(() => ({ rows: [] }))).rows
  return rows.map((r: any) => ({ title: r.title, path: '/' + r.path, expert: r.expert ? `${r.expert}${r.job_title ? ', ' + String(r.job_title).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : ''}` : undefined, description: r.seo_description ? String(r.seo_description).slice(0, 200) : undefined, poster: r.video_id ? `${CDN}/source/${r.video_id}/thumb_270p_0.jpg` : undefined }))
}
export const searchExperts = async (query: string) => {
  const q = String(query || '').slice(0, 100)
  const pg = await pool()
  const rows = (await pg.query(
    `select e.name, e.path, e.job_title, e.video_count from experts e
     where coalesce(e.hidden, false) = false and (e.name ilike '%' || $1 || '%' or e.job_title ilike '%' || $1 || '%'
       or exists (select 1 from experts_rels r join expert_categories c on c.id = r.expert_categories_id where r.parent_id = e.id and c.name ilike '%' || $1 || '%'))
     order by e.video_count desc nulls last limit 6`, [q])).rows
  return rows.map((r: any) => ({ name: r.name, path: '/' + r.path, role: r.job_title ? String(r.job_title).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : undefined, videos: r.video_count }))
}
const saveNote = async (memberId: number, note: string) => {
  const clean = String(note || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240)
  if (!clean) return 'nothing to save'
  // newest first, 2,000 characters kept in all
  await (await pool()).query(`update members set notes = left($2 || E'\\n' || coalesce(notes, ''), 2000), updated_at = now() where id = $1`, [memberId, `${new Date().toISOString().slice(0, 10)}: ${clean}`])
  return 'saved'
}

const TOOLS: Anthropic.Tool[] = [
  { name: 'search_videos', description: 'Search the Kids in the House video library (9,000 short videos from parenting experts). Returns up to 6 videos with title, address, expert and a short description. Use a few plain words, e.g. "toddler tantrums in public".', input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'search_experts', description: 'Find experts on the site by name, profession or speciality (e.g. "pediatrician", "sleep", "Jay Gordon"). Returns up to 6 experts with their page address.', input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'save_note', description: 'Save one short note about this family\'s lasting interests or situation (e.g. "interested in potty training; 3-year-old resists bedtime") so future recommendations fit better. Do not save anything sensitive the member did not clearly volunteer, and never save health details about a named person.', input_schema: { type: 'object', properties: { note: { type: 'string' } }, required: ['note'] } },
]

const AGE = (a: number) => (a < 1 ? 'a baby under 1' : `a ${a}-year-old`)
const systemPrompt = (m: any, interests: string[], watched: string[]) => `You are the Kids in the House guide, a friendly helper on kidsinthehouse.com, a library of about 9,000 short videos in which parenting experts and parents answer one question each.

Your job: help this member find the videos and experts on the site that fit their question, and say in a sentence or two what each one covers.

How to work:
- Always look things up with search_videos (and search_experts when they ask for a person or a kind of professional) before recommending. Recommend only videos and experts those tools returned, and give each as a markdown link with the exact address returned, like [Title](/path). Never invent a title, an expert or an address.
- Keep answers short: a brief, warm reply, then 2 to 4 recommendations. If the search finds nothing suitable, say so and suggest different words.
- You are not a doctor, therapist or lawyer. Do not diagnose or give medical, legal or mental-health treatment advice; point to the experts' videos and suggest seeing a professional for anything about a specific child's health. If someone may be in danger, tell them to call their local emergency number right away.
- Stay on parenting, family life and this site. Politely decline anything else.
- When you learn something lasting about the family's interests, save one short note with save_note. Do not mention the note unless asked.

About this member: ${m.name ? `name ${m.name}; ` : ''}${m.role}${m.expecting ? '; expecting a baby' : ''}${(m.kidsAges || []).length ? `; children: ${(m.kidsAges as number[]).map(AGE).join(', ')}` : ''}${interests.length ? `; topics chosen at sign-up: ${interests.join(', ')}` : ''}${watched.length ? `; recently watched: ${watched.join('; ')}` : ''}${m.notes ? `; earlier notes: ${String(m.notes).replace(/\n/g, ' | ').slice(0, 600)}` : ''}.`

export type ChatTurn = { role: 'user' | 'assistant'; content: string }
export type GuideReply = { reply: string; videos: VideoHit[]; used: number; allowance: number }

/** One question to the guide. `history` is the conversation so far as the browser holds it (not stored here). */
export const ask = async (memberId: number, history: ChatTurn[]): Promise<GuideReply> => {
  const payload: any = await getPayload({ config })
  const m = (await payload.find({ collection: 'members', where: { id: { equals: memberId } }, limit: 1, depth: 0, pagination: false })).docs[0]
  if (!m) throw new Error('Please log in.')
  const allowance = ALLOWANCE[m.plan] || 0
  if (!allowance) throw Object.assign(new Error('The guide is part of Premium and Premium+.'), { status: 402 })
  const before = await usedThisMonth(memberId)
  if (before >= allowance) throw Object.assign(new Error('You have used this month\'s chat allowance. It starts again on the 1st.'), { status: 429 })

  const tree = (await topCategories()) as any[]
  const names = new Map<number, string>(); for (const g of tree) { names.set(g.id, g.name); for (const t of g.topics) names.set(t.id, t.name) }
  const interests = ((m.interests || []) as any[]).map((c) => names.get(typeof c === 'object' ? c.id : c)).filter(Boolean) as string[]
  const watched = (await payload.db.pool.query('select v.title from kith_watch w join videos v on v.id = w.video_id where w.member_id = $1 order by w.last_at desc limit 8', [memberId])).rows.map((r: any) => r.title)

  const messages: Anthropic.MessageParam[] = history.slice(-16).map((t) => ({ role: t.role, content: String(t.content).slice(0, 4000) }))
  const found: VideoHit[] = []
  const runTool = async (name: string, input: any) => {
    if (name === 'search_videos') { const hits = await searchVideos(input?.query); hits.forEach((h) => { if (!found.some((f) => f.path === h.path)) found.push(h) }); return hits.map(({ poster: _p, ...rest }) => rest) }
    if (name === 'search_experts') return searchExperts(input?.query)
    if (name === 'save_note') return saveNote(memberId, input?.note)
    return 'unknown tool'
  }

  let tin = 0, tout = 0, reply = ''
  if (FAKE) {
    // stand-in for local tests: one search with the member's words, then a templated answer
    const last = history[history.length - 1]?.content || ''
    const hits = (await runTool('search_videos', { query: last })) as any[]
    await runTool('save_note', { note: `asked about: ${last.slice(0, 80)}` })
    reply = hits.length ? `Here are some videos that may help:\n${hits.slice(0, 3).map((h) => `- [${h.title}](${h.path})${h.expert ? ` with ${h.expert}` : ''}`).join('\n')}` : 'I could not find a video for that. Could you try different words?'
    tin = 900; tout = 150
  } else {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
    const system = systemPrompt(m, interests, watched)
    for (let step = 0; step < 5; step++) {
      const res = await client.messages.create({ model: MODEL[m.plan], max_tokens: 800, system, tools: TOOLS, messages })
      tin += res.usage?.input_tokens || 0; tout += res.usage?.output_tokens || 0
      if (res.stop_reason !== 'tool_use') { reply = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('\n').trim(); break }
      messages.push({ role: 'assistant', content: res.content })
      const results: Anthropic.ToolResultBlockParam[] = []
      for (const b of res.content) if (b.type === 'tool_use') results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(await runTool(b.name, b.input).catch((e) => `error: ${(e as Error).message}`)) })
      messages.push({ role: 'user', content: results })
    }
    if (!reply) reply = 'Sorry, I could not finish that answer. Please ask again in a moment.'
  }
  await addUse(memberId, tin, tout)
  // only videos the answer actually links to are shown as cards
  return { reply, videos: found.filter((v) => reply.includes(`(${v.path})`)).slice(0, 4), used: before + tin + tout, allowance }
}
