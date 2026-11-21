import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Full-text search indexes used by src/lib/data.ts search(). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`CREATE INDEX IF NOT EXISTS videos_fts_idx ON videos USING gin ((to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'') || ' ' || coalesce(transcript,''))))`)
  await db.execute(sql`CREATE INDEX IF NOT EXISTS posts_fts_idx ON posts USING gin ((to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'') || ' ' || coalesce(summary,''))))`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP INDEX IF EXISTS videos_fts_idx`)
  await db.execute(sql`DROP INDEX IF EXISTS posts_fts_idx`)
}
