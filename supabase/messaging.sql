-- Phone relay: send SMS and WhatsApp from the dashboard through a paired Android phone.
-- The phone polls /api/relay/pull, sends with its own SIM (SMS) or WhatsApp (automation),
-- then reports back with /api/relay/ack. No extra server and no paid gateway.
-- Run after schema.sql in the Supabase SQL editor. Safe to run more than once.

------------------------------------------------------------------ Paired phones
create table if not exists relay_devices (
  id uuid primary key default gen_random_uuid(),
  -- The owner who linked the phone. The phone sends on behalf of the whole studio.
  user_id uuid references admins(id) on delete set null,
  name text not null default 'Phone',
  platform text not null default 'android',
  -- Set once the phone redeems its code. Only the hash is kept; the token is shown to the phone once.
  token_hash text unique,
  -- Short code the owner reads to the phone to pair it. Cleared after it is used or it expires.
  pair_code text,
  pair_expires timestamptz,
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  app_version text not null default '',
  paired_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists relay_devices_token_idx on relay_devices (token_hash);
create index if not exists relay_devices_code_idx on relay_devices (pair_code);
alter table relay_devices enable row level security;

------------------------------------------------------------------ Outbound message queue
create table if not exists relay_outbox (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('sms', 'whatsapp')),
  to_number text not null,
  -- Who it is for, for the dashboard list only, e.g. the lead's name.
  to_label text not null default '',
  body text not null check (char_length(body) between 1 and 2000),
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'canceled')),
  device_id uuid references relay_devices(id) on delete set null,
  created_by uuid references admins(id) on delete set null,
  created_by_name text not null default '',
  error text not null default '',
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz
);
create index if not exists relay_outbox_status_idx on relay_outbox (status, created_at);
create index if not exists relay_outbox_created_idx on relay_outbox (created_at desc);
alter table relay_outbox enable row level security;
