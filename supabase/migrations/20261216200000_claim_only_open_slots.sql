-- Fix: claim_slot treated any slot without a claimer as open. Dishes the host
-- brings have no claimer (hosts have no invite), so a guest could claim the host's
-- dish and then edit it. A slot is open only when nobody is bringing anything in it.

create or replace function public.claim_slot(p_item_id uuid, p_name text default null)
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
   where id = p_item_id
     and claimed_by is null
     and name is null
     and provider = 'guest'
  returning * into v_item;

  if v_item.id is null then
    raise exception 'Someone already took this dish' using errcode = 'P0001', hint = 'slot_taken';
  end if;
  return v_item;
end $$;
