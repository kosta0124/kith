'use client'
/**
 * "Import an article" box above the blog post list (editors and administrators).
 * Drop a Word file (or HTML / text file), or paste a Google Doc link: the site makes a draft with a clean body,
 * checks it, fills in the topic, tags and search description, makes the featured picture, then opens the draft.
 * Word files are converted here in the browser, so big pictures inside them never have to be uploaded.
 */
import { useAuth, useConfig } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

type State = 'waiting' | 'doing' | 'done' | 'skipped' | 'error'
const STEPS = ['Reading the article', 'Checking formatting, links, topic and description', 'Making the featured picture']

async function call(step: string, body: unknown) {
  const res = await fetch(`/api/article-import/${step}`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `The step failed (${res.status}).`)
  return data
}

async function readFile(file: File) {
  const ext = file.name.toLowerCase().split('.').pop() || ''
  if (ext === 'docx') {
    const mod: any = await import('mammoth')
    const mammoth = mod.default || mod
    let pictures = 0
    const out = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, {
      styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => p:fresh"],
      // pictures are left out of the body: count them, do not send them
      convertImage: mammoth.images.imgElement(() => { pictures++; return Promise.resolve({ src: '' }) }),
    })
    return { name: file.name, kind: 'html', content: String(out.value).replace(/<img[^>]*>/gi, ''), pictures }
  }
  if (ext === 'html' || ext === 'htm') {
    const text = await file.text()
    const pictures = (text.match(/<img\b/gi) || []).length
    return { name: file.name, kind: 'html', content: text.replace(/<img[^>]*>/gi, ''), pictures }
  }
  if (ext === 'txt' || ext === 'md') return { name: file.name, kind: 'text', content: await file.text(), pictures: 0 }
  if (['doc', 'pages', 'odt', 'rtf', 'pdf'].includes(ext)) throw new Error(`.${ext} files cannot be read. Save the article as Word (.docx) and upload that.`)
  throw new Error('Upload a Word file (.docx), an HTML file or a text file, or paste a Google Doc link.')
}

export function ImportArticle() {
  const { user } = useAuth()
  const { config } = useConfig()
  const router = useRouter()
  const [url, setUrl] = useState('')
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [states, setStates] = useState<State[] | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  if (!user || !['admin', 'editor'].includes((user as any).role)) return null
  const admin = config.routes?.admin || '/admin'

  const run = async (source: { file?: File; url?: string }) => {
    if (busy) return
    setBusy(true); setError(''); const st: State[] = ['doing', 'waiting', 'waiting']; setStates([...st])
    const mark = (i: number, s: State) => { st[i] = s; setStates([...st]) }
    let id: number | undefined
    try {
      const body = source.url ? { url: source.url } : await readFile(source.file!)
      const started = await call('start', body)
      id = started.id; mark(0, 'done')
      if (started.review) { mark(1, 'doing'); try { await call('review', { id }); mark(1, 'done') } catch (e) { mark(1, 'error'); setError((e as Error).message) } } else mark(1, 'skipped')
      if (started.picture && st[1] !== 'error') { mark(2, 'doing'); try { await call('picture', { id }); mark(2, 'done') } catch (e) { mark(2, 'error'); setError((e as Error).message) } } else mark(2, 'skipped')
      router.push(`${admin}/collections/posts/${id}`)
    } catch (e) {
      if (!id) mark(0, 'error')
      setError((e as Error).message); setBusy(false)
    }
  }

  const icon = (s: State) => (s === 'done' ? '✓' : s === 'doing' ? '…' : s === 'error' ? '✕' : s === 'skipped' ? '–' : '○')
  return (
    <div className="kith-import" style={{ margin: '0 0 24px', padding: '16px 20px', border: `1px dashed var(--theme-elevation-${over ? '500' : '200'})`, borderRadius: 4, background: over ? 'var(--theme-elevation-50)' : 'transparent' }}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) run({ file: f }) }}>
      <strong style={{ display: 'block', marginBottom: 6 }}>Import an article</strong>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <span>Drop a Word file here, or</span>
        <button type="button" className="btn btn--style-secondary btn--size-small" style={{ margin: 0 }} disabled={busy} onClick={() => input.current?.click()}>Choose a file</button>
        <input ref={input} type="file" accept=".docx,.html,.htm,.txt,.md" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run({ file: f }) }} />
        <span>or paste a Google Doc link</span>
        <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/document/d/…" disabled={busy}
          style={{ flex: '1 1 260px', minWidth: 200, padding: '6px 10px', border: '1px solid var(--theme-elevation-150)', borderRadius: 3, background: 'var(--theme-input-bg)', color: 'var(--theme-text)' }} />
        <button type="button" className="btn btn--style-primary btn--size-small" style={{ margin: 0 }} disabled={busy || !url.trim()} onClick={() => run({ url: url.trim() })}>Import</button>
      </div>
      <p style={{ margin: '8px 0 0', color: 'var(--theme-elevation-500)', fontSize: 13 }}>
        The site makes a draft: it cleans the formatting, turns subtitles into headings, checks the links, picks the topic, tags and search description, and makes the featured picture. You review it and press Publish.
      </p>
      {states && (
        <ol style={{ listStyle: 'none', margin: '12px 0 0', padding: 0 }}>
          {STEPS.map((s, i) => <li key={s} style={{ padding: '2px 0', color: states[i] === 'error' ? 'var(--theme-error-500)' : states[i] === 'waiting' || states[i] === 'skipped' ? 'var(--theme-elevation-400)' : undefined }}>{icon(states[i])} {s}{states[i] === 'doing' ? ' (this can take a minute)' : states[i] === 'skipped' ? ' (switched off)' : ''}</li>)}
        </ol>
      )}
      {error && <p role="alert" style={{ margin: '8px 0 0', color: 'var(--theme-error-500)' }}>{error}</p>}
    </div>
  )
}
