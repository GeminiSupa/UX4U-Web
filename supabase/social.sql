-- Remembers which posts were shared on Facebook, so none goes out twice.
-- Run once in the UX4U Supabase SQL editor. Safe to run again.

create table if not exists social_shares (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('facebook')),
  site text not null,
  post_id uuid not null,
  -- The id Facebook gave the post. Empty while it is being sent, or when Facebook never answered.
  external_id text not null default '',
  shared_by_name text not null default '',
  created_at timestamptz not null default now(),
  unique (channel, post_id)
);

-- No policies: only the server, with its service role key, can read or change these.
alter table social_shares enable row level security;

notify pgrst, 'reload schema';
