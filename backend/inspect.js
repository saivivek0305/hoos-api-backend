require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const ws = require('ws');
const s = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
  realtime: { transport: ws },
});
(async () => {
  for (const t of ['users','rooms','bookings','notifications','user_sessions']) {
    const { data, error } = await s.from(t).select('*').limit(1);
    console.log('==', t, '==');
    if (error) console.log('  ERR:', error.message);
    else if (data && data[0]) console.log('  cols:', Object.keys(data[0]));
    else console.log('  (empty)');
  }
  const { data: u } = await s.from('users').select('*');
  console.log('all users:', JSON.stringify(u, null, 2));
  const { data: rooms } = await s.from('rooms').select('*');
  console.log('rooms count:', (rooms || []).length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
