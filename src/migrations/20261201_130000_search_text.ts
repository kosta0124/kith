import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Posts and articles keep their whole body as plain text in search_text (filled on every save), so search also
 * finds new posts written in the rich-text editor, not only imported HTML bodies.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS search_text varchar`)
  await db.execute(sql`ALTER TABLE _posts_v ADD COLUMN IF NOT EXISTS version_search_text varchar`)
  await db.execute(sql`ALTER TABLE articles ADD COLUMN IF NOT EXISTS search_text varchar`)
  await db.execute(sql`ALTER TABLE _articles_v ADD COLUMN IF NOT EXISTS version_search_text varchar`)
  for (const table of ['posts', 'articles']) {
    await db.execute(sql.raw(`UPDATE ${table} SET search_text = nullif(left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(body_html,''), '<(script|style)[^>]*>.*?</\\1>', ' ', 'gi'), '<[^>]+>', ' ', 'g'), '\\s+', ' ', 'g')), 200000), '') WHERE search_text IS NULL`))
  }
  await db.execute(sql`CREATE INDEX IF NOT EXISTS posts_fts3_idx ON posts USING gin ((to_tsvector('english', coalesce(title,'') || ' ' || coalesce(keywords,'') || ' ' || coalesce(search_text,''))))`)
  await db.execute(sql`DROP INDEX IF EXISTS posts_fts2_idx`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP INDEX IF EXISTS posts_fts3_idx`)
  await db.execute(sql`ALTER TABLE posts DROP COLUMN IF EXISTS search_text`)
  await db.execute(sql`ALTER TABLE _posts_v DROP COLUMN IF EXISTS version_search_text`)
  await db.execute(sql`ALTER TABLE articles DROP COLUMN IF EXISTS search_text`)
  await db.execute(sql`ALTER TABLE _articles_v DROP COLUMN IF EXISTS version_search_text`)
}
