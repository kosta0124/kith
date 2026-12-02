import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Stripe details on a member: subscription state, customer and subscription ids, and the time of the last event applied. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`ALTER TABLE members ADD COLUMN IF NOT EXISTS plan_status varchar;`))
  await db.execute(sql.raw(`ALTER TABLE members ADD COLUMN IF NOT EXISTS stripe_customer_id varchar;`))
  await db.execute(sql.raw(`ALTER TABLE members ADD COLUMN IF NOT EXISTS stripe_subscription_id varchar;`))
  await db.execute(sql.raw(`ALTER TABLE members ADD COLUMN IF NOT EXISTS stripe_event_at numeric;`))
  await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS members_stripe_customer_id_idx ON members (stripe_customer_id);`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`ALTER TABLE members DROP COLUMN IF EXISTS plan_status, DROP COLUMN IF EXISTS stripe_customer_id, DROP COLUMN IF EXISTS stripe_subscription_id, DROP COLUMN IF EXISTS stripe_event_at`))
}
