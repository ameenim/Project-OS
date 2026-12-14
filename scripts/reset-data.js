#!/usr/bin/env node
// One-shot "fresh start": deletes every user, organization, project and all other user data, keeps the app settings
// (app_config, app_secrets, plans, schema_migrations), then creates one super admin account.
//
// The password is never stored in this file. It is read from ADMIN_PASSWORD at run time.
//
//   Count rows only (changes nothing):
//     node scripts/reset-data.js --dry-run
//   Wipe the database DATABASE_URL points at:
//     CONFIRM=WIPE-ALL-DATA ADMIN_PASSWORD='...' node scripts/reset-data.js
//   Print the SQL instead (to paste into a database console, for example Replit's Production database):
//     ADMIN_PASSWORD='...' node scripts/reset-data.js --print-sql > reset.sql
'use strict';
const crypto = require('crypto');

const KEEP = ['app_config', 'app_secrets', 'plans', 'schema_migrations'];
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || 'ameenim@gmail.com').trim().toLowerCase();
const ADMIN_NAME = String(process.env.ADMIN_NAME || 'Ameen Shafakoj').trim();
const args = new Set(process.argv.slice(2));

// same parameters as server/auth.js
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k.toString('hex')))));
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";

async function buildSql() {
  const pw = String(process.env.ADMIN_PASSWORD || '');
  if (pw.length < 8) throw new Error('Set ADMIN_PASSWORD (at least 8 characters).');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(pw, salt);
  const keep = KEEP.map(lit).join(', ');
  return `BEGIN;
DO $$
DECLARE t text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO t
    FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN (${keep});
  IF t IS NOT NULL THEN EXECUTE 'TRUNCATE TABLE ' || t || ' RESTART IDENTITY CASCADE'; END IF;
END $$;
INSERT INTO users(email, name, pw_salt, pw_hash) VALUES (${lit(ADMIN_EMAIL)}, ${lit(ADMIN_NAME)}, ${lit(salt)}, ${lit(hash)});
INSERT INTO user_flags(user_id, is_super, status) SELECT id, true, 'active' FROM users WHERE email = ${lit(ADMIN_EMAIL)};
INSERT INTO email_state(user_id, verified_at) SELECT id, now() FROM users WHERE email = ${lit(ADMIN_EMAIL)};
INSERT INTO subscriptions(user_id, trial_start, trial_end) SELECT id, now(), now() + interval '15 days' FROM users WHERE email = ${lit(ADMIN_EMAIL)};
COMMIT;
`;
}

async function counts(client) {
  const tables = (await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename")).rows.map((r) => r.tablename);
  const out = [];
  for (const t of tables) out.push([t, Number((await client.query(`SELECT count(*)::bigint AS n FROM "${t}"`)).rows[0].n), KEEP.includes(t) ? 'keep' : 'wipe']);
  return out;
}

async function main() {
  if (args.has('--print-sql')) { process.stdout.write(await buildSql()); return; }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set.');
  const { Client } = require('pg');
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const before = await counts(client);
    console.log('Before:'); for (const [t, n, a] of before) if (n) console.log(`  ${a}  ${t}: ${n}`);
    if (args.has('--dry-run')) return;
    if (process.env.CONFIRM !== 'WIPE-ALL-DATA') throw new Error('Refusing to wipe: set CONFIRM=WIPE-ALL-DATA.');
    await client.query(await buildSql());
    const after = await counts(client);
    console.log('After:'); for (const [t, n, a] of after) if (n) console.log(`  ${a}  ${t}: ${n}`);
    const a = (await client.query('SELECT u.id, u.email, f.is_super FROM users u JOIN user_flags f ON f.user_id = u.id')).rows;
    console.log('Accounts:', JSON.stringify(a));
  } finally { await client.end(); }
}

main().catch((e) => { console.error('reset-data:', e.message); process.exit(1); });
