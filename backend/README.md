# HOOS Backend — Node + Express + Supabase

Standalone Node.js + Express backend for the **Smart Workplace Management Platform (HOOS)** using **Supabase** as the database. Drop-in replacement for the in-Emergent Python/FastAPI backend, designed to be deployed externally (Render, Railway, Fly.io, Vercel, your own VM, etc.).

## Stack

- Node.js ≥ 18
- Express 4
- Supabase (Postgres) via `@supabase/supabase-js` (Service Role key — bypasses RLS)
- JWT auth (`jsonwebtoken`) + bcryptjs
- Emergent Google OAuth (optional, same flow as Python version)
- Anthropic Claude Sonnet 4.5 for AI room recommendations (optional)

## Quick start

### 1. Create the Supabase project & run the schema

1. Create a project at [supabase.com](https://supabase.com).
2. In the Supabase dashboard go to **SQL Editor → New query**.
3. Open `schema.sql` from this folder, paste the entire contents, and click **Run**.
4. You should now see tables: `users`, `user_sessions`, `rooms`, `bookings`, `notifications` populated with seed rooms and 3 demo users.

> **Demo passwords** — the seed in `schema.sql` inserts placeholder bcrypt hashes. The backend automatically rehashes them on first boot to the canonical demo passwords below, so you don't need to do anything extra.

### 2. Configure env

Copy `.env.example` to `.env` and fill in your values:

```env
PORT=5000
SUPABASE_URL=https://YOURPROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
JWT_SECRET=change-me-to-something-long-random
CORS_ORIGIN=*

# Optional — only set if you want real Claude-powered AI suggestions.
# Without it, /api/ai/recommend uses a deterministic keyword fallback.
ANTHROPIC_API_KEY=sk-ant-...
```

### 3. Install & run

```bash
npm install
npm start
```

Server is now live on `http://localhost:5000` with all routes under `/api/*`.

### 4. Point the Expo app at this backend

In `/app/frontend/.env`, change:

```
EXPO_PUBLIC_BACKEND_URL=https://your-deployed-node-backend.example.com
```

Restart Expo. The mobile app uses the exact same `/api/*` endpoints, so no frontend code changes are needed.

## Demo accounts

| Role     | Email             | Password |
|----------|-------------------|----------|
| Admin    | admin@hoos.com    | admin123 |
| HR       | hr@hoos.com       | hr123456 |
| Employee | employee@hoos.com | emp12345 |

Passwords are bcrypt-hashed on first server boot.

## API surface

All routes are prefixed with `/api`. Auth uses `Authorization: Bearer <token>`.

### Auth
- `POST /api/auth/register` `{ email, password, name, role }` → `{ token, user }`
- `POST /api/auth/login` `{ email, password }` → `{ token, user }`
- `POST /api/auth/google-session` `{ session_token }` → `{ token, user }` *(Emergent OAuth)*
- `GET  /api/auth/me` → user
- `POST /api/auth/logout`

### Rooms
- `GET  /api/rooms?type=meeting_room&q=aurora`
- `GET  /api/rooms/:room_id`
- `GET  /api/rooms/:room_id/availability?date=YYYY-MM-DD`
- `POST /api/rooms` *(admin)*
- `PUT  /api/rooms/:room_id` *(admin)*
- `DELETE /api/rooms/:room_id` *(admin — soft delete)*

### Bookings
- `POST /api/bookings` `{ room_id, title, purpose, attendees, start_time, end_time }`
- `GET  /api/bookings/mine`
- `GET  /api/bookings?status=pending` *(admin/hr)*
- `GET  /api/bookings/:id`
- `POST /api/bookings/:id/cancel`
- `POST /api/bookings/:id/approve` *(admin/hr)*
- `POST /api/bookings/:id/reject`  *(admin/hr)*
- `POST /api/bookings/:id/checkin` `{ code }`

### Notifications
- `GET  /api/notifications`
- `POST /api/notifications/:id/read`

### Analytics *(admin/hr)*
- `GET /api/analytics/dashboard`

### AI
- `POST /api/ai/recommend` `{ query, capacity?, time_window? }` → `{ reply }`

## Folder layout

```
backend-node/
├── server.js              # Express entrypoint
├── package.json
├── schema.sql             # Run once in Supabase SQL editor
├── .env.example
├── .gitignore
└── src/
    ├── db.js              # Supabase client (service role)
    ├── auth.js            # JWT sign + getCurrentUser middleware
    └── routes/
        ├── auth.js
        ├── rooms.js
        ├── bookings.js
        ├── notifications.js
        ├── analytics.js
        └── ai.js
```

## Deployment notes

- **Render / Railway / Fly.io**: Set the env vars from `.env.example`, set start command to `npm start`, expose `$PORT`. The server listens on `0.0.0.0:$PORT`.
- **Vercel**: Use a Node serverless function or [Express adapter](https://vercel.com/guides/using-express-with-vercel). Note: Vercel's free tier has request-time limits.
- **Docker / VM**: `node server.js`. Make sure outbound HTTPS to your Supabase project is allowed.
- Replace the `JWT_SECRET` with a long random value in production.

## License

MIT — do whatever you want.
