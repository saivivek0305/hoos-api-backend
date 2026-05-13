const express = require('express');
const { supabase } = require('../db');
const { getCurrentUser } = require('../auth');

const router = express.Router();

router.get('/', getCurrentUser, async (req, res) => {
  const { data, error } = await supabase.from('notifications')
    .select('*').eq('user_id', req.user.user_id)
    .order('created_at', { ascending: false }).limit(100);
  if (error) return res.status(500).json({ detail: error.message });
  res.json(data);
});

router.post('/:id/read', getCurrentUser, async (req, res) => {
  await supabase.from('notifications').update({ read: true })
    .eq('notif_id', req.params.id).eq('user_id', req.user.user_id);
  res.json({ ok: true });
});

module.exports = router;
