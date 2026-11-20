import { SOURCES, STATIC, CHUNK, query, xml, loc } from '@/lib/sitemap'

export const revalidate = 3600

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const m = (await params).name.match(/^([a-z]+)-(\d+)\.xml$/)
  if (!m || !SOURCES[m[1]]) return new Response('Not found', { status: 404 })
  const rows = await query(`select path, updated_at from (${SOURCES[m[1]]}) s order by path limit ${CHUNK} offset ${(Number(m[2]) - 1) * CHUNK}`)
  const extra = m[1] === 'pages' && m[2] === '1' ? STATIC.map((path) => ({ path, updated_at: null })) : []
  const urls = [...extra, ...rows].map((r) => `<url><loc>${loc(r.path)}</loc>${r.updated_at ? `<lastmod>${new Date(r.updated_at).toISOString()}</lastmod>` : ''}</url>`)
  return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`)
}
