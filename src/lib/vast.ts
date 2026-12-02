/**
 * A small VAST client for one pre-roll ad before a video (free members only).
 *
 * Reads a VAST 2/3/4 tag, follows wrappers (up to four), picks an MP4 file, and reports the standard events
 * (impression, start, quartiles, complete, skip, click) to the addresses the tag lists. It plays plain linear video
 * ads. Networks that require Google's IMA player or VPAID scripts need that player instead; see PROGRESS.md.
 * The tag address comes from NEXT_PUBLIC_VAST_TAG; without it nothing here runs.
 */
export type Ad = { media: string; impressions: string[]; tracking: Record<string, string[]>; click?: string; clickTracking: string[]; errors: string[]; skipAfter?: number }

const text = (el: Element | null | undefined) => (el?.textContent || '').trim()
const seconds = (hms?: string | null) => { const m = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(hms || ''); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : undefined }
const fill = (url: string) => url
  .replace(/\[(?:CACHEBUSTING|CACHEBUSTER|timestamp|random)\]|%%CACHEBUSTER%%/gi, String(Math.floor(Math.random() * 1e10)))
  .replace(/\[(?:REFERRER_URL|PAGEURL|page_url|description_url)\]/gi, encodeURIComponent(window.location.href))

export const ping = (urls: string[] | undefined) => { for (const u of urls || []) { try { new Image().src = fill(u) } catch { /* a lost ping must not break playback */ } } }

export const loadAd = async (tag: string, depth = 0, inherited?: Pick<Ad, 'impressions' | 'tracking' | 'clickTracking' | 'errors'>): Promise<Ad | null> => {
  if (depth > 4) return null
  const res = await fetch(fill(tag), { credentials: 'omit' })
  if (!res.ok) return null
  const doc = new DOMParser().parseFromString(await res.text(), 'text/xml')
  const ad = doc.querySelector('Ad')
  if (!ad) return null
  const acc = { impressions: [...(inherited?.impressions || [])], tracking: { ...(inherited?.tracking || {}) } as Record<string, string[]>, clickTracking: [...(inherited?.clickTracking || [])], errors: [...(inherited?.errors || [])] }
  ad.querySelectorAll('Impression').forEach((e) => text(e) && acc.impressions.push(text(e)))
  ad.querySelectorAll('Error').forEach((e) => text(e) && acc.errors.push(text(e)))
  ad.querySelectorAll('Linear TrackingEvents Tracking').forEach((e) => { const ev = e.getAttribute('event') || ''; if (ev && text(e)) (acc.tracking[ev] ||= []).push(text(e)) })
  ad.querySelectorAll('Linear VideoClicks ClickTracking').forEach((e) => text(e) && acc.clickTracking.push(text(e)))
  const wrapper = ad.querySelector('Wrapper VASTAdTagURI')
  if (wrapper && text(wrapper)) return loadAd(text(wrapper), depth + 1, acc)
  const linear = ad.querySelector('InLine Linear')
  if (!linear) return null
  // an MP4 the browser can play directly, as close to 720 lines as there is
  const files = [...linear.querySelectorAll('MediaFile')].filter((m) => /mp4/i.test(m.getAttribute('type') || '') && text(m)).map((m) => ({ url: text(m), h: Number(m.getAttribute('height')) || 0 }))
  if (!files.length) return null
  files.sort((a, b) => Math.abs(a.h - 720) - Math.abs(b.h - 720))
  return { ...acc, media: files[0].url, click: text(linear.querySelector('VideoClicks ClickThrough')) || undefined, skipAfter: seconds(linear.getAttribute('skipoffset')) }
}

/** Ads are for signed-in members on the Free plan. Visitors (their three free videos) and paid members get none. */
export const adTag = () => {
  const tag = process.env.NEXT_PUBLIC_VAST_TAG
  if (!tag || typeof document === 'undefined') return null
  const c = document.cookie.split(';').map((x) => x.trim())
  return c.includes('kith_m=1') && c.includes('kith_p=free') ? tag : null
}
