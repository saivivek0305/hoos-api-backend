const express = require('express');
const crypto = require('crypto');
const { supabase } = require('../db');
const { getCurrentUser, requireRoles } = require('../auth');

const router = express.Router();

function newRoomId() { return 'room_' + crypto.randomBytes(5).toString('hex'); }

router.get('/', async (req, res) => {
  try {
    const { type, q } = req.query;
    let query = supabase.from('rooms').select('*').eq('is_active', true);
    if (type) query = query.eq('type', type);
    if (q) query = query.ilike('name', `%${q}%`);
    const { data, error } = await query;
    if (error) return res.status(500).json({ detail: error.message });
    res.json(data);
  } catch (e) { res.status(500).json({ detail: e.message }); }
});

router.get('/:room_id', async (req, res) => {
  const { data, error } = await supabase.from('rooms').select('*').eq('room_id', req.params.room_id).maybeSingle();
  if (error) return res.status(500).json({ detail: error.message });
  if (!data) return res.status(404).json({ detail: 'Room not found' });
  res.json(data);
});

router.get('/:room_id/availability', async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ detail: 'date required (YYYY-MM-DD)' });
  const start = `${date}T00:00:00+00:00`;
  const end = `${date}T23:59:59+00:00`;
  const { data, error } = await supabase.from('bookings')
    .select('*')
    .eq('room_id', req.params.room_id)
    .in('status', ['pending', 'approved', 'checked_in'])
    .gte('start_time', start).lte('start_time', end);
  if (error) return res.status(500).json({ detail: error.message });
  res.json(data);
});

router.post('/', getCurrentUser, requireRoles('admin'), async (req, res) => {
  try {
    const body = req.body || {};
    const room = {
      room_id: newRoomId(),
      name: body.name,
      type: body.type,
      capacity: body.capacity || 1,
      floor: body.floor,
      office: body.office || 'HQ',
      amenities: body.amenities || [],
      image: body.image || '',
      requires_approval: !!body.requires_approval,
      is_active: true,
    };
    const { data, error } = await supabase.from('rooms').insert(room).select().single();
    if (error) return res.status(500).json({ detail: error.message });
    res.json(data);
  } catch (e) { res.status(500).json({ detail: e.message }); }
});

router.put('/:room_id', getCurrentUser, requireRoles('admin'), async (req, res) => {
  try {
    const body = req.body || {};
    const updates = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.type !== undefined) updates.type = body.type;
    if (body.capacity !== undefined) updates.capacity = body.capacity;
    if (body.floor !== undefined) updates.floor = body.floor;
    if (body.office !== undefined) updates.office = body.office;
    if (body.amenities !== undefined) updates.amenities = body.amenities;
    if (body.image !== undefined) updates.image = body.image;
    if (body.requires_approval !== undefined) updates.requires_approval = !!body.requires_approval;
    if (body.is_active !== undefined) updates.is_active = !!body.is_active;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ detail: 'No update fields provided' });
    }

    const { data, error } = await supabase.from('rooms')
      .update(updates)
      .eq('room_id', req.params.room_id)
      .select().maybeSingle();

    if (error) return res.status(500).json({ detail: error.message });
    if (!data) return res.status(404).json({ detail: 'Room not found' });
    res.json(data);
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
});

router.delete('/:room_id', getCurrentUser, requireRoles('admin'), async (req, res) => {
  await supabase.from('rooms').update({ is_active: false }).eq('room_id', req.params.room_id);
  res.json({ ok: true });
});

module.exports = router;
