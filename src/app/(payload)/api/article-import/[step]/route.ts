import { getPayload } from 'payload'
import config from '@payload-config'
import { applyHeadings, checkLinks, makePicture, pictureOn, prepare, readSource, review, reviewOn, toEditor, type Report } from '@/lib/article-import'

/**
 * Article import for the admin (editors and administrators only), one request per step so none runs long:
 *   POST start    { url } or { name, kind, content, pictures }  → saves a draft, returns its id
 *   POST review   { id }                                         → formatting check, links, topic, tags, description
 *   POST picture  { id, prompt? }                                → makes and attaches the featured picture
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 300
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } })

const staff = async (req: Request) => {
  const payload: any = await getPayload({ config })
  const { user } = await payload.auth({ headers: req.headers })
  return user && ['admin', 'editor'].includes(user.role) ? { payload, user } : null
}
const fromName = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace('#', String(n)))

async function topicList(payload: any) {
  const res = await payload.find({ collection: 'categories', where: { level: { less_than_equal: 1 } }, limit: 500, depth: 0, pagination: false })
  const byId = new Map<number, any>(res.docs.map((c: any) => [c.id, c]))
  const label = (c: any) => { const p = c.parent ? byId.get(typeof c.parent === 'object' ? c.parent.id : c.parent) : null; return p ? `${p.name} › ${c.name}` : c.name }
  return res.docs.map((c: any) => ({ id: c.id, label: label(c) }))
}

async function load(payload: any, user: any, id: number) {
  const doc = await payload.findByID({ collection: 'posts', id, draft: true, depth: 0, user, overrideAccess: false })
  const report = doc?.importReport as Report | undefined
  if (!report) throw new Error('This post was not imported.')
  return { doc, report }
}
const save = (payload: any, user: any, id: number, data: any) => payload.update({ collection: 'posts', id, draft: true, data, user, overrideAccess: false, context: { importStep: true } })

async function runReview(payload: any, user: any, id: number, doc: any, report: Report) {
  const links = await checkLinks(report.links)
  const topics = await topicList(payload)
  const { review: r } = await review({ title: report.notes?.includes('titleFromFile') ? '' : doc.title, html: report.html!, links, topics: topics.map((t: any) => t.label) })
  const fixed = applyHeadings(report.html!, r.headings, r.paragraphs)
  const topic = r.topic ? topics.find((t: any) => t.label.toLowerCase() === r.topic!.toLowerCase()) : undefined
  const broken = links.filter((l) => !l.ok).map((l) => `Link "${l.text}" (${l.href}) ${l.status ? `answers ${l.status}` : l.description || 'could not be reached'}.`)
  const data: any = { content: await toEditor(payload, fixed.html) }
  const changes = [...report.changes, ...fixed.made]
  if (r.title && report.notes?.includes('titleFromFile')) { data.title = r.title.slice(0, 200); changes.push('Title taken from the article text. Check it.') }
  if (!doc.primaryCategory && topic) { data.primaryCategory = topic.id; data.topicSource = 'auto'; changes.push(`Topic chosen: ${topic.label}.`) }
  if (!doc.seo?.description && r.description) { data.seo = { ...(doc.seo || {}), description: r.description, keywords: doc.seo?.keywords || r.tags.join(', ') }; changes.push('Search description and keywords written.') }
  data.importReport = { ...report, status: pictureOn() ? 'picture' : 'ready', changes, issues: [...broken, ...r.issues], links, html: undefined, picture: { ...report.picture, status: pictureOn() ? 'waiting' : 'off', prompt: r.imagePrompt, alt: r.imageAlt, fileName: r.fileName } }
  await save(payload, user, id, data)
  return json({ ok: true })
}

export async function POST(req: Request, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params
  const who = await staff(req)
  if (!who) return json({ error: 'Please log in to the admin as an editor or administrator.' }, 401)
  const { payload, user } = who
  let body: any
  try { body = await req.json() } catch { return json({ error: 'Bad request.' }, 400) }

  try {
    if (step === 'start') {
      const src = await readSource(body.url ? { url: String(body.url) } : { html: { content: String(body.content || ''), name: String(body.name || 'article'), kind: body.kind === 'text' ? 'text' : 'html' } })
      const p = prepare(src.html)
      if (p.words < 50) throw new Error('The file has almost no text. Is it the right file?')
      const pictures = p.pictures + (Number(body.pictures) || 0)
      const title = (p.title || fromName(String(body.name || '')) || 'Imported article').slice(0, 200)
      const changes = [
        p.title ? 'The title was taken from the document and removed from the body.' : 'The document had no title line: the title was made from the file name. Check it.',
        ...(pictures ? [`${plural(pictures, 'The picture', '# pictures')} in the file ${pictures === 1 ? 'was' : 'were'} left out of the body.`] : []),
        ...p.promoted.map((t) => `"${t}" was a bold line: now a heading (H2).`),
      ]
      const report: Report = {
        status: reviewOn() ? 'checking' : 'ready', source: src.source, importedAt: new Date().toISOString(), words: p.words, changes,
        issues: reviewOn() ? [] : ['The AI check is off (ANTHROPIC_API_KEY is not set): headings, topic, tags and description were not checked.'],
        links: p.links, picture: { status: pictureOn() ? 'waiting' : 'off' }, notes: p.title ? [] : ['titleFromFile'], html: p.html,
      }
      const doc = await payload.create({ collection: 'posts', draft: true, data: { title, content: await toEditor(payload, p.html), importReport: report, _status: 'draft' }, user, overrideAccess: false, context: { importStep: true } })
      return json({ id: doc.id, review: reviewOn(), picture: pictureOn() })
    }

    const id = Number(body.id)
    if (!Number.isInteger(id) || id <= 0) return json({ error: 'Which post?' }, 400)

    if (step === 'review') {
      const { doc, report } = await load(payload, user, id)
      if (!report.html) return json({ ok: true, already: true })
      try { return await runReview(payload, user, id, doc, report) } catch (e) {
        const error = (e as Error).message.slice(0, 300)
        // keep the cleaned body so the check can be run again from the report
        await save(payload, user, id, { importReport: { ...report, status: 'ready', issues: [`The AI check did not finish: ${error}`, ...report.issues.filter((i) => !i.startsWith('The AI check did not finish'))] } })
        return json({ error: `The check did not finish: ${error}` }, 502)
      }
    }


    if (step === 'picture') {
      if (!pictureOn()) return json({ error: 'Pictures are off: OPENAI_API_KEY is not set.' }, 503)
      const { doc, report } = await load(payload, user, id)
      const prompt = String(body.prompt || report.picture?.prompt || `A realistic photograph illustrating an article titled "${doc.title}" for parents.`).slice(0, 4000)
      const alt = report.picture?.alt || doc.title
      const fileName = report.picture?.fileName || 'article-picture'
      try {
        const data = await makePicture(prompt)
        const media = await payload.create({ collection: 'media', data: { alt }, file: { data, mimetype: 'image/jpeg', name: `${fileName}.jpg`, size: data.length }, user, overrideAccess: false })
        await save(payload, user, id, { imageUpload: media.id, importReport: { ...report, status: 'ready', picture: { ...report.picture, prompt, status: 'done', mediaId: media.id, error: undefined } } })
        return json({ ok: true, mediaId: media.id })
      } catch (e) {
        const error = (e as Error).message.slice(0, 300)
        await save(payload, user, id, { importReport: { ...report, status: 'ready', picture: { ...report.picture, prompt, status: 'error', error } } })
        return json({ error: `The picture could not be made: ${error}` }, 502)
      }
    }
    return json({ error: 'Not found.' }, 404)
  } catch (e) {
    console.error('article import', step, (e as Error).message)
    return json({ error: (e as Error).message.slice(0, 400) }, 400)
  }
}
