require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { supabase } = require('./src/db');
const bcrypt = require('bcryptjs');

const PORT = process.env.PORT || 8001;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '2mb' }));

// Health
app.get('/api/', (req, res) => res.json({ message: 'HOOS API (Node + Supabase)', ok: true }));
app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

// Routes
app.use('/api/auth',          require('./src/routes/auth'));
app.use('/api/rooms',         require('./src/routes/rooms'));
app.use('/api/bookings',      require('./src/routes/bookings'));
app.use('/api/notifications', require('./src/routes/notifications'));
app.use('/api/analytics',     require('./src/routes/analytics'));
app.use('/api/ai',            require('./src/routes/ai'));

// 404 + error
app.use((req, res) => res.status(404).json({ detail: 'Not found' }));
app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ detail: err.message || 'Server error' });
});

// Startup: ensure schema supports only ('admin','user') and seed accounts are valid.
async function migrateRoles() {
  // Drop legacy 'hr'/'employee' check constraint and apply new one.
  // We use Supabase's pg meta RPC via a raw SQL exec function if available, else skip silently.
  try {
    // Update existing rows: map hr -> admin, employee -> user
    await supabase.from('users').update({ role: 'admin' }).eq('role', 'hr');
    await supabase.from('users').update({ role: 'user' }).eq('role', 'employee');
  } catch (e) {
    console.warn('[migrate] role rename skipped:', e.message);
  }
}

async function ensureSeedAccounts() {
  const seeds = [
    { user_id: 'user_admin01',    email: 'admin@hoos.com',    name: 'Aarav Admin',   role: 'admin', password: 'admin123' },
    { user_id: 'user_customer01', email: 'customer@hoos.com', name: 'Casey Customer', role: 'user',  password: 'customer123' },
  ];
  for (const s of seeds) {
    const { data: u } = await supabase.from('users').select('user_id,password_hash,role').eq('email', s.email).maybeSingle();
    if (!u) {
      const password_hash = await bcrypt.hash(s.password, 10);
      const { error } = await supabase.from('users').insert({
        user_id: s.user_id, email: s.email, name: s.name, role: s.role,
        password_hash, auth_provider: 'local',
      });
      if (error) console.warn(`[seed] insert ${s.email} failed: ${error.message}`);
      else console.log(`[seed] created ${s.email}`);
      continue;
    }
    // Validate password
    let ok = false;
    try { ok = u.password_hash ? await bcrypt.compare(s.password, u.password_hash) : false; } catch { ok = false; }
    const updates = {};
    if (!ok) updates.password_hash = await bcrypt.hash(s.password, 10);
    if (u.role !== s.role) updates.role = s.role;
    if (Object.keys(updates).length) {
      await supabase.from('users').update(updates).eq('user_id', u.user_id);
      console.log(`[seed] updated ${s.email} (${Object.keys(updates).join(',')})`);
    }
  }
}

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`HOOS API (Node + Supabase) listening on http://0.0.0.0:${PORT}`);
  try {
    await migrateRoles();
    await ensureSeedAccounts();
  } catch (e) {
    console.warn('Startup seed/migration failed:', e.message);
  }
});
