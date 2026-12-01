import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import data from './20261201_030000_product_groups.json'

/** Top products: record each product's group (Baby Products, Board Games ...) and its display layout from the old site. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const p of data as { nid: number; layout: number; group: string | null }[]) {
    await db.execute(sql`UPDATE pages SET extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('group', ${p.group}::text, 'layout', ${p.layout}::int) WHERE kind = 'top-product' AND legacy_nid = ${p.nid}`)
    await db.execute(sql`UPDATE _pages_v SET version_extra = coalesce(version_extra, '{}'::jsonb) || jsonb_build_object('group', ${p.group}::text, 'layout', ${p.layout}::int) WHERE version_kind = 'top-product' AND version_legacy_nid = ${p.nid}`)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`UPDATE pages SET extra = extra - 'group' - 'layout' WHERE kind = 'top-product'`)
}
