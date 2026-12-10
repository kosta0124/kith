'use client'
/**
 * Paste clean-up for the body editor.
 *
 * Articles usually arrive as Google Docs or Word files and are pasted in whole. The editor already keeps headings,
 * lists, bold, italics and links; this step removes what does not belong in a post before the editor sees it:
 * - the document's title (the first heading) goes into the Title box when that box is empty, and out of the body;
 * - pasted pictures and screenshots are left out (the post has its own featured image, and the picture button adds
 *   one on purpose), so no upload window pops up;
 * - Google's wrapping, empty lines, bold inside headings and underlined link text are dropped;
 * - H1, H5 and H6 become the heading sizes the site uses (H2 to H4).
 */
import { createClientFeature } from '@payloadcms/richtext-lexical/client'
import { useLexicalComposerContext } from '@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext'
import { $generateNodesFromDOM } from '@payloadcms/richtext-lexical/lexical/html'
import { $insertNodes, COMMAND_PRIORITY_HIGH, PASTE_COMMAND } from '@payloadcms/richtext-lexical/lexical'
import { toast, useForm, useFormFields } from '@payloadcms/ui'
import { useEffect, useRef } from 'react'

const DROP = 'meta, style, script, link, title, img, picture, svg, video, audio, iframe, object, embed, canvas, figure'
const BLOCKS = 'p, div, h1, h2, h3, h4, h5, h6, li, blockquote'
const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase()
const rename = (el: Element, tag: string) => { const n = el.ownerDocument.createElement(tag); while (el.firstChild) n.appendChild(el.firstChild); el.replaceWith(n); return n }
const unwrap = (el: Element) => el.replaceWith(...Array.from(el.childNodes))

export function cleanPastedHtml(html: string, currentTitle: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const body = doc.body
  const pictures = body.querySelectorAll('img, picture, svg, figure img').length
  body.querySelectorAll(DROP).forEach((el) => el.remove())
  // Google Docs wraps the whole paste in <b style="font-weight:normal" id="docs-internal-guid-…">
  body.querySelectorAll('b[id^="docs-internal-guid"]').forEach(unwrap)
  // headings and links carry their own look: no bold, colour or underline inside them
  body.querySelectorAll('h1, h2, h3, h4, h5, h6, a').forEach((el) => {
    el.querySelectorAll('[style]').forEach((s) => s.removeAttribute('style'))
    el.querySelectorAll('b, strong, u').forEach(unwrap)
  })
  // empty lines: Google separates blocks with <br> and empty paragraphs
  body.querySelectorAll(BLOCKS).forEach((el) => { if (!el.textContent?.trim()) el.remove() })
  Array.from(body.childNodes).forEach((n) => { if (n.nodeName === 'BR' || (n.nodeType === 3 && !n.textContent?.trim())) n.remove() })
  // the first heading is the document's title
  let title = ''
  const first = body.firstElementChild
  if (first && /^H[1-6]$/.test(first.tagName)) {
    const text = first.textContent?.replace(/\s+/g, ' ').trim() || ''
    if (first.tagName === 'H1' && !currentTitle.trim()) { title = text; first.remove() }
    else if (currentTitle.trim() && same(text, currentTitle)) first.remove()
  }
  body.querySelectorAll('h1').forEach((h) => rename(h, 'h2'))
  body.querySelectorAll('h5, h6').forEach((h) => rename(h, 'h4'))
  return { body, title, pictures }
}

function PasteCleanupPlugin() {
  const [editor] = useLexicalComposerContext()
  const titleField = useFormFields(([fields]) => fields?.title)
  const dispatch = useFormFields(([, d]) => d)
  const { setModified } = useForm()
  const latest = useRef({ titleField, dispatch, setModified })
  latest.current = { titleField, dispatch, setModified }

  useEffect(() => editor.registerCommand(PASTE_COMMAND, (event) => {
    const data = (event as ClipboardEvent).clipboardData
    const html = data?.getData('text/html')
    // copies from inside the editor, and plain text, keep the editor's own handling
    if (!html || data?.types.includes('application/x-lexical-editor')) return false
    const { titleField: tf, dispatch: send, setModified: touched } = latest.current
    const hasTitle = tf !== undefined
    const { body, title, pictures } = cleanPastedHtml(html, hasTitle ? String(tf?.value ?? '') : 'x')
    event.preventDefault()
    editor.update(() => { $insertNodes($generateNodesFromDOM(editor, body)) })
    const notes: string[] = []
    if (title && hasTitle) { send({ type: 'UPDATE', path: 'title', value: title }); touched(true); notes.push('The document title went into the Title box.') }
    if (pictures) notes.push(`${pictures === 1 ? 'A picture was' : `${pictures} pictures were`} left out of the pasted text. Use the featured image, or the picture button in the toolbar.`)
    if (notes.length) toast.info(notes.join(' '))
    return true
  }, COMMAND_PRIORITY_HIGH), [editor])
  return null
}

export const PasteCleanupClient = createClientFeature({ plugins: [{ Component: PasteCleanupPlugin, position: 'normal' }] })
