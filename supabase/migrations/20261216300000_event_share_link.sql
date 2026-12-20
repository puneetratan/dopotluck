-- One shareable link per event ("Anyone with this link can RSVP").
-- It is an invites row with channel 'link' and no person attached; its token goes
-- in the link the host shares in group chats, Messages or email.

create unique index invites_one_share_link_per_event
  on public.invites (event_id) where channel = 'link';

-- Returns the event's share-link token, creating it the first time. Hosts only.
create function public.event_share_token(p_event_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
begin
  if not public.is_event_host(p_event_id) then
    raise exception 'Only hosts can share the event link' using errcode = '42501';
  end if;

  select i.token into v_token from public.invites i
  where i.event_id = p_event_id and i.channel = 'link';

  if v_token is null then
    insert into public.invites (event_id, channel, invited_by)
    values (p_event_id, 'link', auth.uid())
    on conflict (event_id) where channel = 'link' do nothing
    returning token into v_token;

    if v_token is null then -- someone else created it a moment ago
      select i.token into v_token from public.invites i
      where i.event_id = p_event_id and i.channel = 'link';
    end if;
  end if;
  return v_token;
end $$;

revoke execute on function public.event_share_token(uuid) from public, anon;
grant execute on function public.event_share_token(uuid) to authenticated;
