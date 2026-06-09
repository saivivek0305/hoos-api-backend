const express = require('express');
const crypto = require('crypto');
const { supabase } = require('../db');
const { getCurrentUser, requireRoles } = require('../auth');

const router = express.Router();

function newBookingId() { return 'bk_' + crypto.randomBytes(5).toString('hex'); }
function newNotifId() { return 'n_' + crypto.randomBytes(5).toString('hex'); }
function newCheckInCode() {
  return String(crypto.randomInt(100000, 999999));
}

async function notify(user_id, title, body) {
  await supabase.from('notifications').insert({
    notif_id: newNotifId(), user_id, title, body, read: false,
  });
}

router.post('/', getCurrentUser, async (req, res) => {
  try {
    const { room_id, title, purpose = '', attendees = [], start_time, end_time } = req.body || {};
    if (!room_id || !title || !start_time || !end_time) {
      return res.status(400).json({ detail: 'Missing fields' });
    }
    const { data: room } = await supabase.from('rooms').select('*').eq('room_id', room_id).maybeSingle();
    if (!room) return res.status(404).json({ detail: 'Room not found' });

    // Conflict check
    const { data: existing } = await supabase.from('bookings')
      .select('start_time,end_time')
      .eq('room_id', room_id)
      .in('status', ['pending', 'approved', 'checked_in']);
    for (const b of existing || []) {
      if (start_time < b.end_time && b.start_time < end_time) {
        return res.status(409).json({ detail: 'Time slot conflicts with another booking' });
      }
    }

    const status = room.requires_approval ? 'pending' : 'approved';
    const booking = {
      booking_id: newBookingId(),
      room_id, user_id: req.user.user_id, user_name: req.user.name,
      title, purpose, attendees,
      start_time, end_time, status,
      check_in_code: newCheckInCode(),
    };
    const { data, error } = await supabase.from('bookings').insert(booking).select().single();
    if (error) return res.status(500).json({ detail: error.message });

    // Format time slot for notifications
    const startDt = new Date(start_time);
    const endDt = new Date(end_time);
    const dateStr = startDt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const startStr = startDt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const endStr = endDt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const slotInfo = `${dateStr}, ${startStr} - ${endStr}`;

    await notify(req.user.user_id, `Booking ${status}`, `Your booking for ${room.name} is ${status}. Slot: ${slotInfo}`);

    // Always notify all admins about new bookings with time slot details
    const { data: approvers } = await supabase.from('users').select('user_id').eq('role', 'admin');
    const adminTitle = status === 'pending' ? 'Approval needed' : 'New Booking';
    const adminBody = `${req.user.name} booked ${room.name} for ${slotInfo}. Status: ${status}.`;
    for (const a of approvers || []) {
      if (a.user_id !== req.user.user_id) {
        await notify(a.user_id, adminTitle, adminBody);
      }
    }
    res.json(data);
  } catch (e) { res.status(500).json({ detail: e.message }); }
});

router.get('/mine', getCurrentUser, async (req, res) => {
  const { data, error } = await supabase.from('bookings')
    .select('*').eq('user_id', req.user.user_id).order('start_time', { ascending: false }).limit(200);
  if (error) return res.status(500).json({ detail: error.message });
  res.json(data);
});

router.get('/', getCurrentUser, requireRoles('admin'), async (req, res) => {
  let q = supabase.from('bookings').select('*');
  if (req.query.status) q = q.eq('status', req.query.status);
  const { data, error } = await q.order('start_time', { ascending: false }).limit(500);
  if (error) return res.status(500).json({ detail: error.message });
  res.json(data);
});

router.get('/:id', getCurrentUser, async (req, res) => {
  const { data: b } = await supabase.from('bookings').select('*').eq('booking_id', req.params.id).maybeSingle();
  if (!b) return res.status(404).json({ detail: 'Not found' });
  if (b.user_id !== req.user.user_id && req.user.role !== 'admin') {
    return res.status(403).json({ detail: 'Forbidden' });
  }
  res.json(b);
});

router.post('/:id/cancel', getCurrentUser, async (req, res) => {
  const { data: b } = await supabase.from('bookings').select('*').eq('booking_id', req.params.id).maybeSingle();
  if (!b) return res.status(404).json({ detail: 'Not found' });
  if (b.user_id !== req.user.user_id && req.user.role !== 'admin') {
    return res.status(403).json({ detail: 'Forbidden' });
  }
  await supabase.from('bookings').update({ status: 'cancelled' }).eq('booking_id', req.params.id);
  res.json({ ok: true });
});

router.post('/:id/approve', getCurrentUser, requireRoles('admin'), async (req, res) => {
  const { data: b } = await supabase.from('bookings').select('*').eq('booking_id', req.params.id).maybeSingle();
  if (!b) return res.status(404).json({ detail: 'Not found' });
  await supabase.from('bookings').update({ status: 'approved' }).eq('booking_id', req.params.id);
  await notify(b.user_id, 'Booking approved', `Your booking '${b.title}' was approved.`);
  res.json({ ok: true });
});

router.post('/:id/reject', getCurrentUser, requireRoles('admin'), async (req, res) => {
  const { data: b } = await supabase.from('bookings').select('*').eq('booking_id', req.params.id).maybeSingle();
  if (!b) return res.status(404).json({ detail: 'Not found' });
  await supabase.from('bookings').update({ status: 'rejected' }).eq('booking_id', req.params.id);
  await notify(b.user_id, 'Booking rejected', `Your booking '${b.title}' was rejected.`);
  res.json({ ok: true });
});

router.post('/:id/checkin', getCurrentUser, async (req, res) => {
  const { code } = req.body || {};
  const { data: b } = await supabase.from('bookings').select('*').eq('booking_id', req.params.id).maybeSingle();
  if (!b) return res.status(404).json({ detail: 'Not found' });
  if (b.check_in_code !== code) return res.status(400).json({ detail: 'Invalid code' });
  if (b.status !== 'approved') return res.status(400).json({ detail: `Cannot check in (status: ${b.status})` });
  await supabase.from('bookings').update({
    status: 'checked_in',
    checked_in_at: new Date().toISOString(),
  }).eq('booking_id', req.params.id);
  res.json({ ok: true });
});

module.exports = router;
