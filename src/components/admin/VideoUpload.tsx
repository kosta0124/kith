'use client'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useDocumentInfo } from '@payloadcms/ui'

/**
 * "Upload the video file" on the video's admin page. The file goes from the browser straight to the S3 bucket;
 * the page then shows the transcoding and the transcript as they finish and what was filled in on the video.
 */
type Job = { status: string; videoId: string; percent: number | null; transcodeDone: boolean; transcriptDone: boolean; note: string | null; suggested: { topic?: string; tags?: string[]; expert?: string } | null }
const box: React.CSSProperties = { border: '1px solid var(--theme-elevation-150)', borderRadius: 4, padding: '14px 16px', background: 'var(--theme-elevation-50)', marginBottom: 24 }
const small: React.CSSProperties = { fontSize: 13, color: 'var(--theme-elevation-600)', margin: '6px 0 0' }

export function VideoUpload() {
  const { id } = useDocumentInfo()
  const [on, setOn] = useState<boolean | null>(null)
  const [job, setJob] = useState<Job | null>(null)
  const [sent, setSent] = useState<number | null>(null)
  const [error, setError] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const check = useCallback(async () => {
    if (!id) return
    try {
      const d = await fetch(`/api/video-pipeline/status?doc=${id}`, { cache: 'no-store', credentials: 'include' }).then((r) => r.json())
      setOn(Boolean(d.on)); setJob(d.job); if (d.error) setError(d.error)
      if (d.job?.status === 'processing') timer.current = setTimeout(check, 8000)
    } catch { /* try again on the next visit */ }
  }, [id])
  useEffect(() => { check(); return () => { if (timer.current) clearTimeout(timer.current) } }, [check])

  const post = async (action: string, body: unknown) => {
    const r = await fetch(`/api/video-pipeline/${action}`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({ error: 'Something went wrong.' }))
    if (!r.ok) throw new Error(d.error || 'Something went wrong.')
    return d
  }
  const upload = async (file: File) => {
    setError(''); setSent(0)
    try {
      const { url } = await post('begin', { docId: id, fileName: file.name, type: file.type || 'video/mp4', size: file.size })
      await new Promise<void>((resolve, reject) => {
        const x = new XMLHttpRequest()
        x.open('PUT', url); x.setRequestHeader('content-type', file.type || 'video/mp4')
        x.upload.onprogress = (e) => e.lengthComputable && setSent(Math.round((e.loaded / e.total) * 100))
        x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`The upload was refused (${x.status}).`)))
        x.onerror = () => reject(new Error('The upload was interrupted. Check the connection and try again.'))
        x.send(file)
      })
      const d = await post('start', { docId: id })
      setJob(d.job); setSent(null)
      timer.current = setTimeout(check, 4000)
    } catch (e) { setError((e as Error).message); setSent(null) }
  }

  if (!id) return <div style={box}><strong>Video file</strong><p style={small}>Save the video as a draft first (a title is enough); the upload button appears here afterwards.</p></div>
  if (on === null) return null
  const working = sent !== null || job?.status === 'processing'
  return (
    <div style={box}>
      <strong>Video file</strong>
      {!on && <p style={small}>Uploading from here is not switched on yet (the AWS access key and the MediaConvert role are not set up). Until then, place the files in the bucket by hand and type the folder name into “Video Id”.</p>}
      {on && !working && (
        <p style={{ margin: '8px 0 0' }}>
          <input type="file" accept="video/*" aria-label="Choose the video file" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f) }} />
          {job?.status === 'ready' && <span style={small}> Choosing another file replaces this video’s files.</span>}
        </p>
      )}
      {sent !== null && <p style={small}>Uploading… {sent}%. Keep this page open.</p>}
      {job?.status === 'processing' && (
        <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 14 }}>
          <li>File received.</li>
          <li>{job.transcodeDone ? 'Video versions made (720p, 540p, 360p, 270p).' : `Making the video versions… ${job.percent != null ? job.percent + '%' : ''}`}</li>
          <li>{job.transcriptDone ? 'Transcript written.' : 'Writing the transcript…'}</li>
        </ul>
      )}
      {job?.status === 'ready' && (
        <p style={small}>
          Done: video id <strong>{job.videoId}</strong>, length and transcript were filled in{job.suggested?.topic ? <>; suggested topic <strong>{job.suggested.topic}</strong></> : null}{job.suggested?.tags?.length ? <>; suggested tags: {job.suggested.tags.join(', ')}</> : null}{job.suggested?.expert ? <>; expert found by name: <strong>{job.suggested.expert}</strong></> : null}. Empty fields were filled for you. <a href="" onClick={(e) => { e.preventDefault(); window.location.reload() }}>Reload the page</a> to see them, check the topic, tags and expert, then publish.
        </p>
      )}
      {job?.status === 'failed' && <p style={{ ...small, color: 'var(--theme-error-500)' }}>{job.note || 'The video could not be processed.'} Choose the file again to retry.</p>}
      {job?.note && job.status !== 'failed' && <p style={small}>{job.note}</p>}
      {error && <p style={{ ...small, color: 'var(--theme-error-500)' }}>{error}</p>}
    </div>
  )
}
export default VideoUpload
