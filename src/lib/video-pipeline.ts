import { S3Client, PutObjectCommand, CopyObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { MediaConvertClient, CreateJobCommand, GetJobCommand } from '@aws-sdk/client-mediaconvert'
import { TranscribeClient, StartTranscriptionJobCommand, GetTranscriptionJobCommand } from '@aws-sdk/client-transcribe'
import { getPayload } from 'payload'
import config from '@payload-config'

/**
 * New-video pipeline: an editor picks a file on the video's admin page, the browser sends it straight to S3,
 * AWS MediaConvert makes the same set of files the existing videos have, AWS Transcribe writes the transcript,
 * and the video record is filled in (video id, length, transcript, suggested topic and tags).
 *
 *   s3://{bucket}/incoming/{id}/{file}            the uploaded original
 *   s3://{bucket}/source/{id}/index.m3u8          HLS stream, with index_720p / _540p / _360p / _270p
 *   s3://{bucket}/source/{id}/index_720p.mp4 ...  MP4 files (the player's quality menu)
 *   s3://{bucket}/source/{id}/thumb_270p_0.jpg    poster picture
 *   s3://{bucket}/transcripts/{id}.json           AWS Transcribe output
 *
 * Switched on by S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION and MEDIACONVERT_ROLE_ARN (VIDEO_BUCKET if the
 * bucket is not "kith"). VIDEO_PIPELINE_FAKE=1 replaces AWS with a stand-in for local tests.
 * State lives in the table kith_video_jobs, one row per video record.
 */
const BUCKET = process.env.VIDEO_BUCKET || 'kith'
const REGION = process.env.VIDEO_REGION || process.env.S3_REGION || 'us-west-1'
const FAKE = process.env.VIDEO_PIPELINE_FAKE === '1'
export const pipelineOn = () => FAKE || Boolean(process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY && process.env.MEDIACONVERT_ROLE_ARN)
const creds = () => ({ region: REGION, credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID || '', secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '' } })
const s3 = () => new S3Client(creds())

const RENDITIONS = [{ h: 720, w: 1280, max: 3000000 }, { h: 540, w: 960, max: 1800000 }, { h: 360, w: 640, max: 1000000 }, { h: 270, w: 480, max: 500000 }]
const videoOut = (r: (typeof RENDITIONS)[number]) => ({ Width: r.w, Height: r.h, CodecSettings: { Codec: 'H_264', H264Settings: { RateControlMode: 'QVBR', QvbrSettings: { QvbrQualityLevel: 7 }, MaxBitrate: r.max, SceneChangeDetect: 'TRANSITION_DETECTION' } } })
const audioOut = () => ({ AudioSourceName: 'Audio Selector 1', CodecSettings: { Codec: 'AAC', AacSettings: { Bitrate: 96000, CodingMode: 'CODING_MODE_2_0', SampleRate: 48000 } } })

/** MediaConvert job: the HLS stream, the MP4 files and two still pictures, named like the existing library. */
export const jobSettings = (videoId: string, uploadKey: string) => ({
  Role: process.env.MEDIACONVERT_ROLE_ARN,
  UserMetadata: { site: 'kidsinthehouse', videoId },
  Settings: {
    TimecodeConfig: { Source: 'ZEROBASED' },
    Inputs: [{ FileInput: `s3://${BUCKET}/${uploadKey}`, TimecodeSource: 'ZEROBASED', VideoSelector: {}, AudioSelectors: { 'Audio Selector 1': { DefaultSelection: 'DEFAULT' } } }],
    OutputGroups: [
      { Name: 'HLS', OutputGroupSettings: { Type: 'HLS_GROUP_SETTINGS', HlsGroupSettings: { Destination: `s3://${BUCKET}/source/${videoId}/index`, SegmentLength: 6, MinSegmentLength: 0 } },
        Outputs: RENDITIONS.map((r) => ({ NameModifier: `_${r.h}p`, ContainerSettings: { Container: 'M3U8', M3u8Settings: {} }, VideoDescription: videoOut(r), AudioDescriptions: [audioOut()], OutputSettings: { HlsSettings: {} } })) },
      { Name: 'MP4', OutputGroupSettings: { Type: 'FILE_GROUP_SETTINGS', FileGroupSettings: { Destination: `s3://${BUCKET}/source/${videoId}/index` } },
        Outputs: RENDITIONS.map((r) => ({ NameModifier: `_${r.h}p`, Extension: 'mp4', ContainerSettings: { Container: 'MP4', Mp4Settings: { MoovPlacement: 'PROGRESSIVE_DOWNLOAD' } }, VideoDescription: videoOut(r), AudioDescriptions: [audioOut()] })) },
      { Name: 'Stills', OutputGroupSettings: { Type: 'FILE_GROUP_SETTINGS', FileGroupSettings: { Destination: `s3://${BUCKET}/source/${videoId}/still` } },
        // one picture every 5 seconds, two at most: still.0000000.jpg (start) and still.0000001.jpg (5 s in)
        Outputs: [{ Extension: 'jpg', ContainerSettings: { Container: 'RAW' }, VideoDescription: { Width: 480, Height: 270, CodecSettings: { Codec: 'FRAME_CAPTURE', FrameCaptureSettings: { FramerateNumerator: 1, FramerateDenominator: 5, MaxCaptures: 2, Quality: 80 } } } }] },
    ],
  },
})

