import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import data from './20261201_040000_livetv_guests.json'

/** Live TV episodes: guests, hosts, books and products, sponsors and media partners from the old site (stored in pages.extra). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const e of data as { nid: number; data: Record<string, unknown> }[]) {
    const json = JSON.stringify(e.data)
    await db.execute(sql`UPDATE pages SET extra = coalesce(extra, '{}'::jsonb) || ${json}::jsonb WHERE kind = 'livetv' AND legacy_nid = ${e.nid}`)
    await db.execute(sql`UPDATE _pages_v SET version_extra = coalesce(version_extra, '{}'::jsonb) || ${json}::jsonb WHERE version_kind = 'livetv' AND version_legacy_nid = ${e.nid}`)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`UPDATE pages SET extra = extra - 'guests' - 'hosts' - 'books' - 'sponsors' - 'partners' WHERE kind = 'livetv'`)
}
