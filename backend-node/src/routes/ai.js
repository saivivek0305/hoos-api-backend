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

module.exports = router;
