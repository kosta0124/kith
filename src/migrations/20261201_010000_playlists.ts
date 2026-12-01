import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import data from './20261201_010000_playlists.json'

/**
 * Playlist correction. The first import picked playlists by author role, which missed 34 curated playlists
 * (the "Must See First Year / Toddler / Sleep ..." set and the topic playlists; all have cover images) and let in
 * 15 personal queues and tests ("Favorites", "Watch Later Queue", "test again" ...). This adds the missing ones
 * and replaces the 15 with a redirect to /playlists, as for other member playlists.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const p of (data as any).playlists) {
    await db.execute(sql`INSERT INTO playlists (title, path, description_html, cover, featured, published_at, seo_title, seo_description, seo_keywords, legacy_nid, updated_at, created_at)
      SELECT ${p.title}, ${p.path}, ${p.description_html}, ${p.cover}, ${p.featured}, ${p.published_at}::timestamptz, ${p.seo_title}, ${p.seo_description}, ${p.seo_keywords}, ${p.legacy_nid}, now(), now()
      WHERE NOT EXISTS (SELECT 1 FROM playlists WHERE legacy_nid = ${p.legacy_nid} OR path = ${p.path})`)
    const vids: number[] = p.vids || []
    for (let i = 0; i < vids.length; i++) {
      await db.execute(sql`INSERT INTO playlists_rels ("order", parent_id, path, videos_id)
        SELECT ${i + 1}, pl.id, 'videos', v.id FROM playlists pl, videos v
        WHERE pl.legacy_nid = ${p.legacy_nid} AND v.legacy_nid = ${vids[i]}
          AND NOT EXISTS (SELECT 1 FROM playlists_rels r WHERE r.parent_id = pl.id AND r.path = 'videos' AND r.videos_id = v.id)`)
    }
    await db.execute(sql`DELETE FROM redirects WHERE "from" = ${p.path}`)
  }
  for (const nid of (data as any).junk) await db.execute(sql`DELETE FROM playlists WHERE legacy_nid = ${nid}`)
  for (const path of (data as any).junkPaths) {
    await db.execute(sql`INSERT INTO redirects ("from", "to", source, updated_at, created_at) SELECT ${path}, 'playlists', 'member', now(), now() WHERE NOT EXISTS (SELECT 1 FROM redirects WHERE "from" = ${path})`)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const p of (data as any).playlists) await db.execute(sql`DELETE FROM playlists WHERE legacy_nid = ${p.legacy_nid}`)
}
