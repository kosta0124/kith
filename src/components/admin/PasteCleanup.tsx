'use client'
/**
 * Paste clean-up for the body editor.
 *
 * Articles usually arrive as Google Docs or Word files and are pasted in whole. The editor already keeps headings,
 * lists, bold, italics and links; this step removes what does not belong in a post before the editor sees it:
 * - the document's title (the first heading) goes into the Title box when that box is empty, and out of the body;
 * - pasted pictures and screenshots are left out (the post has its own featured image, and the picture button adds
 *   one on purpose), so no upload window pops up;
 * - subtitles typed as a short bold line become headings;
 * - Google's wrapping, empty lines, bold inside headings and underlined link text are dropped.
 * The rules live in lib/clean-html.ts, shared with the article import.
 */
import { createClientFeature } from '@payloadcms/richtext-lexical/client'
import { useLexicalComposerContext } from '@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext'
import { $generateNodesFromDOM } from '@payloadcms/richtext-lexical/lexical/html'
import { $insertNodes, COMMAND_PRIORITY_HIGH, PASTE_COMMAND } from '@payloadcms/richtext-lexical/lexical'
import { toast, useForm, useFormFields } from '@payloadcms/ui'
import { useEffect, useRef } from 'react'
import { cleanArticle } from '@/lib/clean-html'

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
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const { title, pictures } = cleanArticle(doc, hasTitle ? String(tf?.value ?? '') : 'x')
    event.preventDefault()
    editor.update(() => { $insertNodes($generateNodesFromDOM(editor, doc.body)) })
    const notes: string[] = []
    if (title && hasTitle) { send({ type: 'UPDATE', path: 'title', value: title }); touched(true); notes.push('The document title went into the Title box.') }
    if (pictures) notes.push(`${pictures === 1 ? 'A picture was' : `${pictures} pictures were`} left out of the pasted text. Use the featured image, or the picture button in the toolbar.`)
    if (notes.length) toast.info(notes.join(' '))
    return true
  }, COMMAND_PRIORITY_HIGH), [editor])
  return null
}

export const PasteCleanupClient = createClientFeature({ plugins: [{ Component: PasteCleanupPlugin, position: 'normal' }] })
