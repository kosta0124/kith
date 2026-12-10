/**
 * Article import: turns an uploaded Word file (or a shared Google Doc, or an HTML/text file) into a draft blog post.
 *
 * Three steps, each one request from the admin (so none runs long):
 *   start   read the file, clean it (lib/clean-html.ts), save a draft with the body and a QA report
 *   review  check every link, read the linked pages, then ask Claude to check the formatting (which lines are
 *           subtitles), pick the topic, tags and search description, list problems, and write the picture prompt.
 *           Formatting only: the author's words are never changed; problems are listed in the report.
 *   picture make the featured picture with OpenAI's image model and attach it.
 *
 * Switched on by ANTHROPIC_API_KEY (review) and OPENAI_API_KEY (picture); without them the start step still works.
 * IMPORT_MODEL and OPENAI_IMAGE_MODEL choose the models. IMPORT_FAKE=1 replaces both services in local tests.
 */
import Anthropic from '@anthropic-ai/sdk'
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { JSDOM } from 'jsdom'
import mammoth from 'mammoth'
import sharp from 'sharp'
import { cleanArticle } from './clean-html'

const FAKE = process.env.IMPORT_FAKE === '1'
const MODEL = process.env.IMPORT_MODEL || 'claude-sonnet-5-5'
const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-sunburst'
export const reviewOn = () => FAKE || Boolean(process.env.ANTHROPIC_API_KEY)
export const pictureOn = () => FAKE || Boolean(process.env.OPENAI_API_KEY)

export type LinkCheck = { href: string; text: string; status?: number; ok?: boolean; title?: string; description?: string }
export type Report = {
  status: 'checking' | 'picture' | 'ready' | 'error'
  source: string
  importedAt: string
  words: number
  changes: string[]
  issues: string[]
  links: LinkCheck[]
  picture?: { prompt?: string; alt?: string; fileName?: string; status: 'waiting' | 'done' | 'off' | 'error'; error?: string; mediaId?: number }
  notes?: string[]
  html?: string // the cleaned body, kept until the review has run
}

// ---------- 1. reading the file ----------
const MAX_BYTES = 15 * 1024 * 1024
const docId = (url: string) => url.match(/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([\w-]{20,})/)?.[1]

/**
 * The admin converts Word files in the browser (Vercel accepts at most 4.5 MB per request, and pictures make Word
 * files big), so the server mostly receives HTML. Google Doc links are fetched and converted here.
 */
export async function readSource(input: { file?: { data: Buffer; name: string }; url?: string; html?: { content: string; name: string; kind: 'html' | 'text' } }): Promise<{ html: string; source: string }> {
  if (input.html) {
    if (input.html.content.length > MAX_BYTES) throw new Error('The article is too long to import.')
    return { html: input.html.kind === 'text' ? textToHtml(input.html.content) : input.html.content, source: input.html.name.slice(0, 200) }
  }
  if (input.url) {
    const id = docId(input.url)
    if (!id) throw new Error('That address is not a Google Doc. Paste the link from the Share button, or upload the file.')
    const res = await fetch(`https://docs.google.com/document/d/${id}/export?format=docx`, { redirect: 'manual', signal: AbortSignal.timeout(20000) })
    if (res.status !== 200) throw new Error('The Google Doc could not be opened. Share it as "Anyone with the link can view", or download it as Word (.docx) and upload the file.')
    const data = Buffer.from(await res.arrayBuffer())
    return { html: await wordToHtml(data), source: input.url }
  }
  const f = input.file
  if (!f || !f.data.length) throw new Error('Choose a file or paste a Google Doc link.')
  if (f.data.length > MAX_BYTES) throw new Error('The file is larger than 15 MB. Remove big pictures from it, or save it as .docx again.')
  const ext = f.name.toLowerCase().split('.').pop() || ''
  if (ext === 'docx') return { html: await wordToHtml(f.data), source: f.name }
  if (ext === 'html' || ext === 'htm') return { html: f.data.toString('utf8'), source: f.name }
  if (ext === 'txt' || ext === 'md') return { html: textToHtml(f.data.toString('utf8')), source: f.name }
  if (ext === 'doc' || ext === 'pages' || ext === 'odt' || ext === 'rtf') throw new Error(`.${ext} files cannot be read. Save the article as Word (.docx) and upload that.`)
  throw new Error('Upload a Word file (.docx), an HTML file, or a text file.')
}

