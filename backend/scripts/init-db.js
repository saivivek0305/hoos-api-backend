// scripts/init-db.js
// Drops legacy tables and applies /app/backend/schema.sql to the Supabase Postgres.
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const PASSWORD = process.env.SUPABASE_DB_PASSWORD || process.argv[2];
if (!PASSWORD) {
  console.error('Usage: node scripts/init-db.js <DB_PASSWORD>  (or set SUPABASE_DB_PASSWORD)');
  process.exit(1);
}

const PROJECT_REF = 'qkjisamksnxjqbejqefg';

// Known region for this project: ap-northeast-2 (Seoul)
const ENDPOINTS = [
  { host: 'aws-1-ap-northeast-2.pooler.supabase.com', port: 5432 },
  { host: 'aws-1-ap-northeast-2.pooler.supabase.com', port: 6543 },
  { host: 'aws-0-ap-northeast-2.pooler.supabase.com', port: 5432 },
];

async function tryConnect() {
  for (const { host, port } of ENDPOINTS) {
    const c = new Client({
      host,
      port,
      user: `postgres.${PROJECT_REF}`,
      password: PASSWORD,
      database: 'postgres',
      ssl: { rejectUnauthorized: false },
    });
    try {
      await c.connect();
      console.log('✅ Connected via:', host + ':' + port);
      return c;
    } catch (e) {
      console.log('  ↳ failed:', host + ':' + port, '—', e.message);
      try { await c.end(); } catch {}
    }
  }
  throw new Error('All connection attempts failed.');
}

(async () => {
  const client = await tryConnect();
  try {
    console.log('🗑  Dropping legacy tables (if any)...');
    await client.query(`
      DROP TABLE IF EXISTS public.booking_approvals CASCADE;
      DROP TABLE IF EXISTS public.checkins CASCADE;
      DROP TABLE IF EXISTS public.bookings CASCADE;
      DROP TABLE IF EXISTS public.notifications CASCADE;
      DROP TABLE IF EXISTS public.user_sessions CASCADE;
      DROP TABLE IF EXISTS public.rooms CASCADE;
      DROP TABLE IF EXISTS public.users CASCADE;
    `);

    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    console.log('📜 Applying schema.sql...');
    await client.query(sql);
    console.log('✅ Schema applied.');

    const u = await client.query('SELECT email, role FROM public.users ORDER BY email');
    console.log('👥 Users:', u.rows);
    const r = await client.query('SELECT count(*)::int AS n FROM public.rooms');
    console.log('🏠 Rooms:', r.rows[0].n);
  } catch (e) {
    console.error('❌ Error:', e.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();
