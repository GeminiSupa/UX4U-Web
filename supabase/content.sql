-- Content studio: brands, content pieces, storyboards, notes and files. See CONTENT_STUDIO.md.
-- Run in the UX4U Supabase SQL editor after users.sql and growth.sql. Safe to run again.

-- First run only: people who work on tasks get the same level here, so the team can start at once.
-- It is skipped later, so access an owner has taken away does not come back.
do $$
begin
  if to_regclass('public.content_items') is null then
    update admins
    set permissions = permissions || jsonb_build_object('content', permissions->'tasks')
    where role = 'member' and permissions ? 'tasks' and not permissions ? 'content';
  end if;
end $$;

------------------------------------------------------------------ Brands
create table if not exists content_brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 80),
  color text not null default 'moss',
  -- { "instagram": "https://...", "tiktok": "https://..." }
  accounts jsonb not null default '{}'::jsonb,
  drive_url text not null default '',
  -- How this brand talks, words to use and avoid. Shown next to the writing.
  voice text not null default '',
  archived boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);
alter table content_brands enable row level security;

insert into content_brands (name, color, position)
select * from (values ('MindEase', 'sky', 1), ('RestroManage', 'coral', 2), ('Vakeel Diary', 'violet', 3), ('UX4U', 'lime', 4)) as start(name, color, position)
where not exists (select 1 from content_brands);