// ---- the outside world: AWS, or a stand-in for local tests ----
type Progress = { state: 'working' | 'done' | 'failed'; percent?: number; error?: string; durationSeconds?: number }
const fakeClock = new Map<string, number>()
const aws = {
  uploadUrl: async (key: string, contentType: string) => (FAKE ? `/api/video-pipeline/fake-upload?key=${encodeURIComponent(key)}` : getSignedUrl(s3(), new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }), { expiresIn: 3600 })),
  uploaded: async (key: string) => { if (FAKE) return true; try { await s3().send(new HeadObjectCommand({ Bucket: BUCKET, Key: key })); return true } catch { return false } },
  startTranscode: async (videoId: string, key: string) => { if (FAKE) { fakeClock.set(videoId, Date.now()); return `fake-mc-${videoId}` } return (await new MediaConvertClient(creds()).send(new CreateJobCommand(jobSettings(videoId, key) as any))).Job?.Id || '' },
  transcode: async (jobId: string, videoId: string): Promise<Progress> => {
    if (FAKE) { const ms = Date.now() - (fakeClock.get(videoId) || 0); return ms > 4000 ? { state: 'done', durationSeconds: 83 } : { state: 'working', percent: Math.round(ms / 40) } }
    const job = (await new MediaConvertClient(creds()).send(new GetJobCommand({ Id: jobId }))).Job
    if (job?.Status === 'COMPLETE') return { state: 'done', durationSeconds: Math.round((job.OutputGroupDetails?.[0]?.OutputDetails?.[0]?.DurationInMs || 0) / 1000) || undefined }
    if (job?.Status === 'ERROR' || job?.Status === 'CANCELED') return { state: 'failed', error: job.ErrorMessage || job.Status }
    return { state: 'working', percent: job?.JobPercentComplete }
  },
  poster: async (videoId: string) => {
    if (FAKE) return
    const copy = (n: string) => s3().send(new CopyObjectCommand({ Bucket: BUCKET, CopySource: `${BUCKET}/source/${videoId}/still.${n}.jpg`, Key: `source/${videoId}/thumb_270p_0.jpg`, ContentType: 'image/jpeg', MetadataDirective: 'REPLACE' }))
    try { await copy('0000001') } catch { await copy('0000000') } // very short videos only have the first picture
  },
  startTranscript: async (videoId: string, key: string) => {
    if (FAKE) return `fake-tr-${videoId}`
    const name = `kith-${videoId}`
    await new TranscribeClient(creds()).send(new StartTranscriptionJobCommand({ TranscriptionJobName: name, LanguageCode: 'en-US', Media: { MediaFileUri: `s3://${BUCKET}/${key}` }, OutputBucketName: BUCKET, OutputKey: `transcripts/${videoId}.json` }))
    return name
  },
  transcript: async (name: string, videoId: string): Promise<Progress & { text?: string }> => {
    if (FAKE) { const ms = Date.now() - (fakeClock.get(videoId) || 0); return ms > 6000 ? { state: 'done', text: 'When your baby will not sleep through the night, a calm bedtime routine helps. Put the baby down drowsy but awake, keep the room dark, and try a gentle sleep training method that fits your family. Naps during the day matter too.' } : { state: 'working' } }
    const job = (await new TranscribeClient(creds()).send(new GetTranscriptionJobCommand({ TranscriptionJobName: name }))).TranscriptionJob
    if (job?.TranscriptionJobStatus === 'FAILED') return { state: 'failed', error: job.FailureReason || 'failed' }
    if (job?.TranscriptionJobStatus !== 'COMPLETED') return { state: 'working' }
    const body = await (await s3().send(new GetObjectCommand({ Bucket: BUCKET, Key: `transcripts/${videoId}.json` }))).Body?.transformToString()
    return { state: 'done', text: JSON.parse(body || '{}')?.results?.transcripts?.[0]?.transcript || '' }
  },
}

