import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Adds the automatic excerpt to posts and articles and fills it from the existing bodies. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS excerpt varchar`)
  await db.execute(sql`ALTER TABLE _posts_v ADD COLUMN IF NOT EXISTS version_excerpt varchar`)
  await db.execute(sql`ALTER TABLE articles ADD COLUMN IF NOT EXISTS excerpt varchar`)
  await db.execute(sql`ALTER TABLE _articles_v ADD COLUMN IF NOT EXISTS version_excerpt varchar`)
  for (const table of ['posts', 'articles']) {
    await db.execute(sql.raw(`UPDATE ${table} SET excerpt = nullif(left(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(body_html,''), '<(script|style)[^>]*>.*?</\\1>', ' ', 'gi'), '<[^>]+>', ' ', 'g'), '&(nbsp|#160);', ' ', 'g'), '\\s+', ' ', 'g')), 320), '') WHERE excerpt IS NULL`))
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE posts DROP COLUMN IF EXISTS excerpt`)
  await db.execute(sql`ALTER TABLE _posts_v DROP COLUMN IF EXISTS version_excerpt`)
  await db.execute(sql`ALTER TABLE articles DROP COLUMN IF EXISTS excerpt`)
  await db.execute(sql`ALTER TABLE _articles_v DROP COLUMN IF EXISTS version_excerpt`)
}
