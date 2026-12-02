import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** How much of the monthly chat allowance each member has used (tokens in and out, number of questions). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS kith_ai_usage (member_id integer NOT NULL REFERENCES members(id) ON DELETE CASCADE, month varchar(7) NOT NULL, tokens_in bigint NOT NULL DEFAULT 0, tokens_out bigint NOT NULL DEFAULT 0, questions integer NOT NULL DEFAULT 0, PRIMARY KEY (member_id, month));`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`DROP TABLE IF EXISTS kith_ai_usage`))
}