// ---- state ----
export type Job = { video_doc_id: number; video_id: string; upload_key: string; status: string; media_job: string | null; transcribe_job: string | null; transcode_done: boolean; transcript_done: boolean; percent: number | null; note: string | null; suggested: any }
const pool = async () => ((await getPayload({ config })) as any).db.pool
export const jobFor = async (docId: number): Promise<Job | null> => (await (await pool()).query('select * from kith_video_jobs where video_doc_id = $1', [docId])).rows[0] || null
const save = async (docId: number, fields: Record<string, unknown>) => {
  const keys = Object.keys(fields)
  await (await pool()).query(`update kith_video_jobs set ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() where video_doc_id = $1`, [docId, ...keys.map((k) => fields[k])])
}

/** Step 1: reserve a video id and hand the browser an address to send the file to. */
export const begin = async (docId: number, fileName: string, contentType: string) => {
  const pg = await pool()
  let videoId = String(Date.now())
  while ((await pg.query('select 1 from videos where video_id = $1 union all select 1 from kith_video_jobs where video_id = $1', [videoId])).rowCount) videoId = String(Number(videoId) + 1)
  const safe = fileName.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'video.mp4'
  const key = `incoming/${videoId}/${safe}`
  await pg.query(
    `insert into kith_video_jobs (video_doc_id, video_id, upload_key, status) values ($1, $2, $3, 'uploading')
     on conflict (video_doc_id) do update set video_id = excluded.video_id, upload_key = excluded.upload_key, status = 'uploading', media_job = null, transcribe_job = null, transcode_done = false, transcript_done = false, percent = null, note = null, suggested = null, updated_at = now()`,
    [docId, videoId, key])
  return { videoId, url: await aws.uploadUrl(key, contentType) }
}

/** Step 2: the file has arrived; start the transcoding and the transcript. */
export const start = async (docId: number) => {
  const job = await jobFor(docId)
  if (!job) throw new Error('No upload was started for this video.')
  if (job.status !== 'uploading') return job
  if (!(await aws.uploaded(job.upload_key))) throw new Error('The file has not arrived in the bucket yet.')
  const media = await aws.startTranscode(job.video_id, job.upload_key)
  let transcribe: string | null = null; let note: string | null = null
  try { transcribe = await aws.startTranscript(job.video_id, job.upload_key) } catch (e) { note = `Transcript could not be started: ${(e as Error).message.slice(0, 200)}` }
  await save(docId, { status: 'processing', media_job: media, transcribe_job: transcribe, transcript_done: !transcribe, note })
  return jobFor(docId)
}

const STOP = new Set('the a an and or but of to in on for with at by from is are was were be been being it its this that these those you your yours we our they their them he she his her i me my so if then than as not no do does did have has had can could will would should may might just very really about into over out up down when what which who how why there here all any some more most other such only own same too also because while during before after again once their them yes okay well like know think going get got one two say says said thing things lot kind'.split(' '))
// old tags often hold an expert's name and letters ("West LCSW-C"): not a tag for another video
const CREDENTIALS = /\b(MD|PhD|PsyD|LCSW|LMFT|MFT|EdD|RN|MA|MS|MSW|DDS|JD|CLE|IBCLC|MPH|Esq|CPNP|FAAP)\b/
/** Topic and tags for a new video, taken from the videos whose words are closest to its transcript. */
/** The expert a new video belongs to, when the title, the file name or the opening words name exactly one of them. */
export const expertIn = async (...texts: string[]): Promise<{ id: number; name: string } | null> => {
  const hay = ' ' + texts.join(' ').toLowerCase().replace(/[^a-z]+/g, ' ') + ' '
  // names are stored like "Jay Gordon, MD": compare the part before the comma, whole words only
  const experts = (await (await pool()).query(`select id, name from experts where coalesce(hidden, false) = false`)).rows as { id: number; name: string }[]
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z]+/g, ' ').trim()
  const hits = experts.filter((e) => { const n = norm(String(e.name).split(',')[0]); return n.split(' ').length >= 2 && n.length >= 6 && hay.includes(` ${n} `) })
  return hits.length === 1 ? { id: hits[0].id, name: hits[0].name } : null
}

