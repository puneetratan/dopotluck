-- create_event: one call that creates the event, its menu categories and one open
-- slot per dish, all in one transaction (no half-made events if the network drops).
--
-- Runs with the caller's rights, so the row-level security rules still apply.
-- Input keys are snake_case (see toCreateEventPayload in packages/shared).

create function public.create_event(p_event jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id      uuid;
  v_cat     jsonb;
  v_cat_id  uuid;
  v_sort    int := 0;
  v_slots   int;
  v_menu    jsonb := coalesce(p_event->'menu', '[]'::jsonb);
  v_tz      text := p_event->>'timezone';
begin
  if auth.uid() is null then
    raise exception 'Sign in to create an event' using errcode = '42501';
  end if;
  if v_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    raise exception 'Unknown time zone: %', coalesce(v_tz, '(none)') using errcode = '22023';
  end if;
  if jsonb_typeof(v_menu) <> 'array' or jsonb_array_length(v_menu) > 12 then
    raise exception 'A menu can have at most 12 categories' using errcode = '22023';
  end if;

  insert into public.events (
    host_id, type, status, title, description, template_id, theme_id,
    starts_at, ends_at, timezone, location_name, address, address_visibility,
    capacity, allow_guest_dishes, party_options
  ) values (
    auth.uid(),
    (p_event->>'type')::public.event_type,
    coalesce((p_event->>'status')::public.event_status, 'published'),
    trim(p_event->>'title'),
    nullif(trim(p_event->>'description'), ''),
    p_event->>'template_id',
    p_event->>'theme_id',
    (p_event->>'starts_at')::timestamptz,
    (p_event->>'ends_at')::timestamptz,
    v_tz,
    nullif(trim(p_event->>'location_name'), ''),
    nullif(trim(p_event->>'address'), ''),
    coalesce(p_event->>'address_visibility', 'going'),
    (p_event->>'capacity')::int,
    coalesce((p_event->>'allow_guest_dishes')::boolean, true),
    coalesce(p_event->'party_options', '{}'::jsonb)
  )
  returning id into v_id;

  for v_cat in select value from jsonb_array_elements(v_menu) loop
    v_slots := (v_cat->>'slots')::int;
    if nullif(trim(v_cat->>'name'), '') is null or v_slots is null or v_slots not between 0 and 30 then
      raise exception 'Each menu category needs a name and 0–30 slots' using errcode = '22023';
    end if;

    insert into public.menu_categories (event_id, name, slot_count, sort)
    values (v_id, trim(v_cat->>'name'), v_slots, v_sort)
    returning id into v_cat_id;

    insert into public.menu_items (event_id, category_id, created_by)
    select v_id, v_cat_id, auth.uid() from generate_series(1, v_slots);

    v_sort := v_sort + 1;
  end loop;

  return v_id;
end $$;

revoke execute on function public.create_event(jsonb) from public, anon;
grant execute on function public.create_event(jsonb) to authenticated;
