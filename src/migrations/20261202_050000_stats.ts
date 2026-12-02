import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Daily counters for the admin dashboard: one row per day, kind and key.
 * what = 'view' (key = page address), 'play' (key = video id in the S3 bucket), 'ref' (key = site a visit came from).
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS kith_stats (day date NOT NULL, what varchar(8) NOT NULL, key varchar(300) NOT NULL, n integer NOT NULL DEFAULT 0, PRIMARY KEY (day, what, key))`)
  await db.execute(sql`CREATE INDEX IF NOT EXISTS kith_stats_what_day_idx ON kith_stats (what, day)`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE IF EXISTS kith_stats`)
}
