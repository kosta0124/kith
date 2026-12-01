import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Blog search now reads the whole post, not only its title and summary. Used by searchPage() in src/lib/data.ts. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`CREATE INDEX IF NOT EXISTS posts_fts2_idx ON posts USING gin ((to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'') || ' ' || regexp_replace(coalesce(body_html,''), '<[^>]+>', ' ', 'g'))))`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP INDEX IF EXISTS posts_fts2_idx`)
}
