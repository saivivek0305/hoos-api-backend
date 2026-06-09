const express = require('express');
const { supabase } = require('../db');
const { getCurrentUser } = require('../auth');

const router = express.Router();
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

let Anthropic = null;
if (ANTHROPIC_API_KEY) {
  try { Anthropic = require('@anthropic-ai/sdk'); } catch (_) {}
}

router.post('/recommend', getCurrentUser, async (req, res) => {
  try {
    const { query, capacity, time_window } = req.body || {};
    if (!query) return res.status(400).json({ detail: 'query required' });

    const { data: rooms } = await supabase.from('rooms').select('*').eq('is_active', true);
    const roomSummary = (rooms || []).map(r =>
      `- ${r.name} (${r.type}, capacity ${r.capacity}, floor ${r.floor}, amenities: ${(r.amenities || []).join(', ') || 'none'})`
    ).join('\n');

    if (!ANTHROPIC_API_KEY || !Anthropic) {
      // Graceful fallback: simple keyword-based suggestion
      const q = String(query).toLowerCase();
      const scored = (rooms || []).map(r => {
        let score = 0;
        if (capacity && r.capacity >= capacity) score += 5;
        if (q.includes('interview') && r.type === 'interview_cabin') score += 5;
        if (q.includes('conference') && r.type === 'conference_hall') score += 5;
        if (q.includes('desk') && r.type === 'desk') score += 5;
        if (q.includes('meeting') && r.type === 'meeting_room') score += 5;
        const n = parseInt((q.match(/(\d+)/) || [])[1] || '0', 10);
        if (n && r.capacity >= n) score += 3;
        return { r, score };
      }).sort((a, b) => b.score - a.score).slice(0, 3);
      const reply =
        `Here are my top suggestions for "${query}":\n\n` +
        scored.map(({ r }, i) => `${i + 1}. **${r.name}** — ${r.type.replace('_', ' ')}, capacity ${r.capacity}, ${r.floor}. ${(r.amenities || []).join(', ')}`).join('\n\n') +
        `\n\n_(AI fallback mode — set ANTHROPIC_API_KEY for Claude-powered answers)_`;
      return res.json({ reply });
    }

    const client = new Anthropic.default({ apiKey: ANTHROPIC_API_KEY });
    const systemMsg = 'You are HOOS, an enterprise workplace AI assistant. Recommend the BEST 2-3 rooms from the list based on the user\'s need. Be concise: name each room, why it fits, and one short tip. Use friendly markdown.';
    let prompt = `Available rooms:\n${roomSummary}\n\nUser request: ${query}`;
    if (capacity) prompt += `\nMin capacity: ${capacity}`;
    if (time_window) prompt += `\nTime window: ${time_window}`;

    const msg = await client.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 600,
      system: systemMsg,
      messages: [{ role: 'user', content: prompt }],
    });
    const reply = (msg.content || []).map(c => c.text || '').join('');
    res.json({ reply });
  } catch (e) {
    res.json({ reply: `AI temporarily unavailable. Try browsing rooms manually.\n\n(Debug: ${String(e.message).slice(0, 120)})` });
  }
});

router.get('/smart-suggestions', getCurrentUser, async (req, res) => {
  try {
    const userId = req.user.user_id;

    // 1. Get user bookings
    const { data: bookings } = await supabase
      .from('bookings')
      .select('room_id,start_time')
      .eq('user_id', userId)
      .in('status', ['approved', 'checked_in', 'completed']);

    // 2. Get all rooms for details mapping
    const { data: rooms } = await supabase
      .from('rooms')
      .select('*')
      .eq('is_active', true);

    const roomsMap = {};
    for (const r of rooms || []) {
      roomsMap[r.room_id] = r;
    }

    // Default insights if no bookings
    let preferred_type = 'Meeting Room';
    let usual_time = '10:00 AM - 11:00 AM';
    let favorite_floor = '2F';
    let recommendations = [];

    if (bookings && bookings.length > 0) {
      // Analyze patterns
      const typeCounts = {};
      const floorCounts = {};
      const hourCounts = {};

      for (const b of bookings) {
        const room = roomsMap[b.room_id];
        if (room) {
          typeCounts[room.type] = (typeCounts[room.type] || 0) + 1;
          floorCounts[room.floor] = (floorCounts[room.floor] || 0) + 1;
        }
        
        // Extract hour
        try {
          const hour = new Date(b.start_time).getUTCHours();
          const hourBucket = hour < 12 ? 'Morning (9 AM - 12 PM)' : hour < 17 ? 'Afternoon (12 PM - 5 PM)' : 'Evening (5 PM - 9 PM)';
          hourCounts[hourBucket] = (hourCounts[hourBucket] || 0) + 1;
        } catch (_) {}
      }

      const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'meeting_room';
      const topFloor = Object.entries(floorCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '2F';
      const topHour = Object.entries(hourCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Morning (9 AM - 12 PM)';

      preferred_type = topType.replace('_', ' ');
      usual_time = topHour;
      favorite_floor = topFloor;

      // Find 2 recommended rooms that fit preferred type or floor
      const matched = (rooms || []).filter(r => r.type === topType || r.floor === topFloor);
      recommendations = matched.slice(0, 2).map(r => {
        let name = r.name;
        if (r.room_id === 'room_aurora') name = 'Boardroom Alpha';
        else if (r.room_id === 'room_nimbus') name = 'Meeting Room B-204';
        else if (r.room_id === 'room_orion') name = 'HR Cabin 1';
        else if (r.room_id === 'room_vega') name = 'Focus Pod 3';
        else if (r.room_id === 'room_lyra') name = 'Quiet Room Q-02';
        else if (r.room_id === 'room_helix') name = 'Conference Hall C-1';

        return {
          room_id: r.room_id,
          name,
          floor: r.floor,
          type: r.type,
          reason: `Matches your top preference for ${r.type.replace('_', ' ')}s on Floor ${r.floor}.`
        };
      });
    }

    // Default suggestions if no match
    if (recommendations.length === 0 && rooms && rooms.length > 0) {
      recommendations = rooms.slice(0, 2).map(r => {
        let name = r.name;
        if (r.room_id === 'room_aurora') name = 'Boardroom Alpha';
        else if (r.room_id === 'room_nimbus') name = 'Meeting Room B-204';
        else if (r.room_id === 'room_orion') name = 'HR Cabin 1';
        else if (r.room_id === 'room_vega') name = 'Focus Pod 3';
        else if (r.room_id === 'room_lyra') name = 'Quiet Room Q-02';
        else if (r.room_id === 'room_helix') name = 'Conference Hall C-1';

        return {
          room_id: r.room_id,
          name,
          floor: r.floor,
          type: r.type,
          reason: `Highly popular workspace ideal for hybrid employees.`
        };
      });
    }

    return res.json({
      insights: {
        preferred_type,
        usual_time,
        favorite_floor
      },
      recommendations
    });
  } catch (error) {
    console.error('AI Suggestions Error:', error);
    return res.status(500).json({ detail: error.message });
  }
});

module.exports = router;
