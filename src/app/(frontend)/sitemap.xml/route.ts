import { SOURCES, CHUNK, query, xml } from '@/lib/sitemap'
import { SITE } from '@/lib/urls'

export const revalidate = 3600

export async function GET() {
  const parts: string[] = []
  for (const [name, sql] of Object.entries(SOURCES)) {
    const n = Number((await query(`select count(*)::int as path, null as updated_at from (${sql}) s`))[0].path)
    for (let i = 1; i <= Math.max(1, Math.ceil(n / CHUNK)); i++) parts.push(`<sitemap><loc>${SITE}/sitemap/${name}-${i}.xml</loc></sitemap>`)
  }
  return xml(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${parts.join('')}</sitemapindex>`)
}