const wordToHtml = async (data: Buffer) => (await mammoth.convertToHtml({ buffer: data }, {
  styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => p:fresh"],
})).value

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function textToHtml(text: string) {
  const inline = (s: string) => esc(s).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
  return text.replace(/\r/g, '').split(/\n{2,}/).map((block) => {
    const b = block.trim(); if (!b) return ''
    const h = b.match(/^(#{1,6})\s+(.*)$/); if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`
    const lines = b.split('\n')
    if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ''))}</li>`).join('')}</ul>`
    if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('')}</ol>`
    return `<p>${lines.map(inline).join('<br>')}</p>`
  }).join('')
}

// ---------- 2. cleaning, and the body in the editor's format ----------
export function prepare(html: string, currentTitle = '') {
  const dom = new JSDOM(html)
  const r = cleanArticle(dom.window.document, currentTitle)
  const body = dom.window.document.body
  const words = (body.textContent || '').split(/\s+/).filter(Boolean).length
  return { ...r, words, html: body.innerHTML }
}

export async function toEditor(payload: any, html: string) {
  const field = payload.collections.posts.config.flattenedFields.find((f: any) => f.name === 'content')
  const editorConfig = field?.editor?.editorConfig ? editorConfigFactory.fromField({ field }) : await editorConfigFactory.default({ config: payload.config })
  return convertHTMLToLexical({ editorConfig, html, JSDOM })
}

/** the body's top-level blocks, numbered, for the formatting check */
function blocksOf(html: string) {
  const doc = new JSDOM(html).window.document
  return Array.from(doc.body.children).map((el, i) => {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    const bold = el.tagName === 'P' && el.querySelector('strong, b') ? ' (has bold)' : ''
    return `[${i}] <${el.tagName.toLowerCase()}>${bold} ${text.length > 220 ? text.slice(0, 220) + '…' : text}`
  }).join('\n')
}

/** apply the formatting check's decisions: which blocks are headings, and at which level */
export function applyHeadings(html: string, headings: { block: number; level: number }[], paragraphs: number[]) {
  const doc = new JSDOM(html).window.document
  const blocks = Array.from(doc.body.children)
  const made: string[] = []
  const rename = (el: Element, tag: string) => { const n = doc.createElement(tag); while (el.firstChild) n.appendChild(el.firstChild); el.replaceWith(n); return n }
  for (const h of headings) {
    const el = blocks[h.block]; const level = Math.min(4, Math.max(2, Math.round(h.level)))
    if (!el || !/^(P|H[2-4])$/.test(el.tagName) || el.tagName === `H${level}`) continue
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (!text || text.length > 140) continue
    const n = rename(el, `h${level}`)
    n.querySelectorAll('b, strong, u').forEach((x) => x.replaceWith(...Array.from(x.childNodes)))
    made.push(`"${text}" is now ${level === 2 ? 'a heading (H2)' : level === 3 ? 'a sub-heading (H3)' : 'a small heading (H4)'}.`)
  }
  for (const i of paragraphs) {
    const el = blocks[i]
    if (!el || !/^H[2-4]$/.test(el.tagName)) continue
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (text.length < 60) continue // only long "headings" that are really sentences
    rename(el, 'p'); made.push(`"${text.slice(0, 60)}…" was a heading but reads as a sentence: now a paragraph.`)
  }
  return { html: doc.body.innerHTML, made }
}

// ---------- 3. links: does each one work, and what is the page about ----------
const UA = 'Mozilla/5.0 (compatible; KidsInTheHouse-ArticleCheck/1.0; +https://www.kidsinthehouse.com)'
const meta = (html: string, name: string) => html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i'))?.[1] || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${name}["']`, 'i'))?.[1]
const decode = (s?: string) => (s ? new JSDOM(`<p>${s}</p>`).window.document.body.textContent?.replace(/\s+/g, ' ').trim().slice(0, 300) : undefined)