------------------------------------------------------------------ Pieces
create table if not exists content_items (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references content_brands(id) on delete restrict,
  kind text not null default 'reel' check (kind in ('post', 'carousel', 'reel', 'blog')),
  stage text not null default 'idea' check (stage in ('idea', 'writing', 'review', 'ready', 'posted')),
  -- An empty title is a slot in the week that still has to be filled.
  title text not null default '',
  idea text not null default '',
  hook text not null default '',
  outline text not null default '',
  script text not null default '',
  caption text not null default '',
  hashtags text not null default '',
  reference_url text not null default '',
  visuals_url text not null default '',
  platforms text[] not null default '{}',
  -- Links to the live posts: { "instagram": "https://..." }
  posted jsonb not null default '{}'::jsonb,
  due_on date,
  assignee_id uuid references admins(id) on delete set null,
  assignee_name text not null default '',
  created_by uuid references admins(id) on delete set null,
  created_by_name text not null default '',
  -- Sent back by a reviewer and not sent in again yet.
  returned boolean not null default false,
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by_name text not null default '',
  posted_at timestamptz,
  position double precision not null default 0,
  updated_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists content_items_brand_idx on content_items (brand_id, stage);
create index if not exists content_items_due_idx on content_items (due_on);
create index if not exists content_items_assignee_idx on content_items (assignee_id, stage);
alter table content_items enable row level security;

------------------------------------------------------------------ Storyboard: shots of a reel, slides of a carousel
create table if not exists content_scenes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references content_items(id) on delete cascade,
  at text not null default '',
  words text not null default '',
  visual text not null default '',
  position double precision not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists content_scenes_item_idx on content_scenes (item_id, position);
alter table content_scenes enable row level security;

------------------------------------------------------------------ Sticky notes
create table if not exists content_notes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references content_items(id) on delete cascade,
  -- The section the note is about: a field name, or the id of a scene.
  spot text not null default '',
  user_id uuid references admins(id) on delete set null,
  user_name text not null default '',
  body text not null check (char_length(body) between 1 and 2000),
  done_at timestamptz,
  done_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists content_notes_item_idx on content_notes (item_id, created_at);
alter table content_notes enable row level security;

------------------------------------------------------------------ Files
create table if not exists content_files (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references content_items(id) on delete cascade,
  path text not null unique,
  name text not null,
  type text not null default '',
  size int not null default 0,
  user_id uuid references admins(id) on delete set null,
  user_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists content_files_item_idx on content_files (item_id, created_at);
alter table content_files enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('content-files', 'content-files', false, 26214400, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

------------------------------------------------------------------ History, and who is looking right now
create table if not exists content_events (
  id bigint generated always as identity primary key,
  item_id uuid not null references content_items(id) on delete cascade,
  user_id uuid references admins(id) on delete set null,
  user_name text not null default '',
  kind text not null check (kind in ('created', 'submitted', 'approved', 'returned', 'reopened', 'posted')),
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists content_events_item_idx on content_events (item_id, created_at desc);
create index if not exists content_events_user_idx on content_events (user_id, kind, created_at desc);
alter table content_events enable row level security;

create table if not exists content_presence (
  item_id uuid not null references content_items(id) on delete cascade,
  user_id uuid not null references admins(id) on delete cascade,
  user_name text not null default '',
  at text not null default '',
  seen_at timestamptz not null default now(),
  primary key (item_id, user_id)
);
alter table content_presence enable row level security;

------------------------------------------------------------------ Saving one text box
-- Writes only when the box still holds the text the writer started from (p_base).
-- Otherwise it changes nothing and hands back the newer text, so nobody's words are lost.
create or replace function content_save(
  p_item uuid, p_scene uuid, p_field text, p_base text, p_value text, p_user uuid, p_name text, p_manage boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item content_items%rowtype;
  v_now text;
  v_stage text;
begin
  select * into v_item from content_items where id = p_item for update;
  if not found then return jsonb_build_object('status', 'gone'); end if;
  if v_item.stage in ('ready', 'posted') and not p_manage then return jsonb_build_object('status', 'locked'); end if;
  if char_length(p_value) > 20000 then return jsonb_build_object('status', 'long'); end if;

  if p_scene is null then
    if p_field not in ('title', 'idea', 'hook', 'outline', 'script', 'caption', 'hashtags', 'reference_url', 'visuals_url') then
      return jsonb_build_object('status', 'bad');
    end if;
    execute format('select %I from content_items where id = $1', p_field) into v_now using p_item;
  else
    if p_field not in ('at', 'words', 'visual') then return jsonb_build_object('status', 'bad'); end if;
    execute format('select %I from content_scenes where id = $1 and item_id = $2', p_field) into v_now using p_scene, p_item;
    if v_now is null then return jsonb_build_object('status', 'gone'); end if;
  end if;

  if v_now is distinct from p_base and v_now is distinct from p_value then
    return jsonb_build_object('status', 'conflict', 'value', v_now, 'by', v_item.updated_by_name);
  end if;

  if p_scene is null then
    execute format('update content_items set %I = $1 where id = $2', p_field) using p_value, p_item;
  else
    execute format('update content_scenes set %I = $1 where id = $2', p_field) using p_value, p_scene;
  end if;

  -- The first words from the writer start the piece. A manager filling in the brief does not.
  v_stage := v_item.stage;
  if v_stage = 'idea' and p_user = v_item.assignee_id and p_value <> ''
     and (p_scene is not null or p_field in ('hook', 'outline', 'script', 'caption')) then
    v_stage := 'writing';
  end if;
  update content_items set stage = v_stage, updated_at = now(), updated_by_name = p_name where id = p_item;
  return jsonb_build_object('status', 'saved', 'stage', v_stage);
end;
$$;

------------------------------------------------------------------ Everything an open piece needs, in one request
create or replace function content_state(p_item uuid, p_user uuid, p_name text, p_at text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from content_items where id = p_item) then return null; end if;
  if p_user is not null then
    insert into content_presence (item_id, user_id, user_name, at, seen_at)
    values (p_item, p_user, p_name, left(p_at, 60), now())
    on conflict (item_id, user_id) do update set user_name = excluded.user_name, at = excluded.at, seen_at = now();
  end if;
  return jsonb_build_object(
    'item', (select to_jsonb(i) from content_items i where id = p_item),
    'scenes', coalesce((select jsonb_agg(to_jsonb(s) - 'item_id' order by s.position, s.created_at) from content_scenes s where item_id = p_item), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(to_jsonb(n) - 'item_id' order by n.created_at) from content_notes n where item_id = p_item), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(to_jsonb(f) - 'item_id' - 'path' order by f.created_at) from content_files f where item_id = p_item), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) - 'item_id') from (select * from content_events where item_id = p_item order by created_at desc, id desc limit 20) e), '[]'::jsonb),
    'here', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.user_name, 'at', p.at) order by p.user_name)
      from content_presence p
      where item_id = p_item and p.user_id is distinct from p_user and p.seen_at > now() - interval '15 seconds'
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function content_save(uuid, uuid, text, text, text, uuid, text, boolean) from public, anon, authenticated;
revoke all on function content_state(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function content_save(uuid, uuid, text, text, text, uuid, text, boolean) to service_role;
grant execute on function content_state(uuid, uuid, text, text) to service_role;

-- No policies: only the server, with its service role key, can read or change these.
notify pgrst, 'reload schema';
