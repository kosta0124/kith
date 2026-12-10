'use client'
/**
 * QA report shown above an imported blog post: what the import changed, what needs the editor's attention,
 * every link with its check, and the featured picture's description with a button to make a new one.
 */
import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useState } from 'react'

const box: React.CSSProperties = { margin: '0 0 28px', padding: '16px 20px', border: '1px solid var(--theme-elevation-150)', borderRadius: 4, background: 'var(--theme-elevation-50)' }
const h: React.CSSProperties = { margin: '14px 0 6px', fontSize: 14, fontWeight: 600 }
const ul: React.CSSProperties = { margin: 0, paddingLeft: 18 }

async function call(step: string, body: unknown) {
  const res = await fetch(`/api/article-import/${step}`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `The step failed (${res.status}).`)
  return data
}

export function ImportReport() {
  const report = useFormFields(([fields]) => fields?.importReport?.value) as any
  const { id } = useDocumentInfo()
  const [prompt, setPrompt] = useState<string>(report?.picture?.prompt || '')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  if (!report || typeof report !== 'object') return null

  const act = async (step: 'review' | 'picture') => {
    setBusy(step); setError('')
    try { await call(step, step === 'picture' ? { id, prompt } : { id }); window.location.reload() } catch (e) { setError((e as Error).message); setBusy('') }
  }
  const pic = report.picture || {}
  const issues: string[] = report.issues || []
  const links: any[] = report.links || []
  const broken = links.filter((l) => l.ok === false).length
  const when = report.importedAt ? new Date(report.importedAt).toLocaleString() : ''

  return (
    <details open style={box}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
        Import report{issues.length ? ` · ${issues.length} to check` : ' · nothing flagged'}{broken ? ` · ${broken} broken link${broken > 1 ? 's' : ''}` : ''}
      </summary>
      <p style={{ margin: '6px 0 0', color: 'var(--theme-elevation-500)', fontSize: 13 }}>From {report.source} · {report.words} words · {when}. Only this admin page shows this report.</p>

      {report.html && (
        <p style={{ margin: '10px 0 0' }}>The check has not run yet. <button type="button" className="btn btn--style-secondary btn--size-small" style={{ margin: 0 }} disabled={Boolean(busy)} onClick={() => act('review')}>{busy === 'review' ? 'Checking… (up to a minute)' : 'Run the check'}</button></p>
      )}

      {issues.length > 0 && (<><div style={h}>Needs your attention</div><ul style={ul}>{issues.map((t, i) => <li key={i}>{t}</li>)}</ul></>)}

      {report.changes?.length > 0 && (<><div style={h}>What the import changed</div><ul style={ul}>{report.changes.map((t: string, i: number) => <li key={i}>{t}</li>)}</ul></>)}

      <div style={h}>Links ({links.length})</div>
      {links.length ? (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ textAlign: 'left' }}><th style={{ padding: '3px 6px' }}>Words linked</th><th style={{ padding: '3px 6px' }}>Address</th><th style={{ padding: '3px 6px' }}>Check</th><th style={{ padding: '3px 6px' }}>Page</th></tr></thead>
          <tbody>{links.map((l, i) => (
            <tr key={i} style={{ borderTop: '1px solid var(--theme-elevation-100)' }}>
              <td style={{ padding: '3px 6px' }}>{l.text}</td>
              <td style={{ padding: '3px 6px', wordBreak: 'break-all' }}><a href={l.href} target="_blank" rel="noreferrer">{l.href}</a></td>
              <td style={{ padding: '3px 6px', color: l.ok === false ? 'var(--theme-error-500)' : undefined }}>{l.ok === undefined ? 'not checked' : l.ok ? 'works' : `broken${l.status ? ` (${l.status})` : ''}`}</td>
              <td style={{ padding: '3px 6px', color: 'var(--theme-elevation-500)' }}>{l.title || ''}</td>
            </tr>))}
          </tbody>
        </table>
      ) : <p style={{ margin: 0 }}>The article has no links.</p>}

      <div style={h}>Featured picture</div>
      {pic.status === 'off' ? <p style={{ margin: 0 }}>Pictures are not made automatically yet (OPENAI_API_KEY is not set in Vercel). Add one in Featured image.</p> : (
        <>
          {pic.status === 'done' && <p style={{ margin: '0 0 6px' }}>Made from the description below and set as the featured image. To try again, edit the description and press the button.</p>}
          {pic.status === 'error' && <p style={{ margin: '0 0 6px', color: 'var(--theme-error-500)' }}>The picture could not be made: {pic.error}</p>}
          {pic.status === 'waiting' && <p style={{ margin: '0 0 6px' }}>No picture yet.</p>}
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} style={{ width: '100%', padding: 8, border: '1px solid var(--theme-elevation-150)', borderRadius: 3, background: 'var(--theme-input-bg)', color: 'var(--theme-text)', font: 'inherit', fontSize: 13 }} />
          <button type="button" className="btn btn--style-secondary btn--size-small" style={{ margin: '6px 0 0' }} disabled={Boolean(busy) || !prompt.trim()} onClick={() => act('picture')}>
            {busy === 'picture' ? 'Making the picture… (up to a minute)' : pic.status === 'done' ? 'Make a new picture' : 'Make the picture'}
          </button>
          <span style={{ marginLeft: 10, fontSize: 12, color: 'var(--theme-elevation-500)' }}>Save your other changes first: the page reloads when the picture is ready.</span>
        </>
      )}
      {error && <p role="alert" style={{ margin: '8px 0 0', color: 'var(--theme-error-500)' }}>{error}</p>}
    </details>
  )
}
