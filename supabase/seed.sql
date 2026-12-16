-- Themes and templates shown on the "Pick a template" screen.
-- They are data, so new ones can ship without an app release.
-- Safe to re-run: existing rows are updated.

insert into public.themes (id, name, tokens, sort) values
  ('classic',  'Classic',      '{"bg":"#5A3E9A","accent":"#FCE1CC","ink":"#FFFFFF","motif":"pot"}', 0),
  ('holiday',  'Holiday',      '{"bg":"#1F5135","accent":"#E8B04B","ink":"#FFFFFF","motif":"star"}', 10),
  ('lights',   'Festival of Lights', '{"bg":"#4B2A6B","accent":"#F2A93B","ink":"#FFFFFF","motif":"diya"}', 20),
  ('harvest',  'Harvest',      '{"bg":"#7A3F12","accent":"#E3A33B","ink":"#FFFFFF","motif":"leaf"}', 30),
  ('eid',      'Eid',          '{"bg":"#0F5257","accent":"#E9C46A","ink":"#FFFFFF","motif":"moon"}', 40),
  ('brunch',   'Brunch',       '{"bg":"#D7E6DC","accent":"#2F6B4F","ink":"#1E1828","motif":"cup"}', 50),
  ('summer',   'Summer',       '{"bg":"#F5C451","accent":"#9A3412","ink":"#1E1828","motif":"sun"}', 60),
  ('birthday', 'Birthday',     '{"bg":"#5B4A9E","accent":"#F4B8C8","ink":"#FFFFFF","motif":"cake"}', 70),
  ('newyear',  'New Year',     '{"bg":"#141413","accent":"#C9A227","ink":"#FFFFFF","motif":"sparkle"}', 80)
on conflict (id) do update set name = excluded.name, tokens = excluded.tokens, sort = excluded.sort;

insert into public.templates (id, name, event_type, theme_id, menu, party_options, default_time, description, sort) values
  ('holiday-potluck', 'Holiday Potluck', 'potluck', 'holiday',
   '[{"name":"Appetizers","slots":3},{"name":"Mains","slots":3},{"name":"Desserts","slots":3}]', '{}', '18:00',
   'Bring a dish to share and some holiday cheer!', 10),
  ('diwali-potluck', 'Diwali Potluck', 'potluck', 'lights',
   '[{"name":"Snacks","slots":4},{"name":"Mains","slots":3},{"name":"Sweets","slots":4}]', '{}', '18:30',
   'Let''s light up the evening together. Bring a favourite dish and wear something festive!', 20),
  ('friendsgiving', 'Friendsgiving', 'potluck', 'harvest',
   '[{"name":"Mains","slots":3},{"name":"Sides","slots":4},{"name":"Pies","slots":3}]', '{}', '16:00',
   'A table full of friends and food. Sign up for a dish below.', 30),
  ('eid-gathering', 'Eid Gathering', 'potluck', 'eid',
   '[{"name":"Mains","slots":4},{"name":"Sides","slots":3},{"name":"Desserts","slots":3}]', '{}', '19:00',
   'Eid Mubarak! Join us to celebrate with family and friends.', 40),
  ('sunday-brunch', 'Sunday Brunch', 'potluck', 'brunch',
   '[{"name":"Savory","slots":3},{"name":"Sweet","slots":3},{"name":"Drinks","slots":2}]', '{}', '11:00',
   'Lazy Sunday, good coffee, better company.', 50),
  ('summer-bbq', 'Summer BBQ', 'potluck', 'summer',
   '[{"name":"Grill","slots":3},{"name":"Salads","slots":3},{"name":"Drinks","slots":3}]', '{}', '15:00',
   'Fire up the grill! Bring something to share.', 60),
  ('birthday-party', 'Birthday Party', 'party', 'birthday', '[]',
   '{"allow_plus_ones":true,"gift_note":"Your presence is the present!","show_guest_list":true}', '19:00',
   'Come celebrate with cake and good friends.', 70),
  ('new-years-eve', 'New Year''s Eve', 'party', 'newyear', '[]',
   '{"dress_code":"Sparkle","countdown":true,"show_guest_list":true}', '21:00',
   'Ring in the new year with us!', 80),
  ('game-night', 'Game Night', 'party', 'classic',
   '[{"name":"Snacks","slots":4}]', '{"byob":true,"show_guest_list":true}', '19:30',
   'Board games, snacks and friendly competition. BYOB.', 90)
on conflict (id) do update set
  name = excluded.name, event_type = excluded.event_type, theme_id = excluded.theme_id,
  menu = excluded.menu, party_options = excluded.party_options, default_time = excluded.default_time,
  description = excluded.description, sort = excluded.sort;
