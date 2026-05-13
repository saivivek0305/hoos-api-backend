const jwt = require('jsonwebtoken');
const { supabase } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'change-me';

function signJwt(userId) {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: '7d' });
}

async function getCurrentUser(req, res, next) {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) {
    return res.status(401).json({ detail: 'Missing token' });
  }
  const token = h.slice(7);
  let userId = null;

  // JWT first
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    userId = payload.sub;
  } catch (_) { /* not a JWT */ }

  // Then Google session token
  if (!userId) {
    const { data: s } = await supabase
      .from('user_sessions')
      .select('user_id, expires_at')
      .eq('session_token', token)
      .maybeSingle();
    if (s && new Date(s.expires_at) > new Date()) {
      userId = s.user_id;
    }
  }

  if (!userId) return res.status(401).json({ detail: 'Invalid token' });

  const { data: user, error } = await supabase
    .from('users')
    .select('user_id,email,name,role,picture,auth_provider,created_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !user) return res.status(401).json({ detail: 'User not found' });

  req.user = user;
  next();
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ detail: 'Insufficient permissions' });
    }
    next();
  };
}

module.exports = { signJwt, getCurrentUser, requireRoles };
