-- Growth Autopilot: run after schema.sql and growth.sql. Safe to run again.

create table if not exists automation_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  blog_enabled boolean not null default true,
  auto_publish boolean not null default false,
  frequency_days int not null default 7 check (frequency_days between 1 and 30),
  topics text not null default 'web design, AI automation, SEO for service businesses',
  audience text not null default 'small and mid-size business owners',
  author_name text not null default 'UX4U',
  brand_context text not null default '',
  image_enabled boolean not null default true,
  prospecting_enabled boolean not null default false,
  lead_category text not null default 'restaurant',
  lead_city text not null default 'Islamabad, Pakistan',
  lead_limit int not null default 25 check (lead_limit between 1 and 80),
  outreach_enabled boolean not null default false,
  outreach_subject text not null default 'A quick idea for {{business_name}}',
  outreach_body text not null default '',
  physical_address text not null default '',
  last_run_at timestamptz,
  locked_until timestamptz not null default 'epoch',
  updated_at timestamptz not null default now()
);
alter table automation_settings add column if not exists locked_until timestamptz not null default 'epoch';
insert into automation_settings (id) values (1) on conflict (id) do nothing;

create table if not exists automation_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null default 'manual',
  status text not null default 'running' check (status in ('running', 'complete', 'partial', 'failed', 'skipped')),
  summary jsonb not null default '{}'::jsonb,
  error text not null default '',
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists automation_runs_started_idx on automation_runs (started_at desc);

alter table leads add column if not exists consent_status text not null default 'unknown'
  check (consent_status in ('unknown', 'opted_in', 'do_not_contact'));
alter table leads add column if not exists last_outreach_at timestamptz;

create table if not exists outreach_drafts (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  recipient text not null,
  subject text not null,
  body text not null,
  status text not null default 'draft' check (status in ('draft', 'sending', 'sent', 'unknown', 'failed', 'suppressed')),
  provider_id text not null default '',
  error text not null default '',
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists outreach_drafts_status_idx on outreach_drafts (status, created_at desc);
alter table outreach_drafts drop constraint if exists outreach_drafts_status_check;
alter table outreach_drafts add constraint outreach_drafts_status_check
  check (status in ('draft', 'sending', 'sent', 'unknown', 'failed', 'suppressed'));

create table if not exists email_suppressions (
  email text primary key,
  reason text not null default 'unsubscribed',
  created_at timestamptz not null default now()
);

alter table automation_settings enable row level security;
alter table automation_runs enable row level security;
alter table outreach_drafts enable row level security;
alter table email_suppressions enable row level security;
-- Server/service-role only. No public policies.
