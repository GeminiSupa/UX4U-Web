-- Team feed (posts, reblogs, likes, comments, tags) and phone push subscriptions.
-- Run after workspace.sql in the Supabase SQL editor. Safe to run more than once.

------------------------------------------------------------------ Feed posts
create table if not exists feed_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references admins(id) on delete set null,
  user_name text not null default '',
  kind text not null default 'text' check (kind in ('text', 'image', 'link', 'shipped')),
  body text not null default '' check (char_length(body) <= 4000),
  image_url text not null default '',
  link_url text not null default '',
  task_id uuid references tasks(id) on delete set null,
  tags text[] not null default '{}',
  -- A reblog points at the post it shares. If that post is deleted the reblog keeps its own note.
  reblog_of uuid references feed_posts(id) on delete set null,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists feed_posts_created_idx on feed_posts (created_at desc);
create index if not exists feed_posts_tags_idx on feed_posts using gin (tags);
create index if not exists feed_posts_reblog_idx on feed_posts (reblog_of);
alter table feed_posts enable row level security;

create table if not exists feed_likes (
  post_id uuid not null references feed_posts(id) on delete cascade,
  user_id uuid not null references admins(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table feed_likes enable row level security;

create table if not exists feed_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references feed_posts(id) on delete cascade,
  user_id uuid references admins(id) on delete set null,
  user_name text not null default '',
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists feed_comments_post_idx on feed_comments (post_id, created_at);
alter table feed_comments enable row level security;

------------------------------------------------------------------ Phone notifications (Web Push)
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references admins(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);
alter table push_subscriptions enable row level security;