export const suggest = async (text: string): Promise<{ topicId?: number; topic?: string; tags: string[] }> => {
  const counts = new Map<string, number>()
  for (const w of text.toLowerCase().match(/[a-z]{4,}/g) || []) if (!STOP.has(w)) counts.set(w, (counts.get(w) || 0) + 1)
  const words = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w]) => w)
  if (!words.length) return { tags: [] }
  const pg = await pool()
  const vec = `to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'') || ' ' || coalesce(transcript,''))`
  const near = (await pg.query(
    `select v.primary_category_id as cat, v.keywords from videos v where v._status = 'published' and ${vec} @@ to_tsquery('english', $1) order by ts_rank(${vec}, to_tsquery('english', $1)) desc limit 20`, [words.join(' | ')])).rows as { cat: number | null; keywords: string | null }[]
  const top = <T,>(items: T[]) => { const m = new Map<T, number>(); items.forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]) }
  const cat = top(near.map((n) => n.cat).filter(Boolean) as number[])[0]?.[0]
  const tags = top(near.flatMap((n) => (n.keywords || '').split(',').map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t.length > 3 && t.length < 40 && /\s/.test(t) && !/^expert$/i.test(t) && !CREDENTIALS.test(t)))).filter(([, n]) => n >= 2).slice(0, 8).map(([t]) => t)
  const topic = cat ? (await pg.query('select name from categories where id = $1', [cat])).rows[0]?.name : undefined
  return { topicId: cat, topic, tags }
}

/** Step 3, called while the editor has the page open: look at AWS and move things on. */
export const advance = async (docId: number): Promise<Job | null> => {
  const job = await jobFor(docId)
  if (!job || job.status !== 'processing') return job
  const payload: any = await getPayload({ config })
  const fields: Record<string, unknown> = {}
  const doc: Record<string, unknown> = {}
  if (!job.transcode_done && job.media_job) {
    const p = await aws.transcode(job.media_job, job.video_id)
    if (p.state === 'failed') { await save(docId, { status: 'failed', note: `Transcoding failed: ${String(p.error).slice(0, 300)}` }); return jobFor(docId) }
    if (p.state === 'done') {
      await aws.poster(job.video_id).catch(() => { fields.note = 'The poster picture could not be made; upload a thumbnail on the video.' })
      doc.videoId = job.video_id
      if (p.durationSeconds) doc.duration = p.durationSeconds
      fields.transcode_done = true; fields.percent = 100
    } else fields.percent = p.percent ?? job.percent
  }
  if (!job.transcript_done && job.transcribe_job) {
    const t = await aws.transcript(job.transcribe_job, job.video_id)
    if (t.state === 'failed') { fields.transcript_done = true; fields.note = `Transcript failed: ${String(t.error).slice(0, 200)}` }
    if (t.state === 'done') {
      fields.transcript_done = true
      const current = await payload.findByID({ collection: 'videos', id: docId, depth: 0, draft: true })
      if (t.text) {
        const s: Awaited<ReturnType<typeof suggest>> & { expert?: string } = await suggest(t.text)
        const who = await expertIn(String(current.title || ''), job.upload_key.split('/').pop() || '', t.text.slice(0, 400))
        if (who) { s.expert = who.name; if (!current.expert) doc.expert = who.id }
        fields.suggested = JSON.stringify(s)
        // fill in only what the editor left empty
        if (!current.transcript) doc.transcript = t.text
        if (!current.keywords && s.tags.length) doc.keywords = s.tags.join(', ')
        if (!current.primaryCategory && s.topicId) doc.primaryCategory = s.topicId
      }
    }
  }
  if (Object.keys(doc).length) await payload.update({ collection: 'videos', id: docId, data: doc, draft: true, depth: 0, context: { skipRevalidate: true } })
  const transcodeDone = job.transcode_done || fields.transcode_done; const transcriptDone = job.transcript_done || fields.transcript_done
  if (transcodeDone && transcriptDone) fields.status = 'ready'
  if (Object.keys(fields).length) await save(docId, fields)
  return jobFor(docId)
}
