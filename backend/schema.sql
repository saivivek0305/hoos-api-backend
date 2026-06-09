-- ==========================================================
-- HOOS — Smart Workplace Management Platform
-- Supabase SQL schema
-- ==========================================================
-- Run this entire file once in the Supabase SQL Editor:
--   Dashboard → SQL Editor → New query → paste → Run
-- The seed at the bottom is idempotent (safe to re-run).
-- ==========================================================

-- Extensions
create extension if not exists "pgcrypto";

-- ----------- USERS -----------
create table if not exists public.users (
  user_id        text primary key,
  email          text unique not null,
  name           text not null,
  role           text not null default 'employee' check (role in ('employee','hr','admin', 'customer')),
  password_hash  text,
  auth_provider  text not null default 'local',
  picture        text,
  created_at     timestamptz not null default now()
);
create index if not exists idx_users_email on public.users(email);

-- ----------- USER SESSIONS (for Google OAuth tokens) -----------
create table if not exists public.user_sessions (
  session_token  text primary key,
  user_id        text not null references public.users(user_id) on delete cascade,
  expires_at     timestamptz not null,
  created_at     timestamptz not null default now()
);
create index if not exists idx_sessions_user on public.user_sessions(user_id);

-- ----------- ROOMS -----------
create table if not exists public.rooms (
  room_id            text primary key,
  name               text not null,
  type               text not null check (type in ('meeting_room','conference_hall','interview_cabin','desk')),
  capacity           int  not null default 1,
  floor              text not null,
  office             text not null default 'HQ',
  amenities          jsonb not null default '[]'::jsonb,
  image              text not null default '',
  requires_approval  boolean not null default false,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now()
);
create index if not exists idx_rooms_type on public.rooms(type);
create index if not exists idx_rooms_active on public.rooms(is_active);

-- ----------- BOOKINGS -----------
create table if not exists public.bookings (
  booking_id      text primary key,
  room_id         text not null references public.rooms(room_id) on delete cascade,
  user_id         text not null references public.users(user_id) on delete cascade,
  user_name       text not null,
  title           text not null,
  purpose         text not null default '',
  attendees       jsonb not null default '[]'::jsonb,
  start_time      timestamptz not null,
  end_time        timestamptz not null,
  status          text not null default 'pending'
                  check (status in ('pending','approved','rejected','checked_in','completed','cancelled')),
  check_in_code   text not null,
  checked_in_at   timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists idx_bookings_room   on public.bookings(room_id);
create index if not exists idx_bookings_user   on public.bookings(user_id);
create index if not exists idx_bookings_status on public.bookings(status);
create index if not exists idx_bookings_start  on public.bookings(start_time);

-- ----------- NOTIFICATIONS -----------
create table if not exists public.notifications (
  notif_id    text primary key,
  user_id     text not null references public.users(user_id) on delete cascade,
  title       text not null,
  body        text not null,
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists idx_notifications_user on public.notifications(user_id);

-- ==========================================================
-- RLS: We rely on the SERVICE ROLE key from the Node backend,
-- which bypasses RLS. For safety, enable RLS so that the
-- anon/authenticated keys cannot read directly.
-- ==========================================================
alter table public.users          enable row level security;
alter table public.user_sessions  enable row level security;
alter table public.rooms          enable row level security;
alter table public.bookings       enable row level security;
alter table public.notifications  enable row level security;

-- ==========================================================
-- SEED DATA (idempotent via ON CONFLICT)
-- Passwords below are bcrypt hashes for:
--   admin@hoos.com    → admin123
--   hr@hoos.com       → hr123456
--   employee@hoos.com → emp12345
-- ==========================================================
insert into public.users (user_id, email, name, role, password_hash, auth_provider) values
  ('user_admin01',    'admin@hoos.com',    'Aarav Admin',     'admin',    '$2a$10$E8X3a7vYwKbS6dFhq3lJ5OmZ0yV1JmS7r5cMzKbR2tQ9bN3eP6sJq', 'local'),
  ('user_hr01',       'hr@hoos.com',       'Hina HR',         'hr',       '$2a$10$Yc4xT6lO9p2qK7bN5fW3uOL3jR8mP1sZ6vH4dN2bV9aE7tQ5kY1Wm', 'local'),
  ('user_emp01',      'employee@hoos.com', 'Ethan Employee',  'employee', '$2a$10$Hn8wQ2bP4mK7rL5sJ3xV6OYpZ1eR9dM2nT8cW5fA0qB3vU7gK4iLe', 'local')
on conflict (user_id) do nothing;

-- NOTE: The bcrypt hashes above are PLACEHOLDERS. The Node backend
-- regenerates correct hashes on first boot if seed users have placeholder hashes,
-- OR you can run the small script `node scripts/reseed-passwords.js`
-- (included in the repo) which rehashes the 3 demo passwords correctly.

insert into public.rooms (room_id, name, type, capacity, floor, amenities, image, requires_approval) values
  ('room_aurora',   'Aurora Boardroom',         'conference_hall',  20, '5F',
     '["TV","Whiteboard","Video Conf"]'::jsonb,
     'https://images.unsplash.com/photo-1766802981801-4b4a9a1d8f1c?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NjV8MHwxfHNlYXJjaHwzfHxtb2Rlcm4lMjBnbGFzcyUyMG1lZXRpbmclMjByb29tJTIwb2ZmaWNlfGVufDB8fHx8MTc3ODU5MTQ2OHww&ixlib=rb-4.1.0&q=85',
     true),
  ('room_nimbus',   'Nimbus Meeting Room',      'meeting_room',      8, '3F',
     '["TV","Whiteboard"]'::jsonb,
     'https://images.pexels.com/photos/260689/pexels-photo-260689.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
     false),
  ('room_orion',    'Orion Interview Cabin',    'interview_cabin',   4, '4F',
     '["Soundproof","Camera"]'::jsonb,
     'https://images.unsplash.com/photo-1766802981801-4b4a9a1d8f1c?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NjV8MHwxfHNlYXJjaHwzfHxtb2Rlcm4lMjBnbGFzcyUyMG1lZXRpbmclMjByb29tJTIwb2ZmaWNlfGVufDB8fHx8MTc3ODU5MTQ2OHww&ixlib=rb-4.1.0&q=85',
     false),
  ('room_vega',     'Vega Hot Desk Pod A',      'desk',              1, '2F',
     '["Monitor","Standing Desk"]'::jsonb,
     'https://images.unsplash.com/photo-1644337540803-2b2fb3cebf12?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxOTJ8MHwxfHNlYXJjaHwxfHxtaW5pbWFsaXN0JTIwb2ZmaWNlJTIwZGVzayUyMHdvcmtzcGFjZXxlbnwwfHx8fDE3Nzg1OTE0Njd8MA&ixlib=rb-4.1.0&q=85',
     false),
  ('room_lyra',     'Lyra Focus Desk',          'desk',              1, '2F',
     '["Dual Monitor"]'::jsonb,
     'https://images.pexels.com/photos/4006123/pexels-photo-4006123.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
     false),
  ('room_helix',    'Helix Conference Hall',    'conference_hall',  50, '6F',
     '["Projector","Stage","Mic"]'::jsonb,
     'https://images.pexels.com/photos/260689/pexels-photo-260689.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
     true)
on conflict (room_id) do nothing;

-- ==========================================================
-- Done.
-- ==========================================================
