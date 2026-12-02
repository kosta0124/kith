import { getPayload } from 'payload'
import config from '@payload-config'
import { advance, begin, jobFor, pipelineOn, start } from '@/lib/video-pipeline'

/** Video upload steps for the admin (editors and administrators only): begin, start, status. */
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } })

const staff = async (req: Request) => {
  const payload: any = await getPayload({ config })
  const { user } = await payload.auth({ headers: req.headers })
  return user && ['admin', 'editor'].includes(user.role) ? payload : null
}
const view = (j: any) => (j ? { status: j.status, videoId: j.video_id, percent: j.percent, transcodeDone: j.transcode_done, transcriptDone: j.transcript_done, note: j.note, suggested: j.suggested } : null)

export async function GET(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (action !== 'status') return json({ error: 'Not found.' }, 404)
  if (!(await staff(req))) return json({ error: 'Please log in to the admin.' }, 401)
  const docId = Number(new URL(req.url).searchParams.get('doc'))
  if (!Number.isInteger(docId) || docId <= 0) return json({ on: pipelineOn(), job: null })
  try { return json({ on: pipelineOn(), job: view(pipelineOn() ? await advance(docId) : await jobFor(docId)) }) } catch (e) {
    console.error('video pipeline status', (e as Error).message)
    return json({ on: pipelineOn(), job: view(await jobFor(docId)), error: `Could not check AWS: ${(e as Error).message.slice(0, 200)}` })
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  const payload = await staff(req)
  if (!payload) return json({ error: 'Please log in to the admin.' }, 401)
  if (!pipelineOn()) return json({ error: 'Video upload is not switched on yet: the AWS access key and the MediaConvert role have not been set up for this site.' }, 503)
  const body = await req.json().catch(() => ({}))
  const docId = Number(body.docId)
  if (!Number.isInteger(docId) || docId <= 0) return json({ error: 'Save the video first.' }, 400)
  const exists = (await payload.db.pool.query('select 1 from videos where id = $1', [docId])).rowCount
  if (!exists) return json({ error: 'This video does not exist.' }, 404)
  try {
    if (action === 'begin') {
      const type = String(body.type || '')
      if (!/^video\//.test(type)) return json({ error: 'Please choose a video file (MP4 or MOV).' }, 400)
      if (Number(body.size) > 5 * 1024 ** 3) return json({ error: 'The file is larger than 5 GB.' }, 400)
      return json(await begin(docId, String(body.fileName || 'video.mp4'), type))
    }
    if (action === 'start') return json({ job: view(await start(docId)) })
  } catch (e) {
    console.error('video pipeline', action, (e as Error).message)
    return json({ error: (e as Error).message.slice(0, 300) }, 502)
  }
  return json({ error: 'Not found.' }, 404)
}

/** Local tests only (VIDEO_PIPELINE_FAKE=1): stands in for the S3 address the browser sends the file to. */
export async function PUT(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  if (action !== 'fake-upload' || process.env.VIDEO_PIPELINE_FAKE !== '1') return json({ error: 'Not found.' }, 404)
  await req.arrayBuffer()
  return new Response(null, { status: 200 })
}
