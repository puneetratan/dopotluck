-- Messages from the website's Contact us form. The website saves each one here first
-- (so nothing is lost if email delivery fails), then emails it to the team.
-- Only the website's server (service role) can write or read them.

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  email text not null check (
    char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  topic text not null check (topic in ('help', 'feedback', 'privacy', 'report', 'other')),
  message text not null check (char_length(btrim(message)) between 10 and 4000),
  -- A one-way hash of the sender's network address, only to limit repeat sending.
  sender_key text check (char_length(sender_key) <= 128),
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);

create index contact_messages_sender_recent on public.contact_messages (sender_key, created_at);

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;

-- Saves a message; at most 5 an hour from one sender. Returns the new message's id.
create function public.submit_contact(
  p_name text, p_email text, p_topic text, p_message text, p_sender_key text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_sender_key is not null and (
    select count(*) from public.contact_messages
    where sender_key = p_sender_key and created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'Too many messages. Please try again in an hour.' using errcode = 'P0001';
  end if;

  insert into public.contact_messages (name, email, topic, message, sender_key)
  values (btrim(p_name), lower(btrim(p_email)), p_topic, btrim(p_message), p_sender_key)
  returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.submit_contact(text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_contact(text, text, text, text, text) to service_role;

-- The privacy policy promises contact messages are deleted after two years.
create function public.purge_old_contact_messages() returns void
language sql security definer set search_path = '' as $$
  delete from public.contact_messages where created_at < now() - interval '2 years';
$$;
revoke execute on function public.purge_old_contact_messages() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('dopotluck-purge-contact', '41 3 * * *',
      'select public.purge_old_contact_messages()');
  end if;
end $$;
