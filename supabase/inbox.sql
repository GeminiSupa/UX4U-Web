-- Replies from the dashboard, and read / starred / done switches on inquiries.
-- Run once in the Supabase SQL editor after schema.sql and users.sql. Safe to run again.

do $$
begin
  -- Messages that arrived before this feature start as read, so the badge only counts new ones.
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'inquiries' and column_name = 'read_at'
  ) then
    alter table inquiries add column read_at timestamptz;
    update inquiries set read_at = now();
  end if;
end $$;

alter table inquiries add column if not exists starred boolean not null default false;
alter table inquiries add column if not exists done boolean not null default false;
alter table inquiries add column if not exists replied_at timestamptz;
create index if not exists inquiries_created_idx on inquiries (created_at desc);

-- Every email sent from the dashboard. ref_id is the inquiry or job application it answers.
create table if not exists email_messages (
  id uuid primary key,
  kind text not null check (kind in ('inquiry', 'application')),
  ref_id uuid not null,
  to_email text not null,
  subject text not null,
  body text not null,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  error text not null default '',
  provider_id text not null default '',
  sent_by uuid references admins (id) on delete set null,
  sent_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists email_messages_ref_idx on email_messages (kind, ref_id, created_at);
-- No public policies: only the server (service role) reads or writes sent email.
alter table email_messages enable row level security;

-- Answers from customers, read from the studio mailbox. direction 'in' = they wrote to us.
alter table email_messages add column if not exists direction text not null default 'out' check (direction in ('in', 'out'));
alter table email_messages add column if not exists from_email text not null default '';
-- Message-ID of an incoming email. Stops the same email from being stored twice.
alter table email_messages add column if not exists message_id text not null default '';
create unique index if not exists email_messages_incoming_key on email_messages (message_id) where direction = 'in';
create index if not exists email_messages_provider_idx on email_messages (provider_id) where provider_id <> '';

-- How far the mailbox has been read. One row.
create table if not exists mail_sync (
  id int primary key default 1 check (id = 1),
  uid_validity text not null default '',
  last_uid bigint not null default 0,
  checked_at timestamptz not null default 'epoch',
  error text not null default ''
);
insert into mail_sync (id) values (1) on conflict (id) do nothing;
alter table mail_sync enable row level security;

-- Scam and bot messages from the contact forms are kept apart instead of deleted.
alter table inquiries add column if not exists spam boolean not null default false;
alter table inquiries add column if not exists spam_reason text not null default '';
-- Salted hash of the sender's connection, used only to stop floods.
alter table inquiries add column if not exists ip_hash text not null default '';
create index if not exists inquiries_ip_idx on inquiries (ip_hash, created_at desc) where ip_hash <> '';
create index if not exists inquiries_email_idx on inquiries (email) where email <> '';
