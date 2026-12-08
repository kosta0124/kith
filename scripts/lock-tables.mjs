// Runs on every deploy, after the migrations (see "ci" in package.json).
//
// Supabase publishes every table of the "public" schema through its own web API (the Data API) unless Row-Level
// Security is switched on for the table. This site never uses that API: it talks to the database directly, as the
// role that owns the tables, and the owner is not limited by Row-Level Security. So every table is locked here:
//   1. Row-Level Security on, with no policies = the Data API roles see and change nothing.
//   2. The Data API roles (anon, authenticated) lose their rights on the tables and sequences, now and for
//      tables created later.
// The deploy fails if any table is left open, so a successful deploy means all tables are locked.
import pg from 'pg'

const url = process.env.DATABASE_URL
if (!url) { console.log('lock-tables: no DATABASE_URL, skipped'); process.exit(0) }
const db = new pg.Client({ connectionString: url })
await db.connect()
const one = async (sql) => (await db.query(sql)).rows[0]
const OPEN = `select count(*)::int n from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity`

try {
  // safety first: only lock when this connection keeps full access afterwards (it owns the tables or may bypass RLS)
  const me = await one(`select current_user as name, (select rolsuper or rolbypassrls from pg_roles where rolname = current_user) as bypass,
    (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') and not pg_has_role(current_user, c.relowner, 'USAGE')) as not_mine`)
  if (!me.bypass && me.not_mine > 0) throw new Error(`role ${me.name} does not own ${me.not_mine} table(s) and cannot bypass Row-Level Security; nothing was changed`)
  const before = (await one(OPEN)).n
  await db.query(`do $$ declare r record; begin
    for r in select c.oid::regclass as t from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
    loop execute format('alter table %s enable row level security', r.t); end loop; end $$`)
  for (const role of ['anon', 'authenticated']) {
    if (!(await one(`select 1 as ok from pg_roles where rolname = '${role}'`))) continue
    // second lock; Row-Level Security above is the one that must not fail
    for (const sql of [`revoke all on all tables in schema public from ${role}`, `revoke all on all sequences in schema public from ${role}`,
      `alter default privileges in schema public revoke all on tables from ${role}`, `alter default privileges in schema public revoke all on sequences from ${role}`]) {
      try { await db.query(sql) } catch (e) { console.warn(`lock-tables: could not run "${sql}": ${e.message}`) }
    }
  }
  const after = (await one(OPEN)).n
  const grants = (await one(`select count(*)::int n from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated')`)).n
  const total = (await one(`select count(*)::int n from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p')`)).n
  console.log(`lock-tables: ${total} tables, ${before} were open, ${after} open now, ${grants} rights left for the Data API roles`)
  if (after > 0) throw new Error('some tables still have Row-Level Security off')
} catch (e) {
  console.error('lock-tables FAILED:', e.message)
  await db.end(); process.exit(1)
}
await db.end()