export async function checkLinks(links: { href: string; text: string }[]): Promise<LinkCheck[]> {
  const seen = new Set<string>()
  const unique = links.filter((l) => (seen.has(l.href) ? false : (seen.add(l.href), true))).slice(0, 15)
  return Promise.all(unique.map(async (l): Promise<LinkCheck> => {
    if (FAKE) return { ...l, status: 200, ok: true, title: `Page about ${l.text}` }
    try {
      const res = await fetch(l.href, { headers: { 'user-agent': UA, accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(8000) })
      const out: LinkCheck = { ...l, status: res.status, ok: res.ok }
      if (res.ok && (res.headers.get('content-type') || '').includes('html')) {
        const page = (await res.text()).slice(0, 400000)
        out.title = decode(meta(page, 'og:title') || page.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1])
        out.description = decode(meta(page, 'og:description') || meta(page, 'description'))
      }
      return out
    } catch (e) { return { ...l, ok: false, status: 0, description: (e as Error).name === 'TimeoutError' ? 'did not answer within 8 seconds' : 'could not be reached' } }
  }))
}

// ---------- 4. the check by Claude ----------
type Review = { title?: string; headings: { block: number; level: number }[]; paragraphs: number[]; topic?: string; tags: string[]; description: string; issues: string[]; imagePrompt: string; imageAlt: string; fileName: string }

const REVIEW_TOOL: Anthropic.Tool = {
  name: 'submit_review',
  description: 'Return the formatting decisions, listing details, problems found and the picture prompt for this article.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: "Only when the post has no proper title yet: the article's own title, as the author wrote it. Otherwise leave out." },
      headings: { type: 'array', description: 'Blocks that are subtitles and must be headings, or headings at the wrong level. level 2 = section, 3 = sub-section inside a section, 4 = rarely.', items: { type: 'object', properties: { block: { type: 'integer' }, level: { type: 'integer', enum: [2, 3, 4] } }, required: ['block', 'level'] } },
      paragraphs: { type: 'array', description: 'Blocks that are marked as headings but are really full sentences of body text.', items: { type: 'integer' } },
      topic: { type: 'string', description: 'The single best topic, copied exactly from the topic list.' },
      tags: { type: 'array', items: { type: 'string' }, description: '3 to 6 short lowercase tags readers would search for.' },
      description: { type: 'string', description: 'Search description: 140-160 characters, plain, specific, with the main keyword, no quotes, no clickbait.' },
      issues: { type: 'array', items: { type: 'string' }, description: 'Problems for the editor, one short sentence each: spelling or grammar mistakes (quote them), unclear or broken sentences, missing introduction or ending, medical or safety claims that need care, broken links, anything else that looks wrong. Do not list things that are fine.' },
      imagePrompt: { type: 'string', description: 'Prompt for the featured photograph (see the rules).' },
      imageAlt: { type: 'string', description: 'One plain sentence describing the picture for people who cannot see it.' },
      fileName: { type: 'string', description: 'Picture file name: 3-7 lowercase words joined by hyphens, from the main keyword, no extension.' },
    },
    required: ['headings', 'paragraphs', 'tags', 'description', 'issues', 'imagePrompt', 'imageAlt', 'fileName'],
  },
}

const SYSTEM = `You check articles submitted to Kids in the House, a parenting video and article site, before an editor publishes them. You never rewrite the author's text: you decide formatting, fill in listing details, list problems, and write a prompt for the featured photograph.

Formatting: the body is given as numbered blocks. Subtitles must be headings: a short line that introduces the paragraphs after it (often bold, often without a full stop) is a heading. Use level 2 for the article's main sections and level 3 only for sub-sections inside a level-2 section. Do not turn list items, lead-in phrases ending in a colon, quotes or single bold words into headings. Leave blocks that are already right out of your answer.

Picture: a realistic, cinematic photograph that shows the situation the article is about, in the way a parenting magazine would illustrate it. Use the article and the linked pages to understand what is being described or promoted (for example the kind of product or service), and show that kind of thing in use in an everyday family setting. Describe one clear scene: who (age, a few visual details), where, what they are doing, the mood, the light (natural, soft, time of day), and the camera (eye level, 35mm or 50mm lens, shallow depth of field). Wide 3:2 composition with room around the subject. Show products only as generic, unbranded versions. Never ask for text, logos, brand names, real people, celebrities, or anything unsafe; children are fully clothed, safe and supervised as fits their age.`

