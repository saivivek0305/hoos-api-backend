const express = require('express');
const { supabase } = require('../db');
const { getCurrentUser, requireRoles } = require('../auth');

const router = express.Router();

router.get('/dashboard', getCurrentUser, requireRoles('admin', 'hr'), async (req, res) => {
  try {
    const [rooms, bookings, approved, pending, checkedIn, cancelled] = await Promise.all([
      supabase.from('rooms').select('*', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('bookings').select('*', { count: 'exact', head: true }),
      supabase.from('bookings').select('*', { count: 'exact', head: true }).eq('status', 'approved'),
      supabase.from('bookings').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('bookings').select('*', { count: 'exact', head: true }).eq('status', 'checked_in'),
      supabase.from('bookings').select('*', { count: 'exact', head: true }).eq('status', 'cancelled'),
    ]);

    // popular rooms (manual count from limited query)
    const { data: popData } = await supabase.from('bookings')
      .select('room_id').in('status', ['approved', 'checked_in', 'completed']).limit(1000);
    const counts = {};
    for (const r of popData || []) counts[r.room_id] = (counts[r.room_id] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const popular_rooms = [];
    for (const [rid, cnt] of top) {
      const { data: r } = await supabase.from('rooms').select('name').eq('room_id', rid).maybeSingle();
      popular_rooms.push({ room: r ? r.name : 'Unknown', count: cnt });
    }

    const total_bookings = bookings.count || 0;
    const a = approved.count || 0;
    const ci = checkedIn.count || 0;
    const completed_total = a + ci;
    const no_shows = Math.max(0, a - ci);
    const no_show_rate = completed_total > 0 ? Math.round((no_shows / completed_total) * 1000) / 10 : 0;
    const utilization = Math.round(((a + ci) / Math.max(total_bookings, 1)) * 1000) / 10;

    res.json({
      total_rooms: rooms.count || 0,
      total_bookings,
      approved: a,
      pending: pending.count || 0,
      checked_in: ci,
      cancelled: cancelled.count || 0,
      utilization,
      no_show_rate,
      popular_rooms,
    });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
});

module.exports = router;
