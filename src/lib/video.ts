import { VIDEO_CDN } from './urls'

export type VideoFiles = { hls: string; mp4: { label: string; src: string }[] }

/**
 * Finds the playable files for a video folder in the bucket. The folder's master playlist names the
 * renditions ("{id}_{name}_720p.m3u8"); the MP4 copies sit beside them under the same base name.
 * Read on the server, so the browser needs no cross-origin permission from CloudFront.
 */
export async function videoFiles(videoId?: string | null): Promise<VideoFiles | null> {
  if (!videoId) return null
  const dir = `${VIDEO_CDN}/source/${encodeURIComponent(videoId)}`
  const files: VideoFiles = { hls: `${dir}/index.m3u8`, mp4: [] }
  try {
    const res = await fetch(files.hls, { next: { revalidate: 604800 }, signal: AbortSignal.timeout(8000) })
    if (!res.ok) return files
    const text = await res.text()
    const found = new Map<number, string>()
    for (const m of text.matchAll(/^(?:.*\/)?([^\/\s]+)_(\d{3,4})p\.m3u8\s*$/gm)) found.set(Number(m[2]), m[1])
    files.mp4 = [...found.entries()].sort((a, b) => b[0] - a[0]).map(([h, base]) => ({ label: `${h}p`, src: `${dir}/${encodeURIComponent(base)}_${h}p.mp4` }))
  } catch {
    // CDN unreachable from the server: the player falls back to the HLS address
  }
  return files
}
