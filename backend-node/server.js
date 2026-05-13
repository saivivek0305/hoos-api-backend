require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { supabase } = require('./src/db');
const bcrypt = require('bcryptjs');

const PORT = process.env.PORT || 5000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '2mb' }));

// Health
app.get('/api/', (req, res) => res.json({ message: 'HOOS API (Node + Supabase)', ok: true }));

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

// One-time: ensure seed user passwords are valid bcrypt hashes for the demo passwords.
// The placeholder hashes in schema.sql are not real; we replace them here.
async function ensureSeedPasswords() {
  const seeds = [
    { email: 'admin@hoos.com',    password: 'admin123' },
    { email: 'hr@hoos.com',       password: 'hr123456' },
    { email: 'employee@hoos.com', password: 'emp12345' },
  ];
  for (const s of seeds) {
    const { data: u } = await supabase.from('users').select('user_id,password_hash').eq('email', s.email).maybeSingle();
    if (!u) continue;
    // Test if current hash already matches the demo password
    let ok = false;
    try { ok = u.password_hash ? await bcrypt.compare(s.password, u.password_hash) : false; } catch { ok = false; }
    if (!ok) {
      const newHash = await bcrypt.hash(s.password, 10);
      await supabase.from('users').update({ password_hash: newHash }).eq('user_id', u.user_id);
      console.log(`[seed] rehashed password for ${s.email}`);
    }
  }
}

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`HOOS API listening on http://0.0.0.0:${PORT}`);
  try {
    await ensureSeedPasswords();
  } catch (e) {
    console.warn('Seed password check failed:', e.message);
  }
});
