import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import data from './20261201_043000_press_logos.json'

/** Press items: the source's logo and the "press release" flag from the old site (stored in pages.extra). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const p of data as { nid: number; logo: string | null; release: boolean }[]) {
    await db.execute(sql`UPDATE pages SET extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('logo', ${p.logo}::text, 'release', ${p.release}::boolean) WHERE kind = 'press' AND legacy_nid = ${p.nid}`)
    await db.execute(sql`UPDATE _pages_v SET version_extra = coalesce(version_extra, '{}'::jsonb) || jsonb_build_object('logo', ${p.logo}::text, 'release', ${p.release}::boolean) WHERE version_kind = 'press' AND version_legacy_nid = ${p.nid}`)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`UPDATE pages SET extra = extra - 'logo' - 'release' WHERE kind = 'press'`)
}
