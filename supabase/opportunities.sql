-- Opportunities: public posts by people who want to hire someone. Run after schema.sql and users.sql. Safe to run again.

create table if not exists opportunities (
  id uuid primary key default gen_random_uuid(),
  -- One post, one row: "reddit:1yhugvt", "linkedin:7495114006941151232" or the cleaned address.
  key text not null unique,
  source text not null default 'other',
  url text not null default '',
  author text not null default '',
  title text not null default '',
  need text not null default '',
  body text not null default '',
  service text not null default '',
  budget text not null default '',
  location text not null default '',
  posted_on date,
  score int not null default 0 check (score between 0 and 100),
  reason text not null default '',
  reply text not null default '',
  status text not null default 'new' check (status in ('new', 'contacted', 'won', 'dismissed')),
  lead_id uuid references leads(id) on delete set null,
  added_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists opportunities_status_idx on opportunities (status, score desc, created_at desc);
alter table opportunities enable row level security;

create table if not exists opportunity_settings (
  id int primary key default 1 check (id = 1),
  checks_per_day int not null default 2 check (checks_per_day in (0, 1, 2, 4)),
  sources text[] not null default array['reddit', 'linkedin', 'bluesky'],
  services text not null default '',
  phrases text not null default '',
  avoid text not null default '',
  alert_score int not null default 70 check (alert_score between 0 and 100),
  last_run_at timestamptz not null default 'epoch',
  last_result text not null default '',
  last_error text not null default ''
);
insert into opportunity_settings (id) values (1) on conflict (id) do nothing;
alter table opportunity_settings enable row level security;

-- No policies: only the server (service role) reads and writes these tables.
