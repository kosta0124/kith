import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** A picture's description may be left empty in the form; the site then makes one from the file name. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`ALTER TABLE media ALTER COLUMN alt DROP NOT NULL;`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`UPDATE media SET alt = coalesce(nullif(alt, ''), filename, 'Picture') WHERE alt IS NULL OR alt = ''; ALTER TABLE media ALTER COLUMN alt SET NOT NULL;`))
}
