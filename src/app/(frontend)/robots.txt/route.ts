import { SITE } from '@/lib/urls'

export function GET() {
  return new Response(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /search\n\nSitemap: ${SITE}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain' } })
}
