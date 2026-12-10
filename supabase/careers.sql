-- Careers: job posts on /careers and CV applications reviewed in Dashboard → Careers.
-- Run once in the Supabase SQL editor after schema.sql and storage.sql. Safe to run again.

------------------------------------------------------------------ Job posts
create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  department text not null default '',
  location text not null default 'Islamabad, Pakistan',
  work_mode text not null default 'onsite' check (work_mode in ('onsite', 'hybrid', 'remote')),
  employment_type text not null default 'full_time'
    check (employment_type in ('full_time', 'part_time', 'contract', 'internship', 'temporary')),
  experience text not null default '',
  salary_min integer,
  salary_max integer,
  salary_currency text not null default 'PKR',
  salary_period text not null default 'month' check (salary_period in ('hour', 'month', 'year')),
  show_salary boolean not null default false,
  summary text not null default '',
  cover_url text not null default '',
  blocks jsonb not null default '[]'::jsonb,
  body text not null default '',
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  featured boolean not null default false,
  closes_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists jobs_status_idx on jobs (status, featured desc, published_at desc);
alter table jobs enable row level security;

-- The site reads with the service role; this only matters for the public API.
drop policy if exists "public read open jobs" on jobs;
create policy "public read open jobs" on jobs for select to anon, authenticated
  using (status = 'open' and (closes_at is null or closes_at > now()));

------------------------------------------------------------------ Applications
create table if not exists job_applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references jobs (id) on delete set null,
  -- Kept so the application still says what it was for after a job is deleted.
  job_title text not null default '',
  name text not null,
  email text not null,
  phone text not null default '',
  city text not null default '',
  linkedin_url text not null default '',
  portfolio_url text not null default '',
  experience_years text not null default '',
  current_title text not null default '',
  expected_salary text not null default '',
  notice_period text not null default '',
  cover_note text not null default '',
  cv_path text not null default '',
  cv_name text not null default '',
  cv_type text not null default '',
  cv_size integer not null default 0,
  status text not null default 'new'
    check (status in ('new', 'reviewing', 'shortlisted', 'interview', 'offer', 'hired', 'rejected')),
  rating smallint not null default 0 check (rating between 0 and 5),
  notes text not null default '',
  source text not null default '',
  ip_hash text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists job_applications_created_idx on job_applications (created_at desc);
create index if not exists job_applications_job_idx on job_applications (job_id, created_at desc);
create index if not exists job_applications_ip_idx on job_applications (ip_hash, created_at desc);
create index if not exists job_applications_email_idx on job_applications (email, created_at desc);
-- No public policies: only the server (service role) reads or writes applications.
alter table job_applications enable row level security;

------------------------------------------------------------------ CV files
-- Private bucket. The dashboard opens CVs through short-lived signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cvs', 'cvs', false, 4194304,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
