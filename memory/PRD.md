# HOOS — Smart Workplace Management Platform

## Stack

### Inside Emergent preview (existing, working)
- Frontend: Expo + Expo Router (React Native)
- Backend: FastAPI + MongoDB on port 8001
- AI: Claude Sonnet 4.5 via Emergent LLM Key

### Standalone for external deploy + GitHub (new)
- `/app/backend-node/` — Node 18+ / Express 4 / Supabase (Postgres)
- Same `/api/*` surface, drop-in compatible with the Expo frontend

## Roles

| Role     | Capabilities |
|----------|--------------|
| Employee | Browse rooms, book, cancel own bookings, see own notifications, check in via QR/code |
| HR       | Everything employee can + approve/reject pending bookings + analytics |
| Admin    | Everything HR can + create / edit / soft-delete rooms |

## Key features

- JWT auth (email/password) + Emergent Google OAuth
- Browse rooms by type (meeting / conference / interview / desk), search, filters
- Real-time availability per room/date, conflict-checked booking
- Approval workflow for restricted rooms
- QR + 6-digit code check-in
- Notifications center with unread state
- Admin analytics: total bookings, utilization, no-show rate, popular rooms
- AI Room Assistant (Claude Sonnet 4.5) with quick prompts

## Repo layout

```
/app
├── backend/          # Python FastAPI + Mongo (runs inside Emergent preview)
├── backend-node/     # Node + Express + Supabase (deploy externally / GitHub)
│   ├── server.js
│   ├── schema.sql    # ← run once in Supabase SQL editor
│   ├── package.json
│   ├── .env.example
│   ├── README.md
│   └── src/
│       ├── db.js
│       ├── auth.js
│       └── routes/{auth,rooms,bookings,notifications,analytics,ai}.js
└── frontend/         # Expo React Native (same for both backends)
```

## Demo accounts (both backends seed these)

| Role     | Email             | Password |
|----------|-------------------|----------|
| Admin    | admin@hoos.com    | admin123 |
| HR       | hr@hoos.com       | hr123456 |
| Employee | employee@hoos.com | emp12345 |

## To switch the Expo app to the Node+Supabase backend

1. In Supabase SQL Editor → paste `backend-node/schema.sql` → Run.
2. Deploy `backend-node/` to Render / Railway / Vercel / your VM (`npm install && npm start`). Set env vars from `.env.example`.
3. Update `/app/frontend/.env` → `EXPO_PUBLIC_BACKEND_URL=https://your-node-deploy.example.com`.
4. Restart Expo. No frontend code changes required.

## Pushing to GitHub

Click the **"Save to GitHub"** button in the Emergent UI (top-right) — it pushes the entire `/app` repo (including `/app/backend-node/`) to your connected GitHub account.
