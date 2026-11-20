import mysql from 'mysql2/promise'

export const src = async () =>
  mysql.createConnection({ socketPath: '/run/mysqld/mysqld.sock', user: 'root', database: 'drupal', charset: 'utf8mb4', dateStrings: true, supportBigNumbers: true })

export type Conn = Awaited<ReturnType<typeof src>>
export const rows = async <T = any>(c: Conn, sql: string, params: any[] = []): Promise<T[]> => (await c.query(sql, params))[0] as T[]

/** "public://a/b.jpg" -> "a/b.jpg" */
export const fileUri = (uri?: string | null) => (uri ? uri.replace(/^public:\/\//, '') : undefined)
export const iso = (ts?: number | null) => (ts ? new Date(Number(ts) * 1000).toISOString() : undefined)
export const clean = (s?: string | null) => (s == null ? undefined : String(s).trim() || undefined)

/** Read one value out of a PHP-serialized Drupal metatag blob. */
export const metaValue = (data: Buffer | null | undefined, key: string): string | undefined => {
  if (!data) return undefined
  const marker = Buffer.from(`s:${Buffer.byteLength(key)}:"${key}";a:1:{s:5:"value";s:`)
  const at = data.indexOf(marker)
  if (at < 0) return undefined
  let i = at + marker.length
  let n = ''
  while (data[i] >= 48 && data[i] <= 57) n += String.fromCharCode(data[i++])
  if (data[i] !== 58 || data[i + 1] !== 34) return undefined
  const v = data.subarray(i + 2, i + 2 + Number(n)).toString('utf8').trim()
  if (!v || /\[[a-z_-]+:[^\]]+\]/i.test(v)) return undefined // unresolved Drupal token
  return v
}

export const seoFrom = (data?: Buffer | null) => {
  const seo = { title: metaValue(data, 'title'), description: metaValue(data, 'description'), keywords: metaValue(data, 'keywords') }
  return seo.title || seo.description || seo.keywords ? seo : undefined
}

/** Run async work over items with limited concurrency. */
export const pool = async <T>(items: T[], size: number, fn: (item: T, i: number) => Promise<void>) => {
  let next = 0
  let done = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      await fn(items[i], i)
      if (++done % 1000 === 0) console.log(`  ${done}/${items.length}`)
    }
  }
  await Promise.all(Array.from({ length: size }, worker))
}

/** Latest alias per Drupal source path (e.g. "node/12"), as a Map. */
export const aliasMap = async (c: Conn, likePrefix: string) => {
  const r = await rows<{ source: string; alias: string }>(c, `select a.source, a.alias from url_alias a join (select source, max(pid) pid from url_alias where source like ? group by source) m on m.pid=a.pid`, [likePrefix + '%'])
  return new Map(r.map((x) => [x.source, x.alias.replace(/^\/+|\/+$/g, '')]))
}
