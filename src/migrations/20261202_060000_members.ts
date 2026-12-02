import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Site members (sign-up accounts, separate from staff users) and their watch history.
 * members, members_numbers (ages of the children) and members_rels (interests) match what Payload expects for the
 * Members collection; kith_watch records which videos a member played.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`DO $$ BEGIN CREATE TYPE enum_members_role AS ENUM ('parent', 'expert', 'educator', 'contributor'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;`))
  await db.execute(sql.raw(`DO $$ BEGIN CREATE TYPE enum_members_plan AS ENUM ('free', 'premium', 'premium_plus'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;`))
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS members (id serial PRIMARY KEY, email varchar NOT NULL, name varchar NOT NULL, role enum_members_role DEFAULT 'parent' NOT NULL, expecting boolean DEFAULT false, kids_count numeric, plan enum_members_plan DEFAULT 'free' NOT NULL, notes varchar, last_login_at timestamp(3) with time zone, new_password varchar, password_hash varchar, updated_at timestamp(3) with time zone DEFAULT now() NOT NULL, created_at timestamp(3) with time zone DEFAULT now() NOT NULL);`))
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS members_numbers (id serial PRIMARY KEY, number numeric, "order" integer NOT NULL, parent_id integer NOT NULL REFERENCES members(id) ON DELETE CASCADE, path varchar NOT NULL);`))
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS members_rels (id serial PRIMARY KEY, "order" integer, parent_id integer NOT NULL REFERENCES members(id) ON DELETE CASCADE, path varchar NOT NULL, categories_id integer REFERENCES categories(id) ON DELETE CASCADE);`))
  await db.execute(sql.raw(`CREATE UNIQUE INDEX IF NOT EXISTS members_email_idx ON members (email);`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS members_created_at_idx ON members (created_at);`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS members_updated_at_idx ON members (updated_at);`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS members_numbers_order_parent_idx ON members_numbers ("order", parent_id);`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS members_rels_categories_id_idx ON members_rels (categories_id);`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS members_rels_order_idx ON members_rels ("order");`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS members_rels_parent_idx ON members_rels (parent_id);`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS members_rels_path_idx ON members_rels (path);`))
  await db.execute(sql.raw(`ALTER TABLE payload_locked_documents_rels ADD COLUMN IF NOT EXISTS members_id integer REFERENCES members(id) ON DELETE CASCADE;`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS payload_locked_documents_rels_members_id_idx ON payload_locked_documents_rels (members_id);`))
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS kith_watch (member_id integer NOT NULL REFERENCES members(id) ON DELETE CASCADE, video_id integer NOT NULL REFERENCES videos(id) ON DELETE CASCADE, plays integer NOT NULL DEFAULT 1, first_at timestamp with time zone NOT NULL DEFAULT now(), last_at timestamp with time zone NOT NULL DEFAULT now(), PRIMARY KEY (member_id, video_id));`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS kith_watch_member_last_idx ON kith_watch (member_id, last_at DESC);`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`DROP TABLE IF EXISTS kith_watch`))
  await db.execute(sql.raw(`ALTER TABLE payload_locked_documents_rels DROP COLUMN IF EXISTS members_id`))
  await db.execute(sql.raw(`DROP TABLE IF EXISTS members_rels`))
  await db.execute(sql.raw(`DROP TABLE IF EXISTS members_numbers`))
  await db.execute(sql.raw(`DROP TABLE IF EXISTS members`))
  await db.execute(sql.raw(`DROP TYPE IF EXISTS enum_members_role`))
  await db.execute(sql.raw(`DROP TYPE IF EXISTS enum_members_plan`))
}
