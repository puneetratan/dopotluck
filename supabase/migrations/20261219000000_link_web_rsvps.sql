-- Web RSVPs reach the guest's app account.
--
-- A guest who answers on the website is saved by name only. They can now leave an email;
-- when someone signs in to the app with that (verified) email, their web RSVPs join their
-- account (link_my_invites). Opening a personal link in the app still claims it
-- (accept_invite). Either way, if they were already on that guest list through the app, the
-- two guests become one (merge_invite) instead of showing twice.

-- ---------------------------------------------------------------------
-- Merging two guests of the same event into one
-- ---------------------------------------------------------------------

-- Moving an RSVP between guests is not a new answer: hosts aren't notified again.
create or replace function public.on_rsvp_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invites;
  v_title text;
  v_host uuid;
begin
  if current_setting('dopotluck.merging', true) = 'on' then return new; end if;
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

-- Folds guest p_from into guest p_into (same event) and deletes p_from: the newer RSVP
-- wins, dishes move over, and a missing name or email is filled in. Internal only.
create function public.merge_invite(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_from public.invites;
  v_into public.invites;
  v_from_rsvp public.rsvps;
  v_into_rsvp public.rsvps;
begin
  select * into v_from from public.invites where id = p_from;
  select * into v_into from public.invites where id = p_into;
  if v_from.id is null or v_into.id is null or v_from.id = v_into.id
     or v_from.event_id <> v_into.event_id then
    raise exception 'These guests can''t be merged' using errcode = '22023';
  end if;

  perform set_config('dopotluck.merging', 'on', true);

  select * into v_from_rsvp from public.rsvps where invite_id = p_from;
  select * into v_into_rsvp from public.rsvps where invite_id = p_into;
  if v_from_rsvp.invite_id is not null
     and (v_into_rsvp.invite_id is null or v_from_rsvp.updated_at > v_into_rsvp.updated_at) then
    insert into public.rsvps (invite_id, status, adults, kids, plus_one_names, dietary_note,
                              message, via, updated_at)
    values (p_into, v_from_rsvp.status, v_from_rsvp.adults, v_from_rsvp.kids,
            v_from_rsvp.plus_one_names, v_from_rsvp.dietary_note, v_from_rsvp.message,
            v_from_rsvp.via, v_from_rsvp.updated_at)
    on conflict (invite_id) do update set
      status = excluded.status, adults = excluded.adults, kids = excluded.kids,
      plus_one_names = excluded.plus_one_names, dietary_note = excluded.dietary_note,
      message = excluded.message, via = excluded.via;
  end if;

  update public.menu_items set claimed_by = p_into where claimed_by = p_from;

  update public.invites set
    name  = coalesce(nullif(v_into.name, ''), v_from.name),
    email = coalesce(v_into.email, v_from.email),
    phone = coalesce(v_into.phone, v_from.phone)
  where id = p_into;

  delete from public.invites where id = p_from;

  perform set_config('dopotluck.merging', 'off', true);
end $$;

revoke execute on function public.merge_invite(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- App: web RSVPs left with the user's email join their account
-- ---------------------------------------------------------------------

-- Called by the app after sign-in and when the home screen loads. Only a verified email
-- counts (Google, Apple and email codes all verify it). Returns how many guests it linked.
create function public.link_my_invites() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_email text;
  v_inv   public.invites;
  v_mine  uuid;
  v_count int := 0;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select nullif(lower(email), '') into v_email
  from auth.users where id = v_uid and email_confirmed_at is not null;
  if v_email is null then return 0; end if;

  for v_inv in
    select i.* from public.invites i
    join public.events e on e.id = i.event_id
    where i.email = v_email::extensions.citext
      and i.user_id is null and i.removed_at is null and i.channel <> 'link'
      and e.status <> 'draft'
      and e.host_id <> v_uid
      and not exists (select 1 from public.event_hosts h
                      where h.event_id = e.id and h.user_id = v_uid)
    order by i.created_at
  loop
    select id into v_mine from public.invites
    where event_id = v_inv.event_id and user_id = v_uid;
    if v_mine is null then
      update public.invites set user_id = v_uid where id = v_inv.id;
    else
      update public.invites set removed_at = null where id = v_mine;
      perform public.merge_invite(v_inv.id, v_mine);
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

revoke execute on function public.link_my_invites() from public, anon;
grant execute on function public.link_my_invites() to authenticated;

-- ---------------------------------------------------------------------
-- App: opening a personal link while already on that guest list merges the two
-- ---------------------------------------------------------------------
create or replace function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_invite public.invites;
  v_event  public.events;
  v_mine   public.invites;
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

  if public.is_event_host(v_event.id) then
    return v_event.id;
  end if;

  select * into v_mine from public.invites
  where event_id = v_event.id and user_id = v_uid and removed_at is null;
  if v_mine.id is not null then
    -- Already a guest: an unclaimed personal invite (e.g. their web RSVP) folds into theirs.
    if v_invite.channel <> 'link' and v_invite.user_id is null then
      perform public.merge_invite(v_invite.id, v_mine.id);
    end if;
    return v_event.id;
  end if;

  if v_invite.channel <> 'link' and v_invite.user_id is null then
    -- A guest they were removed from earlier would block the claim; fold it in instead.
    select * into v_mine from public.invites where event_id = v_event.id and user_id = v_uid;
    if v_mine.id is not null then
      update public.invites set removed_at = null where id = v_mine.id;
      perform public.merge_invite(v_invite.id, v_mine.id);
    else
      update public.invites set user_id = v_uid where id = v_invite.id;
    end if;
  else
    select nullif(display_name, '') into v_name from public.profiles where id = v_uid;
    insert into public.invites (event_id, user_id, name, channel, invited_by)
    values (v_event.id, v_uid, v_name, 'app', v_invite.invited_by)
    on conflict (event_id, user_id) do update set removed_at = null;
  end if;
  return v_event.id;
end $$;

-- ---------------------------------------------------------------------
-- Website: the RSVP form takes an optional email
-- ---------------------------------------------------------------------
drop function public.guest_rsvp(text, text, public.rsvp_status, int, int, text, text, text[]);

create function public.guest_rsvp(
  p_token text,
  p_name text,
  p_status public.rsvp_status,
  p_adults int default 1,
  p_kids int default 0,
  p_dietary_note text default null,
  p_message text default null,
  p_plus_one_names text[] default '{}',
  p_email text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_invite public.invites;
  v_event  public.events;
  v_name   text := nullif(trim(p_name), '');
  v_email  text := nullif(lower(trim(p_email)), '');
  v_plus   text[];
begin
  if v_email is not null
     and (length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'Please check your email address.' using errcode = '22023';
  end if;

  select * into v_invite from public.invites where token = p_token and removed_at is null;
  if v_invite.id is null then
    raise exception 'This invite link is not valid anymore' using errcode = 'P0002';
  end if;
  select * into v_event from public.events where id = v_invite.event_id;
  if v_event.status <> 'published' then
    raise exception 'This event is not taking RSVPs' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(left(trim(n), 60)), '{}') into v_plus
  from unnest(coalesce(p_plus_one_names, '{}')) as n where nullif(trim(n), '') is not null;
  if p_status = 'no' then v_plus := '{}'; end if;

  if v_invite.channel = 'link' then
    if v_name is null then
      raise exception 'Please tell the host your name' using errcode = '22023';
    end if;
    insert into public.invites (event_id, name, email, channel, invited_by)
    values (v_event.id, left(v_name, 60), v_email, 'web', v_invite.invited_by)
    returning * into v_invite;
  else
    update public.invites set
      name  = coalesce(left(v_name, 60), name),
      email = coalesce(v_email::extensions.citext, email)
    where id = v_invite.id
    returning * into v_invite;
  end if;

  insert into public.rsvps (invite_id, status, adults, kids, plus_one_names, dietary_note, message, via)
  values (v_invite.id, p_status,
          case when p_status = 'no' then 0 else greatest(p_adults, 0) end,
          case when p_status = 'no' then 0 else greatest(p_kids, 0) end,
          v_plus[1:10],
          nullif(trim(p_dietary_note), ''), nullif(trim(p_message), ''), 'web')
  on conflict (invite_id) do update set
    status = excluded.status, adults = excluded.adults, kids = excluded.kids,
    plus_one_names = excluded.plus_one_names,
    dietary_note = excluded.dietary_note, message = excluded.message, via = 'web';

  return jsonb_build_object('token', v_invite.token);
end $$;

revoke execute on function public.guest_rsvp(text, text, public.rsvp_status, int, int, text, text, text[], text)
  from public, anon, authenticated;
grant execute on function public.guest_rsvp(text, text, public.rsvp_status, int, int, text, text, text[], text)
  to service_role;

-- The email on a personal invite (to fill in the form) and whether it is in someone's app.
create function public.guest_account(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', i.email, 'in_app', i.user_id is not null)
  from public.invites i
  where i.token = p_token and i.removed_at is null and i.channel <> 'link';
$$;

revoke execute on function public.guest_account(text) from public, anon, authenticated;
grant execute on function public.guest_account(text) to service_role;
