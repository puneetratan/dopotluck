-- Host assigns a dish to a guest ("Ravi: samosas"); the guest accepts or declines.
-- Host resets the share link when it has been forwarded too widely.

-- The host puts a guest down for an open slot. The guest is notified.
create function public.assign_slot(p_item_id uuid, p_invite_id uuid, p_dish text default null)
returns public.menu_items
language plpgsql security definer set search_path = '' as $$
declare
  v_item public.menu_items;
  v_inv  public.invites;
begin
  select * into v_item from public.menu_items where id = p_item_id;
  if v_item.id is null or not public.is_event_host(v_item.event_id) then
    raise exception 'Only hosts can assign dishes' using errcode = '42501';
  end if;
  select * into v_inv from public.invites
  where id = p_invite_id and event_id = v_item.event_id and removed_at is null;
  if v_inv.id is null then
    raise exception 'That guest is not invited to this event' using errcode = '22023';
  end if;

  update public.menu_items
     set claimed_by = v_inv.id,
         name = coalesce(nullif(trim(p_dish), ''), name),
         assigned_by = auth.uid(),
         assignment_state = 'pending'
   where id = p_item_id and claimed_by is null and name is null and provider = 'guest'
  returning * into v_item;
  if v_item.id is null then
    raise exception 'Someone already took this dish' using errcode = 'P0001';
  end if;

  perform public.notify_user(v_inv.user_id, 'dish_assigned', v_item.event_id, auth.uid(),
    jsonb_build_object(
      'dish', v_item.name,
      'category', (select name from public.menu_categories where id = v_item.category_id),
      'event_title', (select title from public.events where id = v_item.event_id),
      'host_name', (select display_name from public.profiles where id = auth.uid())));
  return v_item;
end $$;

-- The assigned guest says yes (keeps the dish) or no (the slot opens again).
create function public.respond_assignment(p_item_id uuid, p_accept boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_item public.menu_items;
  v_inv  public.invites;
  v_host uuid;
begin
  select m.* into v_item from public.menu_items m
  join public.invites i on i.id = m.claimed_by
  where m.id = p_item_id and i.user_id = auth.uid() and m.assignment_state = 'pending';
  if v_item.id is null then
    raise exception 'Nothing to answer here' using errcode = 'P0002';
  end if;
  select * into v_inv from public.invites where id = v_item.claimed_by;

  if p_accept then
    update public.menu_items set assignment_state = 'accepted' where id = p_item_id;
  else
    update public.menu_items
       set claimed_by = null, name = null, assigned_by = null, assignment_state = null
     where id = p_item_id;
    for v_host in select public.event_host_ids(v_item.event_id) loop
      perform public.notify_user(v_host, 'dish_assigned', v_item.event_id, auth.uid(),
        jsonb_build_object('name', coalesce(v_inv.name, 'A guest'), 'dish', v_item.name,
                           'declined', true,
                           'event_title', (select title from public.events where id = v_item.event_id)));
    end loop;
  end if;
end $$;

-- Dish notifications to hosts: not for a dish the host just assigned (still pending);
-- yes when the guest accepts it.
create or replace function public.on_dish_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invites;
  v_title text;
  v_cat text;
  v_host uuid;
  v_changed boolean;
  v_accepted boolean;
begin
  if new.claimed_by is null or new.name is null then return new; end if;
  if new.assignment_state = 'pending' then return new; end if;
  v_accepted := tg_op = 'UPDATE' and old.assignment_state = 'pending'
                and new.assignment_state = 'accepted';
  if tg_op = 'UPDATE' and not v_accepted
     and old.claimed_by is not distinct from new.claimed_by
     and old.name is not distinct from new.name then
    return new;
  end if;
  v_changed := tg_op = 'UPDATE' and not v_accepted
               and old.claimed_by is not distinct from new.claimed_by and old.name is not null;
  select * into v_inv from public.invites where id = new.claimed_by;
  select title into v_title from public.events where id = new.event_id;
  select name into v_cat from public.menu_categories where id = new.category_id;
  for v_host in select public.event_host_ids(new.event_id) loop
    perform public.notify_user(v_host, 'dish_claimed', new.event_id, v_inv.user_id,
      jsonb_build_object('name', coalesce(v_inv.name, 'A guest'), 'dish', new.name,
                         'category', v_cat, 'event_title', v_title, 'changed', v_changed,
                         'accepted', v_accepted));
  end loop;
  return new;
end $$;

-- New share link; the old one stops working. Personal links are unaffected.
create function public.reset_share_link(p_event_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
begin
  if not public.is_event_host(p_event_id) then
    raise exception 'Only hosts can reset the link' using errcode = '42501';
  end if;
  update public.invites set token = replace(gen_random_uuid()::text, '-', '')
   where event_id = p_event_id and channel = 'link'
  returning token into v_token;
  return coalesce(v_token, public.event_share_token(p_event_id));
end $$;

revoke execute on function public.assign_slot(uuid, uuid, text) from public, anon;
revoke execute on function public.respond_assignment(uuid, boolean) from public, anon;
revoke execute on function public.reset_share_link(uuid) from public, anon;
grant execute on function public.assign_slot(uuid, uuid, text) to authenticated;
grant execute on function public.respond_assignment(uuid, boolean) to authenticated;
grant execute on function public.reset_share_link(uuid) to authenticated;
