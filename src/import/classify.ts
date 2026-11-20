/* Files blog posts that have no topic under the best-matching topic by keyword score.
   Usage: KITH_IMPORT=1 npx payload run src/import/classify.ts -- [--dry] */
import { getPayload } from 'payload'
import config from '../payload.config'

const dry = process.argv.includes('--dry')
const payload = await getPayload({ config })
const pg = (payload.db as any).pool
const STOP = new Set('and the for with your you from that this what when how why are can not have has into about tips advice child children kids kid parents parent parenting family families help helping getting dealing being having more most best good new first after before over under their them they its our who will should does make making other issues general related using talking teaching understanding common questions choosing finding keeping'.split(' '))
const norm = (s: string) => ' ' + s.toLowerCase().replace(/&amp;/g, '&').replace(/<[^>]+>/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim() + ' '
const AGE: [RegExp, string][] = [[/ (pregnan\w*|prenatal|trimester|expecting|childbirth|labor and delivery) /g, 'pregnancy'], [/ (adopt\w*|foster\w*) /g, 'adoption'], [/ (bab(y|ies)|infants?|newborns?|breastfeed\w*|diapers?) /g, 'baby'], [/ (toddlers?|potty|tantrums?) /g, 'toddler'], [/ (preschool\w*|pre k|daycare) /g, 'preschooler'], [/ (elementary|grade school|school age\w*|tweens?) /g, 'elementary'], [/ (teen\w*|adolescen\w*|high school|college|puberty) /g, 'teenager'], [/ (autis\w*|adhd|special needs|dyslexia|disabilit\w*|aba therapy) /g, 'special-needs']]

const cats = ((await pg.query(`select id, name, path, level, parent_id from categories`)).rows as any[]).map((c) => ({ ...c, level: Number(c.level) }))
const byId = new Map(cats.map((c) => [c.id, c]))
const root = (c: any): any => (c.parent_id ? root(byId.get(c.parent_id)) : c)
const topics = cats.filter((c) => c.level > 0).map((c) => ({ ...c, phrase: norm(c.name), words: [...new Set(norm(c.name).trim().split(' ').filter((w) => w.length > 3 && !STOP.has(w)))], group: root(c).path }))
const groups = new Map(cats.filter((c) => c.level === 0).map((c) => [c.path, c]))
const count = (hay: string, needle: string, cap: number) => { let n = 0, i = 0; while (n < cap && (i = hay.indexOf(needle, i)) >= 0) { n++; i += needle.length }; return n }

const posts = (await pg.query(`select id, title, left(coalesce(body_html,''), 30000) body from posts where _status='published' and primary_category_id is null`)).rows as any[]
const tally = new Map<string, number>()
let done = 0
for (const p of posts) {
  const title = norm(p.title); const body = norm(p.body).slice(0, 8000)
  const age = new Map<string, number>()
  for (const [re, g] of AGE) { const n = (title.match(re)?.length ?? 0) * 4 + Math.min(6, body.match(re)?.length ?? 0); if (n) age.set(g, n) }
  const topAge = [...age.entries()].sort((a, b) => b[1] - a[1])[0]
  let best: any = null, bestScore = 0
  for (const t of topics) {
    if (!t.words.length) continue
    const phraseHits = count(title, t.phrase, 1) * 20 + count(body, t.phrase, 3) * 6
    let titleHits = 0, s = phraseHits
    for (const w of t.words) { const th = count(title, ` ${w} `, 1) + count(title, ` ${w}s `, 1); titleHits += th; s += th * 5 + count(body, ` ${w}`, 5) }
    if (!s || (!phraseHits && titleHits < Math.min(2, t.words.length))) continue
    s = s / Math.sqrt(t.words.length)
    if (topAge && t.group === topAge[0]) s *= 1.6
    else if (t.group !== 'all-parents' && topAge) s *= 0.6
    if (t.level === 2) s *= 1.1
    if (s > bestScore) { bestScore = s; best = t }
  }
  const chosen = (bestScore >= 25 ? best : topAge && topAge[1] >= 4 ? groups.get(topAge[0]) : null) ?? groups.get('all-parents')
  tally.set(chosen.level === 0 ? `(age group) ${chosen.path}` : root(chosen).path, (tally.get(chosen.level === 0 ? `(age group) ${chosen.path}` : root(chosen).path) ?? 0) + 1)
  if (dry) { if (done % 60 === 0) console.log(`${bestScore.toFixed(0).padStart(3)}  ${p.title.slice(0, 70).padEnd(70)} -> ${chosen.path}`) }
  else await payload.update({ collection: 'posts', id: p.id, data: { primaryCategory: chosen.id, categories: [chosen.id], topicSource: 'auto' }, context: { skipRevalidate: true }, depth: 0 })
  done++
}
console.log(`${dry ? 'would file' : 'filed'} ${done} posts`); console.log([...tally.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${String(v).padStart(5)}  ${k}`).join('\n'))
process.exit(0)
