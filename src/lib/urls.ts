export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.kidsinthehouse.com').replace(/\/$/, '')
export const VIDEO_CDN = (process.env.NEXT_PUBLIC_VIDEO_CDN || 'https://d1kw3mr4aru3di.cloudfront.net').replace(/\/$/, '')
export const LEGACY_FILES = (process.env.NEXT_PUBLIC_LEGACY_FILES || 'https://www.kidsinthehouse.com/sites/default/files').replace(/\/$/, '')
/** Theme images, styles and fonts carried over from the old site (copied into public/theme). */
export const THEME = (process.env.NEXT_PUBLIC_THEME || '/theme').replace(/\/$/, '')

const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/')
/** Image carried over from the old site (path under the files directory), or an uploaded media doc. */
export const img = (legacy?: string | null, upload?: any): string | undefined =>
  (upload && typeof upload === 'object' && upload.url) || (legacy ? `${LEGACY_FILES}/${enc(legacy)}` : undefined)
export const hls = (videoId?: string | null) => (videoId ? `${VIDEO_CDN}/source/${videoId}/index.m3u8` : undefined)
export const poster = (v: { videoId?: string | null; thumbnail?: string | null; thumbnailUpload?: any }) =>
  img(undefined, v.thumbnailUpload) || (v.videoId ? `${VIDEO_CDN}/source/${v.videoId}/thumb_270p_0.jpg` : img(v.thumbnail))
export const href = (path?: string | null) => '/' + (path || '').replace(/^\/+/, '')
export const abs = (path?: string | null) => SITE + href(path)
export const duration = (s?: number | null) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '')
export const isoDuration = (s?: number | null) => (s ? `PT${Math.floor(s / 60)}M${Math.round(s % 60)}S` : undefined)
export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '')
const ENT: Record<string, string> = { reg: '\u00ae', trade: '\u2122', copy: '\u00a9', mdash: '\u2014', ndash: '\u2013', hellip: '\u2026', eacute: '\u00e9', uuml: '\u00fc', ouml: '\u00f6' }
export const strip = (html?: string | null, max = 160) => {
  const t = (html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&(reg|trade|copy|mdash|ndash|hellip|eacute|uuml|ouml);/g, (_m, n) => ENT[n]).replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, ' ').trim()
  return max && t.length > max ? t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : t
}
/** Make links and images in old HTML work on the new site. */
export const fixHtml = (html?: string | null) =>
  (html || '')
    // a few old pages were written with server-side code: keep the theme path it printed, drop the rest
    .replace(/<\?php\s+print\s+(?:drupal_get_path\(\s*'theme'\s*,\s*'kith'\s*\)|path_to_theme\(\))\s*;?\s*\?>/g, THEME)
    .replace(/<\?php[\s\S]*?\?>/g, '')
    .replace(/(src|href)=(["'])\/?sites\/all\/themes\/kith\//gi, `$1=$2${THEME}/`)
    .replace(/\son(?:click|load|mouseover|mouseout)=(["'])[\s\S]*?\1/gi, '')
    .replace(/(href|src)=(["'])https?:\/\/(?:www\.)?kidsinthehouse\.com\/sites\/default\/files\//gi, `$1=$2${LEGACY_FILES}/`)
    .replace(/(href|src)=(["'])\/sites\/default\/files\//gi, `$1=$2${LEGACY_FILES}/`)
    .replace(/(href)=(["'])https?:\/\/(?:www\.)?kidsinthehouse\.com(\/[^"']*)?\2/gi, (_m, a, q, p) => `${a}=${q}${p || '/'}${q}`)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
