-- ============================================================
-- HOOS — Migration to 2-Role System (admin + user)
-- Run this AFTER schema.sql, in Supabase SQL Editor
-- ============================================================

-- 1) Drop the old check constraint (whatever its auto name is)
DO $$
DECLARE c text;
BEGIN
  SELECT conname INTO c
  FROM pg_constraint
  WHERE conrelid = 'public.users'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%role%';
  IF c IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', c);
  END IF;
END $$;

-- 2) Re-map existing users to the new 2-role world
UPDATE public.users SET role = 'admin' WHERE role = 'hr';
UPDATE public.users SET role = 'user'  WHERE role = 'employee';

-- 3) Change default + add new constraint
ALTER TABLE public.users ALTER COLUMN role SET DEFAULT 'user';
ALTER TABLE public.users
  ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'admin'));

-- 4) Remove the old HR demo account (no longer needed) and the old employee@ account
DELETE FROM public.users WHERE email IN ('hr@hoos.com', 'employee@hoos.com');

-- 5) Seed the customer demo account (idempotent)
INSERT INTO public.users (user_id, email, name, role, password_hash, auth_provider)
VALUES ('user_customer01', 'customer@hoos.com', 'Casey Customer', 'user',
        '$2a$10$placeholderHashThatWillBeRehashed.byNodeOnStartup', 'local')
ON CONFLICT (user_id) DO NOTHING;

-- ============================================================
-- Done. The Node backend will fix bcrypt password hashes on startup.
-- ============================================================
