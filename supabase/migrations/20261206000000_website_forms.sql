-- Gérer Build Studio Website: Demo Requests & Waitlist Signups
-- Safe public INSERT-only RLS policies (no public SELECT/UPDATE/DELETE on visitor PII).

create extension if not exists pgcrypto;

create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(trim(name)) between 1 and 160),
  email text not null check (
    char_length(trim(email)) between 3 and 254
    and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  phone text null check (phone is null or char_length(phone) <= 60),
  location text null check (location is null or char_length(location) <= 160),
  field_of_work text null check (field_of_work is null or char_length(field_of_work) <= 120),
  purpose text not null check (char_length(trim(purpose)) between 1 and 160),
  field_of_interest text[] not null default '{}',
  notes text null check (notes is null or char_length(notes) <= 2000),
  source text not null default 'website' check (char_length(source) <= 64),
  user_agent text null check (user_agent is null or char_length(user_agent) <= 500)
);

create index if not exists demo_requests_created_at_idx
  on public.demo_requests (created_at desc);

create index if not exists demo_requests_email_idx
  on public.demo_requests (lower(email));

alter table public.demo_requests enable row level security;

revoke all on table public.demo_requests from anon, authenticated;
grant insert on table public.demo_requests to anon, authenticated;

drop policy if exists "Allow public demo request insert" on public.demo_requests;
create policy "Allow public demo request insert"
  on public.demo_requests
  for insert
  to anon, authenticated
  with check (
    char_length(trim(name)) between 1 and 160
    and char_length(trim(email)) between 3 and 254
    and char_length(trim(purpose)) between 1 and 160
  );

create table if not exists public.waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(trim(name)) between 1 and 160),
  email text not null check (
    char_length(trim(email)) between 3 and 254
    and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  phone text null check (phone is null or char_length(phone) <= 60),
  location text null check (location is null or char_length(location) <= 160),
  field_of_work text null check (field_of_work is null or char_length(field_of_work) <= 120),
  purpose text null check (purpose is null or char_length(purpose) <= 160),
  field_of_interest text[] not null default '{}',
  notes text null check (notes is null or char_length(notes) <= 2000),
  source text not null default 'website' check (char_length(source) <= 64),
  user_agent text null check (user_agent is null or char_length(user_agent) <= 500)
);

create index if not exists waitlist_signups_created_at_idx
  on public.waitlist_signups (created_at desc);

create index if not exists waitlist_signups_email_idx
  on public.waitlist_signups (lower(email));

alter table public.waitlist_signups enable row level security;

revoke all on table public.waitlist_signups from anon, authenticated;
grant insert on table public.waitlist_signups to anon, authenticated;

drop policy if exists "Allow public waitlist signup insert" on public.waitlist_signups;
create policy "Allow public waitlist signup insert"
  on public.waitlist_signups
  for insert
  to anon, authenticated
  with check (
    char_length(trim(name)) between 1 and 160
    and char_length(trim(email)) between 3 and 254
  );
