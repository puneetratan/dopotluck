-- v1 server side: guests joining from links, web RSVPs, notifications, nudges,
-- reminders and account deletion.

-- =====================================================================
-- App users opening an invite link
-- =====================================================================

-- Attaches the caller to the event behind a link and returns the event id.
-- Personal links (one person's invite) are claimed if nobody has them yet;
-- share links and already-claimed links add the caller as a new guest.
create function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_invite public.invites;
  v_event  public.events;
  v_name   text;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  select * into v_invite from public.invites where token = p_token and removed_at is null;
  if v_invite.id is null then
    raise exception 'This invite link is not valid anymore' using errcode = 'P0002';
  end if;
  select * into v_event from public.events where id = v_invite.event_id;
  if v_event.status = 'draft' then
    raise exception 'This invite link is not valid anymore' using errcode = 'P0002';
  end if;

  -- Hosts and people already on the list just go to the event.
  if public.is_event_host(v_event.id)
     or exists (select 1 from public.invites i
                where i.event_id = v_event.id and i.user_id = v_uid and i.removed_at is null) then
    return v_event.id;
  end if;

  if v_invite.channel <> 'link' and v_invite.user_id is null then
    update public.invites set user_id = v_uid where id = v_invite.id;
  else
    select nullif(display_name, '') into v_name from public.profiles where id = v_uid;
    insert into public.invites (event_id, user_id, name, channel, invited_by)
    values (v_event.id, v_uid, v_name, 'app', v_invite.invited_by)
    on conflict (event_id, user_id) do update set removed_at = null;
  end if;
  return v_event.id;
end $$;

-- =====================================================================
-- Web guests (no account). Only the RSVP website's server may call these,
-- with the service key; the token in the link is the only credential.
-- =====================================================================

create function public.guest_event(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_invite public.invites;
  v_event  public.events;
  v_rsvp   public.rsvps;
  v_show_address boolean;
begin
  select * into v_invite from public.invites where token = p_token and removed_at is null;
  if v_invite.id is null then return null; end if;
  select * into v_event from public.events where id = v_invite.event_id;
  if v_event.status = 'draft' then return null; end if;
  select * into v_rsvp from public.rsvps where invite_id = v_invite.id;

  v_show_address := v_event.address_visibility = 'all' or coalesce(v_rsvp.status = 'yes', false);

  return jsonb_build_object(
    'event', jsonb_build_object(
      'title', v_event.title,
      'type', v_event.type,
      'status', v_event.status,
      'description', v_event.description,
      'starts_at', v_event.starts_at,
      'ends_at', v_event.ends_at,
      'timezone', v_event.timezone,
      'location_name', v_event.location_name,
      'address', case when v_show_address then v_event.address end,
      'address_hidden', v_event.address is not null and not v_show_address,
      'party_options', v_event.party_options,
      'theme', (select to_jsonb(t.tokens) from public.themes t where t.id = v_event.theme_id),
      'host_name', (select nullif(p.display_name, '') from public.profiles p where p.id = v_event.host_id)
    ),
    'invite', jsonb_build_object(
      'is_share_link', v_invite.channel = 'link',
      'name', v_invite.name,
      'rsvp', case when v_rsvp.invite_id is null then null else jsonb_build_object(
        'status', v_rsvp.status, 'adults', v_rsvp.adults, 'kids', v_rsvp.kids,
        'dietary_note', v_rsvp.dietary_note) end
    ),
    'menu', coalesce((
      select jsonb_agg(jsonb_build_object(
        'category', c.name,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', m.name,
            -- First names only: web pages can be forwarded.
            'who', case when m.provider = 'host' then 'Host'
                        when i.name is not null then split_part(i.name, ' ', 1) end,
            'open', m.name is null and m.claimed_by is null and m.provider = 'guest'
          ) order by m.created_at)
          from public.menu_items m left join public.invites i on i.id = m.claimed_by
          where m.category_id = c.id), '[]'::jsonb)
      ) order by c.sort)
      from public.menu_categories c where c.event_id = v_event.id), '[]'::jsonb),
    'going', (select coalesce(sum(r.adults + r.kids), 0) from public.rsvps r
              join public.invites i on i.id = r.invite_id
              where i.event_id = v_event.id and i.removed_at is null and r.status = 'yes')
  );
