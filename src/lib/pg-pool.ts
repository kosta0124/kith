import pg from 'pg'

/**
 * Database pool that waits instead of failing when the database has no free connection.
 *
 * On Vercel many copies of the site run at once and each opens its own connections. In a burst of uncached pages
 * (a crawler, or the first minutes after a deploy) the database or its pooler refuses new connections for a moment,
 * and without this every such page answered 500. Here a refused connection is tried again a few times, with a short
 * growing pause, and a page waits for a free connection instead of failing (pool size: DB_POOL_MAX, default 10).
 * (A pool of 3 was tried on 2026-12-01: fine for 80 pages at once, but 150 at once queued past the time limit,
 * because on Vercel one copy of the site serves many requests at the same time.)
 */
const RETRYABLE = /max ?clients|too many (clients|connections)|connection slots|pool_size|EMAXCONN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EPIPE|timeout|Connection terminated|server login has been failing|no more connections allowed|unable to check out/i
const ATTEMPTS = Number(process.env.DB_CONNECT_ATTEMPTS) || 7

export class PatientPool extends pg.Pool {
  connect(cb?: any): any {
    const attempt = (n: number, done: (err: any, client?: any, release?: any) => void) => {
      super.connect((err: any, client: any, release: any) => {
        if (err && n + 1 < ATTEMPTS && RETRYABLE.test(`${err.message} ${err.code || ''}`)) {
          // 100, 200, 400, 800, 1600, 3200 ms (plus a random part so the copies do not retry in step)
          setTimeout(() => attempt(n + 1, done), 100 * 2 ** n + Math.random() * 150)
          return
        }
        done(err, client, release)
      })
    }
    if (typeof cb === 'function') return attempt(0, cb)
    return new Promise((resolve, reject) => attempt(0, (err, client) => (err ? reject(err) : resolve(client))))
  }
}

/** pg with the patient pool swapped in, for Payload's Postgres adapter. */
export const patientPg = { ...pg, Pool: PatientPool } as unknown as typeof pg

export const poolOptions = () => ({
  connectionString: process.env.DATABASE_URL || '',
  max: Number(process.env.DB_POOL_MAX) || 10,
  // a page waits for a free connection rather than failing
  connectionTimeoutMillis: 25000,
  idleTimeoutMillis: 10000,
})
