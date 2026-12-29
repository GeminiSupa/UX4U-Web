-- Sales rep: finds companies that may buy, writes to them, follows up and answers.
-- Run once in the Supabase SQL editor after schema.sql and users.sql. Safe to run again.

-- Shared with Growth Autopilot (autopilot.sql); repeated here so either file can run first.
alter table leads add column if not exists consent_status text not null default 'unknown'
  check (consent_status in ('unknown', 'opted_in', 'do_not_contact'));
alter table leads add column if not exists last_outreach_at timestamptz;
create table if not exists email_suppressions (
  email text primary key,
  reason text not null default 'unsubscribed',
  created_at timestamptz not null default now()
);
alter table email_suppressions enable row level security;

------------------------------------------------------------------ What we sell and how we send. One row.
create table if not exists sales_settings (
  id int primary key default 1 check (id = 1),
  website text not null default '',
  company text not null default '',
  offer text not null default '',
  problems text not null default '',
  -- One per line. The only claims about ourselves the writer may make.
  proof text not null default '',
  answers text not null default '',
  avoid text not null default '',
  -- [{name, audience}] suggested buyers, offered when a campaign is made.
  audiences jsonb not null default '[]'::jsonb,
  tone text not null default 'plain, friendly, direct',
  signer_name text not null default '',
  signer_title text not null default '',
  postal_address text not null default '',
  booking_url text not null default '',
  -- Nothing is ever sent while this is false.
  sending_on boolean not null default false,
  sending_from timestamptz not null default 'epoch',
  stopped_reason text not null default '',
  daily_cap int not null default 20 check (daily_cap between 1 and 50),
  research_cap int not null default 30 check (research_cap between 0 and 200),
  answer_mode text not null default 'draft' check (answer_mode in ('draft', 'auto')),
  -- Only one worker at a time.
  locked_until timestamptz not null default 'epoch',
  last_run_at timestamptz,
  last_result text not null default '',
  last_error text not null default '',
  updated_at timestamptz not null default now()
);
insert into sales_settings (id) values (1) on conflict (id) do nothing;
alter table sales_settings enable row level security;

create table if not exists sales_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  audience text not null,
  -- One place per line, e.g. "Austin, USA".
  places text not null default '',
  offer text not null default '',
  sources text[] not null default array['web'],
  map_category text not null default '',
  mode text not null default 'review' check (mode in ('review', 'auto')),
  status text not null default 'paused' check (status in ('active', 'paused', 'done')),
  min_score int not null default 60 check (min_score between 0 and 100),
  max_companies int not null default 100 check (max_companies between 1 and 2000),
  followups int not null default 2 check (followups between 0 and 3),
  find_count int not null default 0,
  empty_finds int not null default 0,
  last_find_at timestamptz not null default 'epoch',
  find_note text not null default '',
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table sales_campaigns enable row level security;

