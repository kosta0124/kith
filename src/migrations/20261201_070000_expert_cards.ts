import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import data from './20261201_070000_expert_cards.json'

/** Experts: the short line shown under the photo on the experts wall ("Pediatrician / Raising Baby Green"). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE experts ADD COLUMN IF NOT EXISTS card_title varchar`)
  for (const e of data as { nid: number; card: string }[]) {
    await db.execute(sql`UPDATE experts SET card_title = ${e.card} WHERE legacy_nid = ${e.nid} AND card_title IS NULL`)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE experts DROP COLUMN IF EXISTS card_title`)
}
