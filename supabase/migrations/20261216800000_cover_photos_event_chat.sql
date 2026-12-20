-- =====================================================================
-- Cover photos: the host's own photo on the invite.
--
-- Files live in the public `event-covers` bucket at <event id>/<file>, so the
-- RSVP website and link previews can show them without signing URLs (the
-- names are random). Only the event's hosts can add, replace or remove them.
-- events.cover_url holds that path, or a full https URL (migrated events).
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- True when an object path's first folder is an event the caller hosts.
create function public.is_cover_path_host(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_folder text := split_part(p_name, '/', 1);
begin
  if v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_event_host(v_folder::uuid);
end $$;
revoke execute on function public.is_cover_path_host(text) from public, anon;
grant execute on function public.is_cover_path_host(text) to authenticated;

create policy "covers: hosts read" on storage.objects for select to authenticated
  using (bucket_id = 'event-covers' and public.is_cover_path_host(name));
create policy "covers: hosts upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-covers' and public.is_cover_path_host(name));
create policy "covers: hosts replace" on storage.objects for update to authenticated
  using (bucket_id = 'event-covers' and public.is_cover_path_host(name))
  with check (bucket_id = 'event-covers' and public.is_cover_path_host(name));
create policy "covers: hosts remove" on storage.objects for delete to authenticated
  using (bucket_id = 'event-covers' and public.is_cover_path_host(name));

-- A cover is this event's own file, or an https URL. Never another event's file.
alter table public.events add constraint events_cover_url_check check (
  cover_url is null
  or cover_url ~ '^https://'
  or (cover_url like id::text || '/%' and cover_url !~ '\.\.' and length(cover_url) <= 200)
);

-- For the RSVP website (service role): the cover of the event behind a token.
create function public.guest_cover(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select e.cover_url
  from public.invites i join public.events e on e.id = i.event_id
  where i.token = p_token and i.removed_at is null and e.status <> 'draft';
$$;
revoke execute on function public.guest_cover(text) from public, anon, authenticated;
grant execute on function public.guest_cover(text) to service_role;

-- =====================================================================
-- Event chat: one group chat per event for the hosts and the guests who
-- said Going or Maybe. Report and Block come with it (App Store rule
-- 1.2 for apps where people message each other).
-- =====================================================================
create function public.chat_member_ids(p_event uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select public.event_host_ids(p_event)
  union
  select i.user_id
  from public.invites i join public.rsvps r on r.invite_id = i.id
  where i.event_id = p_event and i.user_id is not null and i.removed_at is null
    and r.status in ('yes', 'maybe');
$$;
revoke execute on function public.chat_member_ids(uuid) from public, anon, authenticated;

create function public.is_chat_member(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.chat_member_ids(p_event) m where m = auth.uid());
$$;
revoke execute on function public.is_chat_member(uuid) from public, anon;
grant execute on function public.is_chat_member(uuid) to authenticated;

create table public.event_messages (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events on delete cascade,
  sender_id  uuid not null default auth.uid() references public.profiles on delete cascade,
  body       text not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.event_messages (event_id, created_at desc);

-- Who blocked whom. The blocked person isn't told.
create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- Read by the dopotluck team in the dashboard; users can only add reports.
create table public.reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid references public.profiles on delete set null,
  event_id         uuid references public.events on delete set null,
  message_id       uuid references public.event_messages on delete set null,
  reported_user_id uuid references public.profiles on delete set null,
  reason           text check (length(reason) <= 500),
  message_body     text,
  created_at       timestamptz not null default now(),
  resolved_at      timestamptz
);

-- Per person, per event: muted chat, and when they last read it.
create table public.chat_state (
  event_id     uuid not null references public.events on delete cascade,
  user_id      uuid not null default auth.uid() references public.profiles on delete cascade,
  muted        boolean not null default false,
  last_read_at timestamptz,
  primary key (event_id, user_id)
);

-- Signed-in people only (new tables get Supabase's default grants), and
-- reports only through report_message.
revoke all on public.event_messages, public.blocks, public.reports, public.chat_state from anon;
revoke all on public.reports from authenticated;

alter table public.event_messages enable row level security;
alter table public.blocks         enable row level security;
alter table public.reports        enable row level security;
alter table public.chat_state     enable row level security;

-- Members read the chat, minus people they blocked.
create policy "messages: members read" on public.event_messages for select to authenticated
  using (public.is_chat_member(event_id)
         and not exists (select 1 from public.blocks b
                         where b.blocker_id = auth.uid() and b.blocked_id = sender_id));
-- Members write while the event is on (not cancelled).
create policy "messages: members write" on public.event_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_chat_member(event_id)
              and exists (select 1 from public.events e
                          where e.id = event_id and e.status = 'published'));
-- Your own messages, and hosts can remove anything in their event's chat.
create policy "messages: sender or host deletes" on public.event_messages for delete to authenticated
  using (sender_id = auth.uid() or public.is_event_host(event_id));

create policy "blocks: own" on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

create policy "chat state: own" on public.chat_state for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- No policies on reports: written through report_message only.

-- Reports a message (keeps a copy of the text in case it's deleted). Optionally
-- blocks the sender too. Returns the report id.
create function public.report_message(p_message_id uuid, p_reason text, p_block boolean default false)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_msg public.event_messages;
  v_id uuid;
begin
  select * into v_msg from public.event_messages where id = p_message_id;
  if v_msg.id is null or not public.is_chat_member(v_msg.event_id) then
    raise exception 'Message not found' using errcode = 'P0002';
  end if;
  insert into public.reports (reporter_id, event_id, message_id, reported_user_id, reason, message_body)
  values (auth.uid(), v_msg.event_id, v_msg.id, v_msg.sender_id, left(p_reason, 500), v_msg.body)
  returning id into v_id;
  if p_block and v_msg.sender_id <> auth.uid() then
    insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), v_msg.sender_id)
    on conflict do nothing;
  end if;
  return v_id;
end $$;
revoke execute on function public.report_message(uuid, text, boolean) from public, anon;
grant execute on function public.report_message(uuid, text, boolean) to authenticated;

-- Unread messages for the caller (row-level security hides blocked people's).
create function public.chat_unread(p_event uuid) returns int
language sql stable security invoker set search_path = '' as $$
  select count(*)::int from public.event_messages m
  where m.event_id = p_event and m.sender_id <> auth.uid()
    and m.created_at > coalesce(
      (select s.last_read_at from public.chat_state s
       where s.event_id = p_event and s.user_id = auth.uid()), '-infinity'::timestamptz);
$$;
revoke execute on function public.chat_unread(uuid) from public, anon;
grant execute on function public.chat_unread(uuid) to authenticated;

-- Marks the chat read: remembers the time and clears its notifications.
create function public.mark_chat_read(p_event uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.chat_state (event_id, user_id, last_read_at)
  values (p_event, auth.uid(), now())
  on conflict (event_id, user_id) do update set last_read_at = excluded.last_read_at;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and event_id = p_event and type = 'chat' and read_at is null;
end $$;
revoke execute on function public.mark_chat_read(uuid) from public, anon;
grant execute on function public.mark_chat_read(uuid) to authenticated;

-- =====================================================================
-- Chat notifications. One unread "chat" notification per person and event
-- collects new messages (count + latest), so a lively chat sends one push
-- until it's read, not one per message.
-- =====================================================================
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'rsvp_yes','rsvp_maybe','rsvp_no','dish_claimed','dish_assigned','invited','event_updated',
  'event_cancelled','nudge','reminder','post','chat'));

-- Nobody hears from someone they blocked, whatever the notification.
create or replace function public.notify_user(
  p_user uuid, p_type text, p_event uuid, p_actor uuid, p_data jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, event_id, actor_id, data)
  select p_user, p_type, p_event, p_actor, coalesce(p_data, '{}'::jsonb)
  where p_user is not null
    and p_user is distinct from p_actor
    and exists (select 1 from public.profiles where id = p_user)
    and not exists (select 1 from public.blocks b where b.blocker_id = p_user and b.blocked_id = p_actor);
$$;

create function public.on_message_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_title text;
  v_name text;
  v_data jsonb;
begin
  select title into v_title from public.events where id = new.event_id;
  select nullif(display_name, '') into v_name from public.profiles where id = new.sender_id;
  v_data := jsonb_build_object('event_title', v_title, 'name', coalesce(v_name, 'Someone'),
                               'body', left(new.body, 140));
  for v_member in
    select m from public.chat_member_ids(new.event_id) m
    where m <> new.sender_id
      and not exists (select 1 from public.chat_state s
                      where s.event_id = new.event_id and s.user_id = m and s.muted)
      and not exists (select 1 from public.blocks b where b.blocker_id = m and b.blocked_id = new.sender_id)
  loop
    update public.notifications
       set data = v_data || jsonb_build_object('count', coalesce((data->>'count')::int, 1) + 1),
           actor_id = new.sender_id,
           created_at = now()
     where user_id = v_member and event_id = new.event_id and type = 'chat' and read_at is null;
    if not found then
      perform public.notify_user(v_member, 'chat', new.event_id, new.sender_id,
                                 v_data || jsonb_build_object('count', 1));
    end if;
  end loop;
  return new;
end $$;
create trigger event_messages_notify after insert on public.event_messages
  for each row execute function public.on_message_notify();
revoke execute on function public.on_message_notify() from public, anon, authenticated;

-- Live chat on the event screen.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.event_messages;
  end if;
end $$;