create table if not exists sales_prospects (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references sales_campaigns(id) on delete cascade,
  -- One company, one row, across every campaign: nobody is written to twice.
  domain text not null unique,
  website text not null,
  company text not null default '',
  why_found text not null default '',
  country text not null default '',
  city text not null default '',
  timezone text not null default '',
  language text not null default '',
  email text not null default '',
  -- The public page the address was read from.
  email_source text not null default '',
  contact_name text not null default '',
  contact_role text not null default '',
  score int not null default 0 check (score between 0 and 100),
  reason text not null default '',
  -- [{id, text, source, kind}] checked facts, the only ones the writer may use.
  facts jsonb not null default '[]'::jsonb,
  angle text not null default '',
  status text not null default 'found' check (status in
    ('found', 'working', 'review', 'ready', 'contacted', 'replied', 'interested', 'won', 'later', 'finished', 'declined', 'skipped', 'bounced', 'failed')),
  status_note text not null default '',
  tries int not null default 0,
  mailbox text not null default '',
  auto_answers int not null default 0,
  later_on date,
  lead_id uuid references leads(id) on delete set null,
  researched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_prospects_campaign_idx on sales_prospects (campaign_id, status, score desc);
create index if not exists sales_prospects_status_idx on sales_prospects (status, updated_at);
create index if not exists sales_prospects_email_idx on sales_prospects (email) where email <> '';
create index if not exists sales_prospects_researched_idx on sales_prospects (researched_at) where researched_at is not null;
alter table sales_prospects enable row level security;

create table if not exists sales_emails (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references sales_campaigns(id) on delete cascade,
  prospect_id uuid not null references sales_prospects(id) on delete cascade,
  direction text not null default 'out' check (direction in ('out', 'in')),
  kind text not null default 'step' check (kind in ('step', 'answer', 'reply', 'auto_reply', 'bounce')),
  -- 0 is the first email, 1 to 3 are follow-ups.
  step int not null default 0,
  subject text not null default '',
  body text not null default '',
  -- "unknown": the connection broke while sending, so it may have arrived. Never sent again by itself.
  status text not null default 'draft' check (status in ('draft', 'ready', 'sending', 'sent', 'failed', 'unknown', 'canceled', 'received')),
  -- Problems the checker found, shown to the person who approves.
  warnings text[] not null default '{}',
  send_after timestamptz,
  mailbox text not null default '',
  from_email text not null default '',
  message_id text not null default '',
  error text not null default '',
  -- Filled for answers from the company.
  intent text not null default '',
  summary text not null default '',
  handled boolean not null default false,
  approved_by_name text not null default '',
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists sales_emails_incoming_key on sales_emails (message_id) where direction = 'in';
create unique index if not exists sales_emails_step_key on sales_emails (prospect_id, step) where kind = 'step';
create index if not exists sales_emails_message_idx on sales_emails (message_id) where message_id <> '';
create index if not exists sales_emails_due_idx on sales_emails (status, send_after);
create index if not exists sales_emails_prospect_idx on sales_emails (prospect_id, created_at);
create index if not exists sales_emails_sent_idx on sales_emails (mailbox, sent_at desc) where sent_at is not null;
create index if not exists sales_emails_waiting_idx on sales_emails (created_at desc) where kind = 'reply' and not handled;
alter table sales_emails enable row level security;

-- How far each outreach mailbox has been read.
create table if not exists sales_mailboxes (
  address text primary key,
  uid_validity text not null default '',
  last_uid bigint not null default 0,
  checked_at timestamptz,
  error text not null default '',
  first_sent_at timestamptz
);
alter table sales_mailboxes enable row level security;

-- Numbers for the desk, counted in the database so long lists stay exact.
create or replace function sales_counts()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'prospects', coalesce((select jsonb_agg(x) from (
      select campaign_id, status, count(*)::int as n from sales_prospects group by 1, 2) x), '[]'::jsonb),
    'reached', coalesce((select jsonb_agg(x) from (
      select campaign_id, count(distinct prospect_id)::int as n from sales_emails
      where direction = 'out' and kind = 'step' and status in ('sent', 'unknown') group by 1) x), '[]'::jsonb),
    'angles', coalesce((select jsonb_agg(x) from (
      select p.angle,
             count(*)::int as sent,
             count(*) filter (where exists (select 1 from sales_emails r where r.prospect_id = p.id and r.kind = 'reply'))::int as replied,
             count(*) filter (where p.status in ('interested', 'won'))::int as good
      from sales_prospects p
      where p.angle <> '' and exists (
        select 1 from sales_emails e where e.prospect_id = p.id and e.kind = 'step' and e.status in ('sent', 'unknown'))
      group by 1) x), '[]'::jsonb),
    'waiting', (select count(*)::int from sales_emails where kind = 'reply' and not handled),
    'sent_today', (select count(*)::int from sales_emails where direction = 'out' and sent_at > now() - interval '24 hours'),
    'researched_today', (select count(*)::int from sales_prospects where researched_at > now() - interval '24 hours')
  );
$$;
revoke all on function sales_counts() from public, anon, authenticated;
grant execute on function sales_counts() to service_role;

-- No policies: only the server (service role) reads and writes these tables.
