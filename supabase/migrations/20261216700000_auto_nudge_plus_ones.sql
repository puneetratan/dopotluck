-- Automatic "still needed" nudge 3 days before, and +1 names on web RSVPs.

-- ---------------------------------------------------------------------
-- Auto nudge: about 3 days before, guests who are going but bringing
-- nothing get one nudge if slots are still open. Hosts can switch it off
-- (events.party_options.auto_nudge = false). Runs hourly via pg_cron.
-- ---------------------------------------------------------------------
alter table public.events add column auto_nudged_at timestamptz;

create function public.queue_auto_nudges() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events;
  v_open  text;
  v_user  uuid;
  v_count int := 0;
begin
  for v_event in
    select * from public.events e
    where e.status = 'published' and e.auto_nudged_at is null
      and e.starts_at between now() + interval '66 hours' and now() + interval '78 hours'
      and coalesce((e.party_options->>'auto_nudge')::boolean, true)
  loop
    select string_agg(n || ' ' || lower(name), ', ' order by sort) into v_open
    from (
      select c.name, c.sort, count(*) as n
      from public.menu_items m join public.menu_categories c on c.id = m.category_id
      where m.event_id = v_event.id and m.name is null and m.claimed_by is null and m.provider = 'guest'
      group by c.name, c.sort
    ) open_slots;

    if v_open is not null then
      for v_user in
        select distinct i.user_id from public.invites i
        join public.rsvps r on r.invite_id = i.id
        where i.event_id = v_event.id and i.user_id is not null and i.removed_at is null
          and r.status = 'yes'
          and not exists (select 1 from public.menu_items m where m.claimed_by = i.id)
      loop
        perform public.notify_user(v_user, 'nudge', v_event.id, null,
          jsonb_build_object('event_title', v_event.title,
                             'body', 'Still open: ' || v_open || '. Can you grab one?',
                             'auto', true));
        v_count := v_count + 1;
      end loop;
    end if;
    update public.events set auto_nudged_at = now() where id = v_event.id;
  end loop;
  return v_count;
end $$;
revoke execute on function public.queue_auto_nudges() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('dopotluck-auto-nudges', '17 * * * *', 'select public.queue_auto_nudges()');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Web RSVPs can name their +1s.
-- ---------------------------------------------------------------------
drop function public.guest_rsvp(text, text, public.rsvp_status, int, int, text, text);

create function public.guest_rsvp(
  p_token text,
  p_name text,
  p_status public.rsvp_status,
  p_adults int default 1,
  p_kids int default 0,
  p_dietary_note text default null,
  p_message text default null,
  p_plus_one_names text[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_invite public.invites;
  v_event  public.events;
  v_name   text := nullif(trim(p_name), '');
  v_plus   text[];
begin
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
    insert into public.invites (event_id, name, channel, invited_by)
    values (v_event.id, left(v_name, 60), 'web', v_invite.invited_by)
    returning * into v_invite;
  elsif v_name is not null and v_invite.name is distinct from v_name then
    update public.invites set name = left(v_name, 60) where id = v_invite.id;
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

revoke execute on function public.guest_rsvp(text, text, public.rsvp_status, int, int, text, text, text[])
  from public, anon, authenticated;
grant execute on function public.guest_rsvp(text, text, public.rsvp_status, int, int, text, text, text[])
  to service_role;
