import React from 'react'
import VideoPlayer from './VideoPlayer'
import { videoFiles } from '@/lib/video'
import { VIDEO_CDN } from '@/lib/urls'

/** Server wrapper: looks up the video's files, then renders the click-to-play player. */
export default async function Video({ videoId, poster, title }: { videoId?: string | null; poster?: string; title: string }) {
  const files = await videoFiles(videoId)
  if (!files) return null
  return <VideoPlayer hls={files.hls} mp4={files.mp4} poster={poster || `${VIDEO_CDN}/source/${videoId}/thumb_270p_0.jpg`} title={title} videoId={videoId} />
}
