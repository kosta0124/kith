import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** The QA report kept on a blog post made with "Import an article" (admin only). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS import_report jsonb; ALTER TABLE _posts_v ADD COLUMN IF NOT EXISTS version_import_report jsonb;`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`ALTER TABLE posts DROP COLUMN IF EXISTS import_report; ALTER TABLE _posts_v DROP COLUMN IF EXISTS version_import_report;`))
}
