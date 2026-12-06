-- gym.ai — Supabase schema (Postgres + Storage + Row Level Security)
--
-- Run this once in your Supabase project (ref wcybshmzyubnnfnxqblq):
-- SQL Editor → New query → paste this whole file → Run.
-- It is safe to run more than once: tables use IF NOT EXISTS and every
-- policy is dropped-if-exists before it is created.
--
-- Project state (checked 2026-12-06, after this file was run):
--   * This schema HAS been run successfully in project
--     wcybshmzyubnnfnxqblq: all 7 tables exist with RLS on (anonymous
--     REST reads return 401), and the private "progress-photos" bucket
--     has its 4 storage policies. Re-running is safe (idempotent).
--   * Email auth: ON. Google auth: OFF (needs Google OAuth credentials).
--   * The bucket insert below is a no-op when the bucket already exists —
--     it only ensures it, and the policies below scope its objects.
--
-- Safety notes:
--   * RLS is the real protection — the publishable key shipped in the
--     frontend is safe only because these policies exist. Do not disable RLS.
--   * Never expose the service_role / secret key in frontend code; it
--     bypasses RLS.
--   * Storage: the "progress-photos" bucket is private. The policies below
--     scope every object to a folder named with the owner's user id:
--     progress-photos/{user_id}/{date}.jpg

-- ---------------------------------------------------------------------------
-- Tables (mirror the app's current on-device data)
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  gender text not null check (gender in ('male', 'female', 'other')),
  age integer not null check (age between 10 and 100),
  height_cm numeric not null,
  weight_kg numeric not null,
  target_weight_kg numeric,
  body_fat_pct numeric,
  activity_level text not null,
  goal text not null,
  style text not null,
  level text not null,
  place text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.weight_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  weight_kg numeric not null,
  created_at timestamptz not null default now()
);

create table if not exists public.water_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  ml integer not null,
  created_at timestamptz not null default now()
);

create table if not exists public.workout_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  session_name text not null,
  status text not null check (status in ('done', 'skipped')),
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  steps integer,
  sleep_minutes integer,
  resting_hr integer,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'coach')),
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.progress_photos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  storage_path text not null, -- progress-photos bucket path: {user_id}/{date}.jpg
  weight_kg numeric,
  note text not null default '',
  coach_note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security: own rows only, for every table
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.weight_logs enable row level security;
alter table public.water_logs enable row level security;
alter table public.workout_logs enable row level security;
alter table public.activity_logs enable row level security;
alter table public.chat_messages enable row level security;
alter table public.progress_photos enable row level security;

-- One policy pattern per table: the row's user_id must be the caller's id.
-- DROP IF EXISTS first so re-running this file never fails.
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own weight logs" on public.weight_logs;
create policy "own weight logs" on public.weight_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own water logs" on public.water_logs;
create policy "own water logs" on public.water_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own workout logs" on public.workout_logs;
create policy "own workout logs" on public.workout_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own activity logs" on public.activity_logs;
create policy "own activity logs" on public.activity_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own chat messages" on public.chat_messages;
create policy "own chat messages" on public.chat_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own progress photos" on public.progress_photos;
create policy "own progress photos" on public.progress_photos
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Storage: private bucket for progress photos, own folder only
-- Bucket "progress-photos" already exists (created in the dashboard,
-- private). The insert below is a safe no-op when it already exists.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('progress-photos', 'progress-photos', false)
on conflict (id) do nothing;

drop policy if exists "read own photos" on storage.objects;
create policy "read own photos" on storage.objects
  for select using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "upload own photos" on storage.objects;
create policy "upload own photos" on storage.objects
  for insert with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "update own photos" on storage.objects;
create policy "update own photos" on storage.objects
  for update using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "delete own photos" on storage.objects;
create policy "delete own photos" on storage.objects
  for delete using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
