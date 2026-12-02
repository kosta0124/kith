import { db, topCategories, topVideosIn, trendingVideos } from './data'
import { poster } from './urls'

/**
 * Video recommendations for a signed-in member's home page.
 *
 * Simple and explainable on purpose: each row has a reason the member can read. Rows come from, in this order,
 * what they watched lately, the ages of their children, the topics they chose at sign-up, and what is popular.
 * Videos already watched are left out, a video appears in one row only, and each row is a daily-changing pick
 * from the most watched videos of its topic, so the page does not look the same every visit. Four videos per row (one line on the home page).
 */
type Card = { id: number; title: string; path: string; poster?: string; duration?: string; expert?: string; job?: string }
export type Row = { title: string; link?: string; videos: Card[] }

const AGE_GROUP = (age: number) => (age < 1 ? 'baby' : age <= 2 ? 'toddler' : age <= 4 ? 'preschooler' : age <= 12 ? 'elementary' : 'teenager')
const FOR_CHILD: Record<string, string> = { baby: 'For your baby', toddler: 'For your toddler', preschooler: 'For your preschooler', elementary: 'For your school-age child', teenager: 'For your teen' }
const clock = (s?: number | null) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : undefined)
const plainText = (s?: string | null) => (s ? s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 70) : undefined)
const card = (v: any): Card => ({ id: v.id, title: v.title, path: v.path, poster: poster(v), duration: clock(v.duration), expert: v.expert && typeof v.expert === 'object' ? v.expert.name : undefined, job: v.expert && typeof v.expert === 'object' ? plainText(v.expert.jobTitle) : undefined })
const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()

/** Deterministic shuffle: the same member sees the same order for a day, then a new one. */
const shuffled = <T,>(list: T[], seed: number) => {
  const a = [...list]; let x = (seed * 2654435761) >>> 0 || 1
  for (let i = a.length - 1; i > 0; i--) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; const j = x % (i + 1); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

export const homeFor = async (memberId: number): Promise<{ name: string; plan: string; rows: Row[] } | null> => {
  const p: any = await db()
  const m = (await p.find({ collection: 'members', where: { id: { equals: memberId } }, limit: 1, depth: 0, pagination: false })).docs[0]
  if (!m) return null
  const [tree, watchedRows] = await Promise.all([
    topCategories(),
    p.db.pool.query(`select w.video_id, v.primary_category_id from kith_watch w join videos v on v.id = w.video_id where w.member_id = $1 order by w.last_at desc limit 300`, [memberId]).then((r: any) => r.rows as { video_id: number; primary_category_id: number | null }[]),
  ])
  // every topic by id, with its group and (for subtopics) its topic
  const info = new Map<number, { id: number; name: string; path: string; level: number; topicId?: number }>()
  for (const g of tree as any[]) {
    info.set(g.id, { id: g.id, name: g.name, path: g.path, level: 0 })
    for (const t of g.topics) { info.set(t.id, { id: t.id, name: t.name, path: t.path, level: 1 }); for (const s of t.subtopics) info.set(s.id, { id: s.id, name: s.name, path: s.path, level: 2, topicId: t.id }) }
  }
  const groupByPath = new Map((tree as any[]).map((g) => [g.path, g]))
  const watched = new Set<number>((watchedRows as { video_id: number }[]).map((r) => r.video_id))
  const day = Math.floor(Date.now() / 86400000)

  const plans: { title: string; link?: string; ids: number[] }[] = []
  const add = (title: string, catId: number | undefined) => { const c = catId ? info.get(catId) : undefined; if (c && !plans.some((x) => x.ids[0] === c.id)) plans.push({ title, link: '/' + c.path, ids: [c.id] }) }

  // 1. what they watched lately (the topic of the last videos, two at most)
  const recentTopics: number[] = []
  for (const r of watchedRows as { video_id: number; primary_category_id: number | null }[]) { const c = r.primary_category_id ? info.get(r.primary_category_id) : undefined; const t = c ? (c.level === 2 ? c.topicId! : c.id) : undefined; if (t && info.get(t)?.level === 1 && !recentTopics.includes(t)) recentTopics.push(t); if (recentTopics.length === 2) break }
  for (const t of recentTopics) add(`Because you watched ${info.get(t)!.name}`, t)
  // 2. their children
  if (m.role === 'parent') {
    if (m.expecting) add('While you are expecting', groupByPath.get('pregnancy')?.id)
    const groups = [...new Set(((m.kidsAges || []) as number[]).slice().sort((a, b) => a - b).map(AGE_GROUP))]
    for (const g of groups) add(FOR_CHILD[g], groupByPath.get(g)?.id)
  }
  // 3. topics chosen at sign-up: specific topics first, then whole age groups
  const interests = ((m.interests || []) as any[]).map((c) => (typeof c === 'object' ? c.id : c)).map((id) => info.get(id)).filter(Boolean) as { id: number; name: string; level: number }[]
  for (const c of interests.filter((c) => c.level === 1).slice(0, 4)) add(`More on ${c.name}`, c.id)
  for (const c of interests.filter((c) => c.level === 0).slice(0, 3)) add(`From ${titleCase(c.name)}`, c.id)

  const used = new Set<number>()
  const rows: Row[] = []
  const lists = await Promise.all(plans.slice(0, 7).map((pl) => topVideosIn(pl.ids, 40)))
  plans.slice(0, 7).forEach((pl, i) => {
    const pick = shuffled(lists[i].filter((v: any) => !watched.has(v.id) && !used.has(v.id)), memberId + day + i).slice(0, 4)
    if (pick.length >= 3) { pick.forEach((v: any) => used.add(v.id)); rows.push({ title: pl.title, link: pl.link, videos: pick.map(card) }) }
  })
  // 4. always: what other parents watch most
  const popular = (await trendingVideos(40) as any[]).filter((v) => !watched.has(v.id) && !used.has(v.id)).slice(0, 4)
  if (popular.length >= 3) rows.push({ title: 'Popular with parents', link: '/playlists', videos: popular.map(card) })
  return { name: m.name, plan: m.plan as string, rows }
}