export async function review(input: { title: string; html: string; links: LinkCheck[]; topics: string[] }): Promise<{ review: Review; tokens: number }> {
  if (FAKE) {
    const doc = new JSDOM(input.html).window.document
    const headings = Array.from(doc.body.children).map((el, i) => ({ el, i })).filter(({ el }) => el.tagName === 'P' && /^(how|why|what|when|tips|the )/i.test(el.textContent || '') && (el.textContent || '').length < 80).map(({ i }) => ({ block: i, level: 2 }))
    return { tokens: 0, review: { headings, paragraphs: [], topic: input.topics.find((t) => /Technology|Family Life/.test(t)), tags: ['first phone', 'kids and technology', 'screen time'], description: 'How to choose a first phone for your child: device types, safety features to look for, and the family rules to agree on before the phone is switched on.', issues: ['Stand-in check (local test): no real review was made.'], imagePrompt: `Cinematic photograph illustrating: ${input.title}`, imageAlt: `Illustration for ${input.title}`, fileName: input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').split('-').filter(Boolean).slice(0, 6).join('-') } }
  }
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  const links = input.links.map((l, i) => `${i + 1}. "${l.text}" → ${l.href} — ${l.ok ? 'works' : `NOT WORKING (${l.status || 'no answer'})`}${l.title ? ` — page title: ${l.title}` : ''}${l.description ? ` — ${l.description}` : ''}`).join('\n') || '(no links)'
  const user = `Title in the post: ${input.title || '(none yet)'}

Topics to choose from (copy one exactly):
${input.topics.join('\n')}

Links in the article, with what each linked page says about itself:
${links}

Body blocks:
${blocksOf(input.html)}`
  const res = await client.messages.create({ model: MODEL, max_tokens: 2500, system: SYSTEM, tools: [REVIEW_TOOL], tool_choice: { type: 'tool', name: 'submit_review' }, messages: [{ role: 'user', content: user }] })
  const block = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
  if (!block) throw new Error('The check returned no answer.')
  const r = block.input as any
  return {
    tokens: (res.usage?.input_tokens || 0) + (res.usage?.output_tokens || 0),
    review: {
      title: typeof r.title === 'string' ? r.title.trim() : undefined,
      headings: Array.isArray(r.headings) ? r.headings.filter((h: any) => Number.isInteger(h?.block)) : [],
      paragraphs: Array.isArray(r.paragraphs) ? r.paragraphs.filter(Number.isInteger) : [],
      topic: typeof r.topic === 'string' ? r.topic.trim() : undefined,
      tags: Array.isArray(r.tags) ? r.tags.map(String).slice(0, 6) : [],
      description: String(r.description || '').trim().slice(0, 300),
      issues: Array.isArray(r.issues) ? r.issues.map(String).slice(0, 20) : [],
      imagePrompt: String(r.imagePrompt || '').trim(),
      imageAlt: String(r.imageAlt || '').trim().slice(0, 200),
      fileName: String(r.fileName || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'article-picture',
    },
  }
}

// ---------- 5. the picture ----------
const STYLE = 'Photorealistic cinematic photograph, natural soft light, shallow depth of field, true-to-life colors, candid unposed moment, high detail, landscape 3:2 composition. No text, no captions, no logos, no brand names or trademarks, no watermarks.'

export async function makePicture(prompt: string): Promise<Buffer> {
  if (FAKE) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1024"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f4c27a"/><stop offset="1" stop-color="#5b7fa6"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`
    return sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer()
  }
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: IMAGE_MODEL, prompt: `${prompt}\n\n${STYLE}`, size: '1536x1024', quality: 'high', output_format: 'jpeg', n: 1 }),
    signal: AbortSignal.timeout(170000),
  })
  const data: any = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error?.message ? `OpenAI: ${data.error.message}` : `OpenAI answered ${res.status}`)
  const b64 = data?.data?.[0]?.b64_json
  if (!b64) throw new Error('OpenAI returned no picture.')
  return Buffer.from(b64, 'base64')
}
