import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import data from './20261201_090000_blogger_profiles.json'

/**
 * Blog authors: tagline, company link, social profiles and biography from the old site's blogger profile.
 * The first import read a different set of profile fields, so most blogger pages had no biography.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE authors ADD COLUMN IF NOT EXISTS tagline varchar`)
  await db.execute(sql`ALTER TABLE authors ADD COLUMN IF NOT EXISTS website_title varchar`)
  await db.execute(sql`ALTER TABLE authors ADD COLUMN IF NOT EXISTS social jsonb`)
  for (const a of data as { uid: number; bio?: string; tagline?: string; website?: string; websiteTitle?: string; social?: string[] }[]) {
    const social = a.social ? JSON.stringify(a.social) : null
    await db.execute(sql`UPDATE authors SET
      bio_html = CASE WHEN coalesce(bio_html, '') = '' THEN ${a.bio ?? null} ELSE bio_html END,
      tagline = coalesce(tagline, ${a.tagline ?? null}),
      website = CASE WHEN coalesce(website, '') = '' THEN ${a.website ?? null} ELSE website END,
      website_title = coalesce(website_title, ${a.websiteTitle ?? null}),
      social = coalesce(social, ${social}::jsonb)
      WHERE legacy_uid = ${a.uid}`)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE authors DROP COLUMN IF EXISTS tagline`)
  await db.execute(sql`ALTER TABLE authors DROP COLUMN IF EXISTS website_title`)
  await db.execute(sql`ALTER TABLE authors DROP COLUMN IF EXISTS social`)
}
