const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { supabase } = require('../db');
const { signJwt, getCurrentUser } = require('../auth');

const router = express.Router();

function newUserId() {
  return 'user_' + crypto.randomBytes(6).toString('hex');
}

const ROLES = ['customer', 'employee', 'hr', 'admin'];

router.post('/register', async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    if (!email || !password || !name) return res.status(400).json({ detail: 'Missing fields' });

    // Public signup is always 'customer'. Admin/HR/employee accounts are seeded only.
    const role = 'customer';
    if (!ROLES.includes(role)) return res.status(400).json({ detail: 'Invalid role' });

    const emailLower = email.toLowerCase();
    const { data: existing } = await supabase.from('users').select('user_id').eq('email', emailLower).maybeSingle();
    if (existing) return res.status(400).json({ detail: 'Email already registered' });

    const user_id = newUserId();
    const password_hash = await bcrypt.hash(password, 10);
    const { error } = await supabase.from('users').insert({
      user_id, email: emailLower, name, role, password_hash, auth_provider: 'local',
    });
    if (error) return res.status(500).json({ detail: error.message });

    const token = signJwt(user_id);
    const { data: user } = await supabase.from('users')
      .select('user_id,email,name,role,picture,auth_provider,created_at')
      .eq('user_id', user_id).single();
    res.json({ token, user });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ detail: 'Missing fields' });
    const { data: user } = await supabase.from('users')
      .select('*').eq('email', email.toLowerCase()).maybeSingle();
    if (!user || !user.password_hash) return res.status(401).json({ detail: 'Invalid credentials' });
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ detail: 'Invalid credentials' });
    const token = signJwt(user.user_id);
    delete user.password_hash;
    res.json({ token, user });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
});

router.post('/google-session', async (req, res) => {
  try {
    const { session_token } = req.body || {};
    if (!session_token) return res.status(400).json({ detail: 'Missing session_token' });
    const r = await fetch('https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data', {
      headers: { 'X-Session-ID': session_token },
    });
    if (!r.ok) return res.status(401).json({ detail: 'Invalid Google session' });
    const data = await r.json();
    const emailLower = (data.email || '').toLowerCase();
    const name = data.name || emailLower.split('@')[0];
    const picture = data.picture || null;
    const sToken = data.session_token || session_token;

    const { data: existing } = await supabase.from('users').select('*').eq('email', emailLower).maybeSingle();
    let user_id;
    if (existing) {
      user_id = existing.user_id;
      await supabase.from('users').update({ name, picture }).eq('user_id', user_id);
    } else {
      user_id = newUserId();
      await supabase.from('users').insert({
        user_id, email: emailLower, name, role: 'customer',
        auth_provider: 'google', picture,
      });
    }
    const expires_at = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    await supabase.from('user_sessions').upsert({
      session_token: sToken, user_id, expires_at,
    });
    const { data: user } = await supabase.from('users')
      .select('user_id,email,name,role,picture,auth_provider,created_at')
      .eq('user_id', user_id).single();
    res.json({ token: sToken, user });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
});

router.get('/me', getCurrentUser, (req, res) => res.json(req.user));

router.post('/logout', async (req, res) => {
  const h = req.headers.authorization;
  if (h && h.startsWith('Bearer ')) {
    const t = h.slice(7);
    await supabase.from('user_sessions').delete().eq('session_token', t);
  }
  res.json({ ok: true });
});

module.exports = router;
