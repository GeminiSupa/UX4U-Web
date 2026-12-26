-- Articles written in UX4U for other websites (Journal > choose a website).
-- Run once in the UX4U Supabase SQL editor. Safe to run again.

-- Kept apart from "posts" so a client's article can never show on ux4u.site.
create table if not exists site_posts (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  title text not null,
  slug text not null,
  excerpt text not null default '',
  body text not null default '',
  blocks jsonb,
  cover_url text not null default '',
  seo_title text not null default '',
  seo_description text not null default '',
  focus_keyword text not null default '',
  lang text not null default 'en',
  topic text not null default '',
  -- What the website last accepted, not what was last asked for.
  published boolean not null default false,
  publish_at timestamptz,
  sent_at timestamptz,
  -- Why the last attempt to send failed. Empty when the website has the latest version.
  sync_error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site, slug)
);

create index if not exists site_posts_site_updated_idx on site_posts (site, updated_at desc);

-- No policies: only the server, with its service role key, can read or change these.
alter table site_posts enable row level security;

notify pgrst, 'reload schema';
