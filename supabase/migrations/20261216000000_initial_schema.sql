-- dopotluck v1: initial schema
-- Source of truth for the design: docs/DATA-MODEL.md (section 2).
-- Tested by supabase/tests/*.test.ts (PGlite) and by `supabase db reset` locally.

create extension if not exists citext with schema extensions;

-- =====================================================================
-- People
-- =====================================================================
create table public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  display_name  text not null default '',
  avatar_url    text,
  phone         text,                 -- E.164; NOT unique (old data shares numbers)
  email         extensions.citext,
  locale        text default 'en',
  timezone      text,                 -- IANA, e.g. 'America/New_York'
  dietary       text[] default '{}',
  notify_prefs  jsonb default '{}',
  legacy_id     text unique,          -- old Firebase profileId
  created_at    timestamptz default now()
);

create table public.push_tokens (
  user_id    uuid not null references public.profiles on delete cascade,
  token      text primary key,        -- Expo push token
  platform   text check (platform in ('ios','android')),
  updated_at timestamptz default now()
);
create index on public.push_tokens (user_id);

-- =====================================================================
-- Templates & themes (data, not code)
-- =====================================================================
create table public.themes (
  id          text primary key,
  name        text not null,
  tokens      jsonb not null,         -- {bg, accent, ink, motif}
  cover_url   text,
  is_premium  boolean default false,
  active      boolean default true,
  sort        int default 0
);

create type public.event_type   as enum ('potluck','party');
create type public.event_status as enum ('draft','published','cancelled');

create table public.templates (
  id            text primary key,
  name          text not null,
  event_type    public.event_type not null,
  theme_id      text references public.themes,
  menu          jsonb default '[]',   -- [{"name":"Mains","slots":3}, …]
  party_options jsonb default '{}',
  default_time  time,
  description   text,
  regions       text[],
  active        boolean default true,
  sort          int default 0
);

-- =====================================================================
-- Events
-- =====================================================================
create table public.events (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references public.profiles,
  type               public.event_type not null,
  status             public.event_status not null default 'draft',
  title              text not null check (length(title) between 1 and 80),
  description        text,
  template_id        text references public.templates,
  theme_id           text references public.themes,
  starts_at          timestamptz not null,
  ends_at            timestamptz check (ends_at is null or ends_at > starts_at),
  timezone           text not null,
  location_name      text,                  -- shown to every invitee
  address            text,                  -- masked: see event_address()
  lat                double precision,
  lng                double precision,
  city               text,
  country_code       text,
  address_visibility text not null default 'going' check (address_visibility in ('all','going')),
  capacity           int check (capacity is null or capacity > 0),
  allow_guest_dishes boolean not null default true,
  party_options      jsonb not null default '{}', -- dress_code, allow_plus_ones, show_guest_list
  diet_tags          text[] default '{}',
  cover_url          text,
  legacy_id          text unique,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);
create index on public.events (host_id, starts_at desc);

create table public.event_hosts (             -- co-hosts
  event_id uuid references public.events on delete cascade,
  user_id  uuid references public.profiles on delete cascade,
  primary key (event_id, user_id)
);
create index on public.event_hosts (user_id);

-- =====================================================================
-- Invites & RSVPs
-- =====================================================================
create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events on delete cascade,
  user_id     uuid references public.profiles,   -- null until the person has an account
  name        text,
  phone       text,
  email       extensions.citext,
  -- Secret in the guest's link: 122 random bits as 32 hex characters.
  token       text not null unique default replace(gen_random_uuid()::text, '-', ''),
  channel     text check (channel in ('link','sms','email','app','contacts','web','legacy')),
  invited_by  uuid references public.profiles,
  removed_at  timestamptz,
  legacy_id   text,
  created_at  timestamptz default now(),
  unique (event_id, user_id)
);
create index on public.invites (event_id);
create index on public.invites (user_id);
create index on public.invites (phone);
create index on public.invites (email);

create type public.rsvp_status as enum ('yes','maybe','no');

create table public.rsvps (
  invite_id      uuid primary key references public.invites on delete cascade,
  status         public.rsvp_status not null,
  adults         int not null default 1 check (adults between 0 and 50),
  kids           int not null default 0 check (kids between 0 and 50),
  plus_one_names text[] default '{}',
  dietary_note   text,
  message        text,
  via            text check (via in ('app','web','legacy')),
  updated_at     timestamptz default now()
);

-- =====================================================================
-- Menu
-- =====================================================================
create table public.menu_categories (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events on delete cascade,
  name       text not null,
  slot_count int not null default 0,
  sort       int default 0
);
create index on public.menu_categories (event_id);

create type public.provider_type as enum ('guest','host','vendor');

create table public.menu_items (               -- one row per slot or dish
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events on delete cascade,
  category_id      uuid references public.menu_categories on delete set null,
  name             text,                       -- null = open slot
  description      text,
  quantity         numeric,
  unit             text,
  serves           int check (serves between 1 and 500),
  diet_tags        text[] default '{}',
  allergens        text[] default '{}',
  kitchen_needs    text[] default '{}',        -- v1.1
  provider         public.provider_type not null default 'guest',
  claimed_by       uuid references public.invites on delete set null,
  assigned_by      uuid references public.profiles,
  assignment_state text check (assignment_state in ('pending','accepted','declined')),
  photos           text[] default '{}',
  created_by       uuid references public.profiles,
  legacy_id        text unique,
  created_at       timestamptz default now()
);
create index on public.menu_items (event_id);
create index on public.menu_items (claimed_by);

-- =====================================================================
-- Updates & notifications
-- =====================================================================
create table public.event_posts (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events on delete cascade,
  author_id  uuid references public.profiles,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz default now()
);
create index on public.event_posts (event_id, created_at desc);

create table public.notifications (             -- the in-app list
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  type       text not null check (type in ('rsvp_yes','rsvp_maybe','rsvp_no','dish_claimed',
               'dish_assigned','invited','event_updated','event_cancelled','nudge','reminder','post')),
  event_id   uuid references public.events on delete cascade,
  actor_id   uuid references public.profiles on delete set null,
  data       jsonb default '{}',
  read_at    timestamptz,
  created_at timestamptz default now()
);
create index on public.notifications (user_id, created_at desc);

-- =====================================================================
-- Migrated now, features ship later (v1.1 / Later)
-- =====================================================================
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles on delete cascade,
  name text,
  legacy_id text unique,
  created_at timestamptz default now()
);
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups on delete cascade,
  user_id uuid references public.profiles,
  phone text,
  email extensions.citext,
  name text
);
create table public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups on delete cascade,
  sender_id uuid references public.profiles,
  body text,
  legacy_id text unique,
  created_at timestamptz default now()
);
create table public.event_photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events on delete cascade,
  uploader_id uuid references public.profiles,
  storage_path text,
  created_at timestamptz default now()
);

-- =====================================================================
-- Helper functions (security definer, so policies don't recurse)
-- =====================================================================
create function public.is_event_host(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = p_event_id and e.host_id = auth.uid())
      or exists (select 1 from public.event_hosts h where h.event_id = p_event_id and h.user_id = auth.uid());
$$;

-- An invited guest of a published or cancelled (not draft) event.
create function public.is_event_guest(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.invites i join public.events e on e.id = i.event_id
    where i.event_id = p_event_id and i.user_id = auth.uid()
      and i.removed_at is null and e.status <> 'draft');
$$;

create function public.can_see_event(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_event_host(p_event_id) or public.is_event_guest(p_event_id);
$$;

create function public.guest_list_visible(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_event_host(p_event_id) or (public.is_event_guest(p_event_id) and exists (
    select 1 from public.events e
    where e.id = p_event_id and coalesce((e.party_options->>'show_guest_list')::boolean, true)));
$$;

-- People who share at least one event with the caller (host or guest).
create function public.shares_event_with(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    with mine as (
      select e.id from public.events e where e.host_id = auth.uid()
      union select h.event_id from public.event_hosts h where h.user_id = auth.uid()
      union select i.event_id from public.invites i where i.user_id = auth.uid() and i.removed_at is null
    )
    select 1 from mine m
    where exists (select 1 from public.events e where e.id = m.id and e.host_id = p_user_id)
       or exists (select 1 from public.event_hosts h where h.event_id = m.id and h.user_id = p_user_id)
       or exists (select 1 from public.invites i where i.event_id = m.id and i.user_id = p_user_id and i.removed_at is null));
$$;

-- =====================================================================
-- Triggers
-- =====================================================================
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();
create trigger rsvps_updated_at before update on public.rsvps
  for each row execute function public.set_updated_at();

-- Create a profile for every new account (Apple, Google, phone, or the migration).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    new.raw_user_meta_data->>'avatar_url',
    new.email,
    case when new.phone is null or new.phone = '' then null
         when left(new.phone, 1) = '+' then new.phone else '+' || new.phone end
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only the primary host can hand the event to someone else (via support, not the API).
create function public.events_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.host_id <> old.host_id then
    raise exception 'The host of an event cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger events_guard before update on public.events
  for each row execute function public.events_guard();

-- Guests may edit their own dishes but not take over other fields.
-- Claiming an open slot goes through claim_slot(), which runs as the table owner.
create function public.menu_items_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_own_invite uuid;
begin
  if current_user <> 'authenticated' or public.is_event_host(new.event_id) then
    return new;
  end if;

  select i.id into v_own_invite from public.invites i
  where i.event_id = new.event_id and i.user_id = auth.uid() and i.removed_at is null;

  if tg_op = 'INSERT' then
    if new.provider <> 'guest' or new.assigned_by is not null or new.assignment_state is not null
       or (new.claimed_by is not null and new.claimed_by is distinct from v_own_invite) then
      raise exception 'Only the host can set this' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.event_id <> old.event_id
     or new.provider is distinct from old.provider
     or new.assigned_by is distinct from old.assigned_by
     or new.category_id is distinct from old.category_id
     or new.created_by is distinct from old.created_by then
    raise exception 'Only the host can change this' using errcode = '42501';
  end if;
  -- A guest may give a dish up (set to null) but not hand it to someone else.
  if new.claimed_by is distinct from old.claimed_by and new.claimed_by is not null then
    raise exception 'Use claim_slot to claim a dish' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger menu_items_guard before insert or update on public.menu_items
  for each row execute function public.menu_items_guard();

-- =====================================================================
-- API functions (called with supabase.rpc)
-- =====================================================================

-- Atomically claim an open slot. Two guests tapping at once: exactly one wins.
create function public.claim_slot(p_item_id uuid, p_name text default null)
returns public.menu_items
language plpgsql security definer set search_path = '' as $$
declare
  v_invite uuid;
  v_item   public.menu_items;
begin
  select i.id into v_invite
  from public.menu_items m
  join public.events e on e.id = m.event_id
  join public.invites i on i.event_id = m.event_id
  where m.id = p_item_id and i.user_id = auth.uid() and i.removed_at is null
    and e.status = 'published';

  if v_invite is null then
    raise exception 'You are not invited to this event' using errcode = '42501';
  end if;

  update public.menu_items
     set claimed_by = v_invite,
         name = coalesce(nullif(trim(p_name), ''), name)
   where id = p_item_id and claimed_by is null
  returning * into v_item;

  if v_item.id is null then
    raise exception 'Someone already took this dish' using errcode = 'P0001', hint = 'slot_taken';
  end if;
  return v_item;
end $$;

-- The address, only for hosts, and for guests when allowed
-- (always if address_visibility = 'all'; after RSVP "yes" if 'going').
create function public.event_address(p_event_id uuid)
returns table (address text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select e.address, e.lat, e.lng
  from public.events e
  where e.id = p_event_id
    and (public.is_event_host(e.id)
      or (public.is_event_guest(e.id) and e.status = 'published' and (
            e.address_visibility = 'all'
            or exists (select 1 from public.invites i join public.rsvps r on r.invite_id = i.id
                       where i.event_id = e.id and i.user_id = auth.uid()
                         and i.removed_at is null and r.status = 'yes'))));
$$;

-- Hosts read invite tokens through this, so tokens never reach other guests.
create function public.invite_token(p_invite_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select i.token from public.invites i
  where i.id = p_invite_id and public.is_event_host(i.event_id);
$$;

-- Name and avatar of people the caller shares an event with.
create view public.profile_cards with (security_barrier = true) as
  select p.id, p.display_name, p.avatar_url
  from public.profiles p
  where p.id = auth.uid() or public.shares_event_with(p.id);

-- =====================================================================
-- Privileges
-- Supabase grants everything on new tables to anon and authenticated by
-- default; row-level security then decides which rows. Here we also
-- narrow columns and shut out anon (web guests go through Edge Functions).
-- =====================================================================
revoke all on all tables in schema public from anon;
grant select on public.themes, public.templates to anon;

-- Address and coordinates are read through event_address(); legacy ids stay internal.
revoke select on public.events from authenticated;
grant select (id, host_id, type, status, title, description, template_id, theme_id,
              starts_at, ends_at, timezone, location_name, city, country_code,
              address_visibility, capacity, allow_guest_dishes, party_options,
              diet_tags, cover_url, created_at, updated_at)
  on public.events to authenticated;

-- Invite tokens are read through invite_token().
revoke select on public.invites from authenticated;
grant select (id, event_id, user_id, name, phone, email, channel, invited_by,
              removed_at, created_at)
  on public.invites to authenticated;

revoke all on public.profile_cards from anon;
grant select on public.profile_cards to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.claim_slot(uuid, text), public.event_address(uuid),
  public.invite_token(uuid), public.is_event_host(uuid), public.is_event_guest(uuid),
  public.can_see_event(uuid), public.guest_list_visible(uuid), public.shares_event_with(uuid)
  to authenticated;

-- =====================================================================
-- Row-level security
-- =====================================================================
alter table public.profiles        enable row level security;
alter table public.push_tokens     enable row level security;
alter table public.themes          enable row level security;
alter table public.templates       enable row level security;
alter table public.events          enable row level security;
alter table public.event_hosts     enable row level security;
alter table public.invites         enable row level security;
alter table public.rsvps           enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items      enable row level security;
alter table public.event_posts     enable row level security;
alter table public.notifications   enable row level security;
alter table public.groups          enable row level security;
alter table public.group_members   enable row level security;
alter table public.group_messages  enable row level security;
alter table public.event_photos    enable row level security;

-- profiles: your own row in full; others via profile_cards.
create policy "own profile: read"   on public.profiles for select to authenticated using (id = auth.uid());
create policy "own profile: update" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "own push tokens" on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "active themes"    on public.themes    for select to anon, authenticated using (active);
create policy "active templates" on public.templates for select to anon, authenticated using (active);

-- events
-- host_id is checked directly so INSERT … RETURNING works (the helper can't see the new row yet).
create policy "events: read if host or invited" on public.events for select to authenticated
  using (host_id = auth.uid() or public.can_see_event(id));
create policy "events: create as yourself" on public.events for insert to authenticated
  with check (host_id = auth.uid());
create policy "events: hosts edit" on public.events for update to authenticated
  using (public.is_event_host(id)) with check (public.is_event_host(id));
create policy "events: primary host deletes" on public.events for delete to authenticated
  using (host_id = auth.uid());

-- event_hosts: visible to everyone at the event; managed by the primary host.
create policy "co-hosts: read" on public.event_hosts for select to authenticated
  using (public.can_see_event(event_id));
create policy "co-hosts: primary host adds" on public.event_hosts for insert to authenticated
  with check (exists (select 1 from public.events e where e.id = event_id and e.host_id = auth.uid()));
create policy "co-hosts: primary host removes" on public.event_hosts for delete to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.host_id = auth.uid()));

-- invites
create policy "invites: read" on public.invites for select to authenticated
  using (public.is_event_host(event_id) or user_id = auth.uid()
         or (removed_at is null and public.guest_list_visible(event_id)));
create policy "invites: hosts add" on public.invites for insert to authenticated
  with check (public.is_event_host(event_id) and invited_by = auth.uid());
create policy "invites: hosts edit" on public.invites for update to authenticated
  using (public.is_event_host(event_id)) with check (public.is_event_host(event_id));
create policy "invites: hosts delete" on public.invites for delete to authenticated
  using (public.is_event_host(event_id));

-- rsvps
create policy "rsvps: read" on public.rsvps for select to authenticated
  using (exists (select 1 from public.invites i where i.id = invite_id and (
           i.user_id = auth.uid() or public.guest_list_visible(i.event_id))));
create policy "rsvps: answer your own invite" on public.rsvps for insert to authenticated
  with check (exists (select 1 from public.invites i join public.events e on e.id = i.event_id
                      where i.id = invite_id and i.user_id = auth.uid() and i.removed_at is null
                        and e.status = 'published'));
create policy "rsvps: change your own answer" on public.rsvps for update to authenticated
  using (exists (select 1 from public.invites i where i.id = invite_id and i.user_id = auth.uid()))
  with check (exists (select 1 from public.invites i join public.events e on e.id = i.event_id
                      where i.id = invite_id and i.user_id = auth.uid() and i.removed_at is null
                        and e.status = 'published'));

-- menu
create policy "menu categories: read" on public.menu_categories for select to authenticated
  using (public.can_see_event(event_id));
create policy "menu categories: hosts manage" on public.menu_categories for all to authenticated
  using (public.is_event_host(event_id)) with check (public.is_event_host(event_id));

create policy "menu items: read" on public.menu_items for select to authenticated
  using (public.can_see_event(event_id));
create policy "menu items: hosts or guests add" on public.menu_items for insert to authenticated
  with check (public.is_event_host(event_id) or (
    created_by = auth.uid() and public.is_event_guest(event_id)
    and exists (select 1 from public.events e where e.id = event_id
                and e.allow_guest_dishes and e.status = 'published')));
create policy "menu items: hosts or the guest bringing it edit" on public.menu_items for update to authenticated
  using (public.is_event_host(event_id) or created_by = auth.uid()
         or claimed_by in (select i.id from public.invites i where i.user_id = auth.uid()))
  with check (public.can_see_event(event_id));
create policy "menu items: hosts or creator delete" on public.menu_items for delete to authenticated
  using (public.is_event_host(event_id) or created_by = auth.uid());

-- posts (host updates in v1)
create policy "posts: read" on public.event_posts for select to authenticated
  using (public.can_see_event(event_id));
create policy "posts: hosts write" on public.event_posts for insert to authenticated
  with check (author_id = auth.uid() and public.is_event_host(event_id));
create policy "posts: author deletes" on public.event_posts for delete to authenticated
  using (author_id = auth.uid());

-- notifications are written by the server; users read and mark them read.
create policy "notifications: read own" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "notifications: mark own read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- v1.1 features: owner-only until their screens ship.
create policy "groups: owner" on public.groups for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "group members: owner" on public.group_members for all to authenticated
  using (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()))
  with check (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));
create policy "group messages: owner" on public.group_messages for select to authenticated
  using (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));
create policy "photos: read" on public.event_photos for select to authenticated
  using (public.can_see_event(event_id));
create policy "photos: guests and hosts upload" on public.event_photos for insert to authenticated
  with check (uploader_id = auth.uid() and public.can_see_event(event_id));
create policy "photos: uploader or host deletes" on public.event_photos for delete to authenticated
  using (uploader_id = auth.uid() or public.is_event_host(event_id));

-- =====================================================================
-- Realtime: live menu and RSVP updates on the event screen
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.menu_items, public.rsvps, public.event_posts;
  end if;
end $$;
