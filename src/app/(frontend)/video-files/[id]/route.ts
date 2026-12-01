import { NextResponse } from 'next/server'
import { videoFiles } from '@/lib/video'

/** Playable files for one video folder, for players that switch videos in the browser (playlists). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d{6,20}$/.test(id)) return NextResponse.json({ error: 'bad id' }, { status: 400 })
  const files = await videoFiles(id)
  return NextResponse.json(files, { headers: { 'Cache-Control': 'public, s-maxage=604800, stale-while-revalidate=86400' } })
}
