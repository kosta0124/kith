/**
 * Cleans an article's HTML (pasted from Google Docs or Word, or converted from an uploaded file) so it fits the
 * site's body editor. Used in the browser (paste) and on the server (article import), so it only uses the DOM
 * and never imports anything else.
 *
 * - the first heading, or a short all-bold first line, is the document's title: it is returned, and removed from
 *   the body when the Title box is empty or already holds the same words;
 * - pictures, screenshots and embeds are removed (the post has its own featured image) and counted;
 * - subtitles typed as a short bold or large line become H2 headings;
 * - Google's wrapping, empty lines, bold inside headings and underlined link text are dropped;
 * - H1 becomes H2, H5/H6 become H4 (the site's heading sizes are H2 to H4).
 */
const DROP = 'meta, style, script, link, title, img, picture, svg, video, audio, iframe, object, embed, canvas, figure'
const BLOCKS = 'p, div, h1, h2, h3, h4, h5, h6, li, blockquote'
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const same = (a: string, b: string) => norm(a).toLowerCase() === norm(b).toLowerCase()
const rename = (el: Element, tag: string) => { const n = el.ownerDocument.createElement(tag); while (el.firstChild) n.appendChild(el.firstChild); el.replaceWith(n); return n }
const unwrap = (el: Element) => el.replaceWith(...Array.from(el.childNodes))

const boldStyle = (el: Element) => { const w = (el.getAttribute('style') || '').match(/font-weight:\s*(\w+)/i)?.[1]; return Boolean(w && (w === 'bold' || Number(w) >= 600)) }
const bigStyle = (el: Element) => { const m = (el.getAttribute('style') || '').match(/font-size:\s*([\d.]+)(pt|px)/i); if (!m) return false; const pt = m[2] === 'px' ? Number(m[1]) * 0.75 : Number(m[1]); return pt >= 14 }
/** every piece of text in the element sits inside bold (or large) formatting */
const allEmphasised = (el: Element) => {
  const walker = el.ownerDocument.createTreeWalker(el, 4 /* text */)
  let any = false
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue
    any = true
    let p = n.parentElement, ok = false
    while (p && p !== el.parentElement) { if (/^(B|STRONG)$/.test(p.tagName) || boldStyle(p) || bigStyle(p)) { ok = true; break } p = p.parentElement }
    if (!ok) return false
  }
  return any
}
const looksLikeSubtitle = (el: Element) => {
  const t = norm(el.textContent || '')
  return el.tagName === 'P' && t.length >= 3 && t.length <= 120 && !/[.,:;]$/.test(t) && !el.querySelector('a') && allEmphasised(el)
}

export type CleanResult = { title: string; pictures: number; promoted: string[]; links: { href: string; text: string }[] }

export function cleanArticle(doc: Document, currentTitle: string): CleanResult {
  const body = doc.body
  const pictures = body.querySelectorAll('img, picture, svg').length
  body.querySelectorAll(DROP).forEach((el) => el.remove())
  // Google Docs wraps the whole paste in <b style="font-weight:normal" id="docs-internal-guid-…">
  body.querySelectorAll('b[id^="docs-internal-guid"]').forEach(unwrap)
  // a lone wrapping <div> (common in exported HTML) is not a block of its own
  while (body.children.length === 1 && body.firstElementChild?.tagName === 'DIV') unwrap(body.firstElementChild)
  // empty lines: Google separates blocks with <br> and empty paragraphs
  body.querySelectorAll(BLOCKS).forEach((el) => { if (!el.textContent?.trim()) el.remove() })
  Array.from(body.childNodes).forEach((n) => { if (n.nodeName === 'BR' || (n.nodeType === 3 && !n.textContent?.trim())) n.remove() })

  // the document's title: its first heading, or a short all-bold first line
  let title = ''
  const first = body.firstElementChild
  const titleLike = (el: Element) => el.tagName === 'H1' || ((/^H[2-6]$/.test(el.tagName) || looksLikeSubtitle(el)) && norm(el.textContent || '').length >= 20)
  if (first && titleLike(first)) {
    const text = norm(first.textContent || '')
    if (!currentTitle.trim()) { title = text; first.remove() }
    else if (same(text, currentTitle)) first.remove()
  }
  // subtitles typed as a short bold or large line
  const promoted: string[] = []
  Array.from(body.children).forEach((el) => { if (looksLikeSubtitle(el)) { promoted.push(norm(el.textContent || '')); rename(el, 'h2') } })

  // headings and links carry their own look: no bold, colour or underline inside them
  body.querySelectorAll('h1, h2, h3, h4, h5, h6, a').forEach((el) => {
    el.querySelectorAll('[style]').forEach((s) => s.removeAttribute('style'))
    el.querySelectorAll('b, strong, u').forEach(unwrap)
  })
  body.querySelectorAll('h1').forEach((h) => rename(h, 'h2'))
  body.querySelectorAll('h5, h6').forEach((h) => rename(h, 'h4'))

  const links = Array.from(body.querySelectorAll('a[href]')).map((a) => ({ href: a.getAttribute('href') || '', text: norm(a.textContent || '') })).filter((l) => /^https?:\/\//i.test(l.href))
  return { title, pictures, promoted, links }
}
