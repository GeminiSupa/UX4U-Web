-- Links the desk together: every email to the studio mailbox, the steps of a job application,
-- lead stages, and which customer a task, project or phone message is about.
-- Run once in the Supabase SQL editor after the other files. Safe to run again.
-- Parts whose own file has not been run yet are left out; run this file again after adding them.

------------------------------------------------------------------ Emails to the studio mailbox
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'inquiries' and column_name = 'source'
  ) then
    alter table inquiries add column source text not null default 'form' check (source in ('form', 'email'));
    -- When this person last wrote. The inbox is sorted by it.
    alter table inquiries add column last_at timestamptz not null default now();
    update inquiries set last_at = created_at;
    -- Look at the last 30 days again: until now, emails from new people were left out.
    if to_regclass('public.mail_sync') is not null then
      update mail_sync set uid_validity = '', last_uid = 0, checked_at = 'epoch';
    end if;
  end if;
end $$;
-- Newsletters, receipts and other mail sent by machines. Kept in its own tab, without alerts.
alter table inquiries add column if not exists automatic boolean not null default false;
alter table inquiries add column if not exists lead_id uuid references leads (id) on delete set null;
create index if not exists inquiries_last_idx on inquiries (last_at desc);
create index if not exists inquiries_lead_idx on inquiries (lead_id) where lead_id is not null;

do $$
begin
  if to_regclass('public.email_messages') is not null then
    -- Names and sizes only. The files stay in the mailbox and are fetched when someone opens them.
    alter table email_messages add column if not exists files jsonb not null default '[]'::jsonb;
    create index if not exists email_messages_message_idx on email_messages (message_id) where message_id <> '';
  end if;
  if to_regclass('public.mail_sync') is not null then
    -- The Sent folder, so answers written in another mail app show here too.
    alter table mail_sync add column if not exists sent_validity text not null default '';
    alter table mail_sync add column if not exists sent_uid bigint not null default 0;
  end if;
end $$;

------------------------------------------------------------------ Job applications
do $$
begin
  if to_regclass('public.job_applications') is null then return; end if;
  -- The stage the applicant was last emailed about. Empty (null) on older rows: not known.
  alter table job_applications add column if not exists told_status text;
  alter table job_applications alter column told_status set default '';
  alter table job_applications add column if not exists interview_at timestamptz;
  alter table job_applications add column if not exists interview_where text not null default '';
  alter table job_applications add column if not exists interviewer_id uuid references admins (id) on delete set null;
  alter table job_applications add column if not exists interviewer_name text not null default '';
  create table if not exists application_events (
    id uuid primary key default gen_random_uuid(),
    application_id uuid not null references job_applications (id) on delete cascade,
    from_status text not null default '',
    to_status text not null,
    by_name text not null default '',
    created_at timestamptz not null default now()
  );
  create index if not exists application_events_idx on application_events (application_id, created_at);
  -- No public policies: only the server (service role) reads or writes them.
  alter table application_events enable row level security;
end $$;

------------------------------------------------------------------ Leads
-- Empty means new, or contacted when `contacted` is on.
alter table leads add column if not exists outcome text not null default '' check (outcome in ('', 'talking', 'proposal', 'won', 'lost'));
alter table leads add column if not exists follow_up_on date;
alter table leads add column if not exists owner_id uuid references admins (id) on delete set null;
alter table leads add column if not exists owner_name text not null default '';
create index if not exists leads_follow_idx on leads (follow_up_on) where follow_up_on is not null;

-- Every address in a free text field such as "a@x.com; b@x.com". Same rule as addressesIn() in the app.
create or replace function lead_addresses(p_text text) returns setof text
language sql immutable set search_path = public as $$
  select distinct lower(part)
  from regexp_split_to_table(coalesce(p_text, ''), '[<>;,[:space:]]+') as parts(part)
  where part ~ '^[^@]+@[^@]+[.][^@]+$';
$$;

-- One lead per email address, so two people saving the same customer at once cannot create it twice.
-- Leads that already share an address are left alone: the oldest owns it and the others stay editable.
create table if not exists lead_email_keys (
  email text primary key,
  lead_id uuid not null references leads(id) on delete cascade
);
create index if not exists lead_email_keys_lead_idx on lead_email_keys (lead_id);
alter table lead_email_keys enable row level security;
insert into lead_email_keys (email, lead_id)
select distinct on (address) address, l.id
from leads l, lead_addresses(l.emails) as address
order by address, l.created_at, l.id
on conflict (email) do nothing;

create or replace function sync_lead_email_keys() returns trigger
language plpgsql security definer set search_path = public as $$
declare before_change text := '';
begin
  if tg_op = 'UPDATE' then
    if new.emails is not distinct from old.emails then return new; end if;
    before_change := old.emails;
  end if;
  delete from lead_email_keys where lead_id = new.id and email not in (select lead_addresses(new.emails));
  -- Only an address that is new on this lead can be refused.
  insert into lead_email_keys (email, lead_id)
  select address, new.id from lead_addresses(new.emails) as address
  where address not in (select lead_addresses(before_change));
  insert into lead_email_keys (email, lead_id)
  select address, new.id from lead_addresses(new.emails) as address
  on conflict (email) do nothing;
  return new;
end $$;
drop trigger if exists leads_email_keys_sync on leads;
create trigger leads_email_keys_sync after insert or update of emails on leads
for each row execute function sync_lead_email_keys();

------------------------------------------------------------------ What a task, project or message is about
do $$
begin
  if to_regclass('public.tasks') is not null then
    alter table tasks add column if not exists about_kind text check (about_kind in ('inquiry', 'application', 'lead'));
    alter table tasks add column if not exists about_id uuid;
    create index if not exists tasks_about_idx on tasks (about_kind, about_id) where about_id is not null;
  end if;
  if to_regclass('public.work_projects') is not null then
    -- The customer. `lead_id` on this table is the person leading the project.
    alter table work_projects add column if not exists customer_id uuid references leads (id) on delete set null;
  end if;
  if to_regclass('public.relay_outbox') is not null then
    alter table relay_outbox add column if not exists about_kind text check (about_kind in ('inquiry', 'application', 'lead'));
    alter table relay_outbox add column if not exists about_id uuid;
    create index if not exists relay_outbox_about_idx on relay_outbox (about_kind, about_id) where about_id is not null;
  end if;
end $$;