end $$;

-- Records a web RSVP. On a share link the guest's name is required and they get
-- their own invite (and token, which the website keeps in a cookie).
create function public.guest_rsvp(
  p_token text,
  p_name text,
  p_status public.rsvp_status,
  p_adults int default 1,
  p_kids int default 0,
  p_dietary_note text default null,
  p_message text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_invite public.invites;
  v_event  public.events;
  v_name   text := nullif(trim(p_name), '');
begin
  select * into v_invite from public.invites where token = p_token and removed_at is null;
  if v_invite.id is null then
    raise exception 'This invite link is not valid anymore' using errcode = 'P0002';
  end if;
  select * into v_event from public.events where id = v_invite.event_id;
  if v_event.status <> 'published' then
    raise exception 'This event is not taking RSVPs' using errcode = 'P0001';
  end if;

  if v_invite.channel = 'link' then
    if v_name is null then
      raise exception 'Please tell the host your name' using errcode = '22023';
    end if;
    insert into public.invites (event_id, name, channel, invited_by)
    values (v_event.id, left(v_name, 60), 'web', v_invite.invited_by)
    returning * into v_invite;
  elsif v_name is not null and v_invite.name is distinct from v_name then
    update public.invites set name = left(v_name, 60) where id = v_invite.id;
  end if;

  insert into public.rsvps (invite_id, status, adults, kids, dietary_note, message, via)
  values (v_invite.id, p_status,
          case when p_status = 'no' then 0 else greatest(p_adults, 0) end,
          case when p_status = 'no' then 0 else greatest(p_kids, 0) end,
          nullif(trim(p_dietary_note), ''), nullif(trim(p_message), ''), 'web')
  on conflict (invite_id) do update set
    status = excluded.status, adults = excluded.adults, kids = excluded.kids,
    dietary_note = excluded.dietary_note, message = excluded.message, via = 'web';

  return jsonb_build_object('token', v_invite.token);
end $$;

revoke execute on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
revoke execute on function public.guest_event(text) from public, anon, authenticated;
revoke execute on function public.guest_rsvp(text, text, public.rsvp_status, int, int, text, text)
  from public, anon, authenticated;
grant execute on function public.guest_event(text) to service_role;
grant execute on function public.guest_rsvp(text, text, public.rsvp_status, int, int, text, text)
  to service_role;

-- =====================================================================
-- Notifications: written by triggers, read in the app, pushed by the
-- `push` Edge Function (which sets pushed_at).
-- =====================================================================
alter table public.notifications add column pushed_at timestamptz;
create index notifications_unpushed on public.notifications (created_at) where pushed_at is null;

create function public.notify_user(
  p_user uuid, p_type text, p_event uuid, p_actor uuid, p_data jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, event_id, actor_id, data)
  select p_user, p_type, p_event, p_actor, coalesce(p_data, '{}'::jsonb)
  where p_user is not null
    and p_user is distinct from p_actor
    and exists (select 1 from public.profiles where id = p_user);
$$;

create function public.event_host_ids(p_event uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select host_id from public.events where id = p_event
  union
  select user_id from public.event_hosts where event_id = p_event;
$$;

create function public.event_guest_ids(p_event uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct user_id from public.invites
  where event_id = p_event and user_id is not null and removed_at is null;
$$;

-- RSVPs → hosts
create function public.on_rsvp_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invites;
  v_title text;
  v_host uuid;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  select * into v_inv from public.invites where id = new.invite_id;
  select title into v_title from public.events where id = v_inv.event_id;
  for v_host in select public.event_host_ids(v_inv.event_id) loop
    perform public.notify_user(v_host, 'rsvp_' || new.status, v_inv.event_id, v_inv.user_id,
      jsonb_build_object('name', coalesce(v_inv.name, 'A guest'), 'event_title', v_title,
                         'via', new.via, 'adults', new.adults, 'kids', new.kids));
  end loop;
  return new;
end $$;
create trigger rsvps_notify after insert or update on public.rsvps
  for each row execute function public.on_rsvp_notify();

-- Dishes claimed / changed → hosts
create function public.on_dish_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invites;
  v_title text;
  v_cat text;
  v_host uuid;
  v_changed boolean;
begin
  if new.claimed_by is null or new.name is null then return new; end if;
  if tg_op = 'UPDATE' and old.claimed_by is not distinct from new.claimed_by
     and old.name is not distinct from new.name then
    return new;
  end if;
  v_changed := tg_op = 'UPDATE' and old.claimed_by is not distinct from new.claimed_by
               and old.name is not null;
  select * into v_inv from public.invites where id = new.claimed_by;
  select title into v_title from public.events where id = new.event_id;
  select name into v_cat from public.menu_categories where id = new.category_id;
  for v_host in select public.event_host_ids(new.event_id) loop
    perform public.notify_user(v_host, 'dish_claimed', new.event_id, v_inv.user_id,
      jsonb_build_object('name', coalesce(v_inv.name, 'A guest'), 'dish', new.name,
                         'category', v_cat, 'event_title', v_title, 'changed', v_changed));
  end loop;
  return new;
end $$;
create trigger menu_items_notify after insert or update on public.menu_items
  for each row execute function public.on_dish_notify();

-- Invited (an app user added to the guest list) → that user
create function public.on_invite_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events;
begin
  if new.user_id is null or new.channel = 'link' then return new; end if;
  if tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id then return new; end if;
  if new.user_id = auth.uid() then return new; end if; -- they opened the link themselves
  select * into v_event from public.events where id = new.event_id;
  if v_event.status <> 'published' then return new; end if;
  perform public.notify_user(new.user_id, 'invited', new.event_id, coalesce(new.invited_by, v_event.host_id),
    jsonb_build_object('event_title', v_event.title,
                       'host_name', (select display_name from public.profiles where id = v_event.host_id),
                       'starts_at', v_event.starts_at, 'timezone', v_event.timezone));
  return new;
end $$;
create trigger invites_notify after insert or update of user_id on public.invites
  for each row execute function public.on_invite_notify();

-- Event changed or cancelled → guests with the app
create function public.on_event_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_guest uuid;
  v_type text;
  v_changes text[] := '{}';
begin
  if old.status = 'published' and new.status = 'cancelled' then
    v_type := 'event_cancelled';
  elsif new.status = 'published' and old.status = 'published' then
    if new.starts_at is distinct from old.starts_at then v_changes := array_append(v_changes, 'time'); end if;
    if new.location_name is distinct from old.location_name
       or new.address is distinct from old.address then v_changes := array_append(v_changes, 'place'); end if;
    if new.title is distinct from old.title then v_changes := array_append(v_changes, 'name'); end if;
    if cardinality(v_changes) = 0 then return new; end if;
    v_type := 'event_updated';
  else
    return new;
  end if;
  for v_guest in select public.event_guest_ids(new.id) loop
    perform public.notify_user(v_guest, v_type, new.id, auth.uid(),
      jsonb_build_object('event_title', new.title, 'changes', to_jsonb(v_changes),
                         'starts_at', new.starts_at, 'old_starts_at', old.starts_at,
                         'timezone', new.timezone));
  end loop;
  return new;
end $$;
create trigger events_notify after update on public.events
  for each row execute function public.on_event_notify();

-- Host posted an update → guests with the app
create function public.on_post_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_guest uuid;
  v_title text;
begin
  select title into v_title from public.events where id = new.event_id;
  for v_guest in select public.event_guest_ids(new.event_id) loop
    perform public.notify_user(v_guest, 'post', new.event_id, new.author_id,
      jsonb_build_object('event_title', v_title, 'body', left(new.body, 140)));
  end loop;
  return new;
end $$;
create trigger event_posts_notify after insert on public.event_posts
  for each row execute function public.on_post_notify();

-- =====================================================================
-- Nudges: the host reminds guests with the app (others get a text from
-- the host's phone, handled in the app). Returns how many were nudged.
-- =====================================================================
create function public.nudge_guests(p_event_id uuid, p_audience text, p_message text)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_count int := 0;
  v_user uuid;
  v_title text;
begin
  if not public.is_event_host(p_event_id) then
    raise exception 'Only hosts can nudge guests' using errcode = '42501';
  end if;
  if p_audience not in ('going_no_dish', 'no_reply', 'all') then
    raise exception 'Unknown audience' using errcode = '22023';
  end if;
  select title into v_title from public.events where id = p_event_id;

  for v_user in
    select distinct i.user_id from public.invites i
    left join public.rsvps r on r.invite_id = i.id
    where i.event_id = p_event_id and i.user_id is not null and i.removed_at is null
      and case p_audience
            when 'no_reply' then r.invite_id is null
            when 'going_no_dish' then r.status = 'yes' and not exists (
              select 1 from public.menu_items m where m.claimed_by = i.id)
            else true end
  loop
    perform public.notify_user(v_user, 'nudge', p_event_id, auth.uid(),
      jsonb_build_object('event_title', v_title, 'body', left(coalesce(p_message, ''), 300)));
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

revoke execute on function public.nudge_guests(uuid, text, text) from public, anon;
grant execute on function public.nudge_guests(uuid, text, text) to authenticated;

-- =====================================================================
-- Reminders: the day before, every guest going (and the host) gets one.
-- Run hourly by pg_cron where available (Supabase); safe to run often.
-- =====================================================================
alter table public.events add column reminded_at timestamptz;

create function public.queue_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events;
  v_user uuid;
  v_count int := 0;
begin
  for v_event in
    select * from public.events
    where status = 'published' and reminded_at is null
      and starts_at between now() + interval '20 hours' and now() + interval '28 hours'
  loop
    for v_user in
      select i.user_id from public.invites i join public.rsvps r on r.invite_id = i.id
      where i.event_id = v_event.id and i.user_id is not null and i.removed_at is null
        and r.status in ('yes', 'maybe')
      union select public.event_host_ids(v_event.id)
    loop
      perform public.notify_user(v_user, 'reminder', v_event.id, null,
        jsonb_build_object('event_title', v_event.title, 'starts_at', v_event.starts_at,
                           'timezone', v_event.timezone));
      v_count := v_count + 1;
    end loop;
    update public.events set reminded_at = now() where id = v_event.id;
  end loop;
  return v_count;
end $$;
revoke execute on function public.queue_reminders() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('dopotluck-reminders', '7 * * * *', 'select public.queue_reminders()');
  end if;
end $$;

-- Keep the new reminded_at column out of the API like legacy_id.
-- (events SELECT is granted column by column in the initial migration.)

-- =====================================================================
-- Delete my account (required by the App Store). Events the person hosts
-- are deleted; their RSVPs and dishes at other events stay as "Former guest".
-- =====================================================================
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  delete from public.events where host_id = v_uid;
  delete from public.event_hosts where user_id = v_uid;
  update public.invites
     set user_id = null, name = 'Former guest', phone = null, email = null
   where user_id = v_uid;
  update public.invites set invited_by = null where invited_by = v_uid;
  update public.menu_items set created_by = null where created_by = v_uid;
  update public.menu_items set assigned_by = null where assigned_by = v_uid;
  update public.event_posts set author_id = null where author_id = v_uid;
  update public.event_photos set uploader_id = null where uploader_id = v_uid;
  update public.group_members set user_id = null where user_id = v_uid;
  update public.group_messages set sender_id = null where sender_id = v_uid;

  delete from auth.users where id = v_uid; -- cascades to profile, push tokens, notifications
end $$;

revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- Helper functions used only by triggers are not part of the API.
revoke execute on function public.notify_user(uuid, text, uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.event_host_ids(uuid) from public, anon, authenticated;
revoke execute on function public.event_guest_ids(uuid) from public, anon, authenticated;

-- Hosts can see the address of guests' web RSVPs etc. through existing rules;
-- the in-app notification list updates live.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
