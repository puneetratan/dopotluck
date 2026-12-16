# dopotluck v1: data model and migration plan

Backend: **Supabase (Postgres + Auth + Storage + row-level security)**.
Based on the old app's code and the **dev** database export (2026-12-16). Production may have more variety, so the migration script is checked against a production dry run before the real run.

---

## 1. What the old data looks like (dev export)

| | Count | Notes |
|---|---|---|
| Events (`eventlookup`) | 32 | All potlucks (the old app had no "party" type) |
| Profiles (`profile`) | 38 | Only **5 are real accounts** (have a `uid`). **33 are placeholders** for invited people who never signed up |
| Dishes (`menulookup`) | 33 | |
| RSVPs (`response`) | 34 | Only 15 have a headcount (`guest`) |
| Groups / group messages | 2 / 9 | |
| Notifications (`notificationlookup`) | 271 | Mostly repeated test noise |
| Leftover web RSVPs (`web`) | 2 | The function that should have processed them didn't finish |

### Quirks the migration must handle
1. **Time zones can be recovered.** `startDate` + `startTime` is the host's local time and `startTimeStamp` is the exact moment, so the difference gives the UTC offset. Dev data has offsets of −4, −5 and **+5.5**. `countryCode` is the host's *phone* code, not the event's location (one event has `+91` but an offset of −5), so the offset is the reliable signal.
2. **`eventType`** is sometimes a string (`"vegee"`) and sometimes a list (`["vegee","non-veg"]`).
3. **Invitees** mix phone numbers (40), dashed-email profile IDs (80) and junk (`"+1"`). There's at least one duplicate within an event.
4. **`inviteesDetails.details`** has a bogus `"undefined"` key in 22 of 32 events, and duplicates each person under both their phone number and their profile ID.
5. **One phone number is attached to 3 different profiles.** Phone numbers **can't be treated as unique** when matching people.
6. **Profile IDs are emails with `.` → `-`.** Reversing this is lossy for emails that really contain `-`. Use the `email` field when it exists, and flag unclear cases.
7. **Dishes:** `goodFor` / `howmany` are sometimes numbers and sometimes strings, with absurd values (`12121212`). `images` is a list, `""` or missing. **2 dishes have the same ID as their event** (an old bug).
8. **Who brings a dish:** `assignToMe` means the creator. `assignToOthers` + `assignTo` means another person (a phone number or profile ID). Neither means the creator.
9. **RSVPs** are keyed by profile ID. 3 come from people who weren't in the invitee list (they replied through the web page).
10. **The `sender` field in notifications** is sometimes an email and sometimes a display name.
11. **Device tokens** are old FCM tokens and won't work with the new app.
12. **Images** are spread across two storage buckets (`potluck-mobile-app`, `dopotluckapp`), plus Google profile photo URLs.

---

## 2. v1 schema (Postgres)

Conventions:
- `uuid` primary keys.
- `legacy_id` on every migrated table, so the migration can be re-run safely and traced back to the old record.
- Timestamps are stored in UTC (`timestamptz`), with the event's **IANA time zone** stored separately.

```sql
-- People ------------------------------------------------------------
create table profiles (
  id            uuid primary key references auth.users on delete cascade,
  display_name  text not null,
  avatar_url    text,
  phone         text,                 -- E.164; NOT unique (see quirk 5)
  email         citext,
  locale        text default 'en',
  timezone      text,                 -- IANA, e.g. 'America/New_York'
  dietary       text[] default '{}',  -- 'vegetarian','nut_allergy',…
  notify_prefs  jsonb default '{}',   -- per-type on/off switches
  legacy_id     text unique,          -- old profileId, e.g. 'abc@gmail-com'
  created_at    timestamptz default now()
);

create table push_tokens (
  user_id    uuid references profiles on delete cascade,
  token      text primary key,        -- Expo push token
  platform   text check (platform in ('ios','android')),
  updated_at timestamptz default now()
);

-- Templates & themes (data, not code) ---------------------------------
create table themes (
  id          text primary key,       -- 'holiday','lights','eid',…
  name        text not null,
  tokens      jsonb not null,         -- {bg, accent, ink, motif}
  cover_url   text,
  is_premium  boolean default false,
  active      boolean default true,
  sort        int default 0
);

create table templates (
  id              text primary key,   -- 'diwali-potluck'
  name            text not null,
  event_type      text not null check (event_type in ('potluck','party')),
  theme_id        text references themes,
  menu            jsonb default '[]', -- [{name:'Mains', slots:3}, …]
  default_time    time,
  description     text,
  regions         text[],             -- for regional suggestions later
  active          boolean default true,
  sort            int default 0
);

-- Events --------------------------------------------------------------
create type event_type   as enum ('potluck','party');
create type event_status as enum ('draft','published','cancelled');

create table events (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references profiles,
  type               event_type not null,
  status             event_status not null default 'draft',
  title              text not null,
  description        text,
  template_id        text references templates,
  theme_id           text references themes,
  starts_at          timestamptz not null,
  ends_at            timestamptz,
  timezone           text not null,          -- IANA
  location_name      text,                   -- shown to everyone ("Maple Ave area")
  address            text,                   -- hidden until RSVP Going (if enabled)
  lat double precision, lng double precision,
  city               text, country_code text, -- for vendors later
  address_visibility text not null default 'going' check (address_visibility in ('all','going')),
  capacity           int,                    -- null = no limit
  allow_guest_dishes boolean default true,
  party_options      jsonb default '{}',     -- dress code, +1s, show guest list
  diet_tags          text[] default '{}',    -- from old eventType
  cover_url          text,
  legacy_id          text unique,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);

create table event_hosts (                   -- co-hosts
  event_id uuid references events on delete cascade,
  user_id  uuid references profiles on delete cascade,
  primary key (event_id, user_id)
);

-- Invites & RSVPs -----------------------------------------------------
create table invites (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events on delete cascade,
  user_id     uuid references profiles,      -- null until the person has an account
  name        text,
  phone       text,                          -- E.164
  email       citext,
  token       text not null unique,          -- secret in the guest's link
  channel     text check (channel in ('link','sms','email','app','contacts','web','legacy')),
  invited_by  uuid references profiles,
  removed_at  timestamptz,
  legacy_id   text,                          -- old profileId or phone
  created_at  timestamptz default now(),
  unique (event_id, user_id)
);
create index on invites (event_id);
create index on invites (phone);
create index on invites (email);

create type rsvp_status as enum ('yes','maybe','no');
create table rsvps (
  invite_id     uuid primary key references invites on delete cascade,
  status        rsvp_status not null,
  adults        int not null default 1 check (adults between 0 and 50),
  kids          int not null default 0 check (kids between 0 and 50),
  plus_one_names text[] default '{}',
  dietary_note  text,
  message       text,                         -- e.g. reason for "no"
  via           text check (via in ('app','web','legacy')),
  updated_at    timestamptz default now()
);

-- Menu ----------------------------------------------------------------
create table menu_categories (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references events on delete cascade,
  name       text not null,                   -- 'Mains'
  slot_count int not null default 0,
  sort       int default 0
);

create type provider_type as enum ('guest','host','vendor');
create table menu_items (                     -- one row per slot or dish
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references events on delete cascade,
  category_id      uuid references menu_categories on delete set null,
  name             text,                       -- null = open slot
  description      text,
  quantity         numeric, unit text,         -- 2 'tray'
  serves           int check (serves between 1 and 500),
  diet_tags        text[] default '{}',
  allergens        text[] default '{}',
  kitchen_needs    text[] default '{}',        -- v1.1 (oven, fridge…)
  provider         provider_type default 'guest',
  claimed_by       uuid references invites on delete set null,
  assigned_by      uuid references profiles,   -- host assigned it
  assignment_state text check (assignment_state in ('pending','accepted','declined')),
  photos           text[] default '{}',
  created_by       uuid references profiles,
  legacy_id        text unique,
  created_at       timestamptz default now()
);
-- Atomic claim: UPDATE menu_items SET claimed_by=$1 WHERE id=$2 AND claimed_by IS NULL RETURNING *;

-- Updates & notifications ---------------------------------------------
create table event_posts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references events on delete cascade,
  author_id uuid references profiles,
  body text not null,
  created_at timestamptz default now()
);

create table notifications (                  -- the in-app list
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles on delete cascade,
  type       text not null,   -- rsvp_yes|rsvp_maybe|rsvp_no|dish_claimed|dish_assigned|invited|event_updated|event_cancelled|nudge|reminder|post
  event_id   uuid references events on delete cascade,
  actor_id   uuid references profiles,
  data       jsonb default '{}',
  read_at    timestamptz,
  created_at timestamptz default now()
);
create index on notifications (user_id, created_at desc);

-- Migrated now, features ship later (v1.1 / Later) ----------------------
create table groups        (id uuid primary key default gen_random_uuid(), owner_id uuid references profiles, name text, legacy_id text unique, created_at timestamptz);
create table group_members (id uuid primary key default gen_random_uuid(), group_id uuid references groups on delete cascade, user_id uuid references profiles, phone text, email citext, name text);
create table group_messages(id uuid primary key default gen_random_uuid(), group_id uuid references groups on delete cascade, sender_id uuid references profiles, body text, legacy_id text unique, created_at timestamptz);
create table event_photos  (id uuid primary key default gen_random_uuid(), event_id uuid references events on delete cascade, uploader_id uuid references profiles, storage_path text, created_at timestamptz default now());
```

### Access rules (row-level security), in plain terms
- **profiles:** you can read and edit your own. Other people see only the name and avatar of people who share an event with them.
- **events:** hosts and co-hosts have full access. Invited users (an `invites` row with their `user_id`) can read. The **`address` column is returned only** to hosts and guests whose RSVP is `yes` when `address_visibility = 'going'`. This is done through a view or database function, not by exposing the column.
- **invites / rsvps:** hosts can see all of them for their event. Guests can see their own, plus the guest list if the host allows it.
- **menu_items:** anyone who can see the event can read. Guests can claim open slots (atomically) and edit their own dishes. Hosts can edit everything.
- **Web guests (no account)** never query the database directly. The Next.js server checks the invite **token** and calls server-only functions that read or write only that one invite's data.

### Why this shape handles "every potluck menu is different"
Categories and slots are **rows**, so a Diwali potluck with 4 snack slots and a BBQ with 3 grill slots are just different rows. No schema change is ever needed. Extra per-event settings go in `jsonb` (`party_options`, `templates.menu`).

---

## 3. Migration mapping (old Firebase → new tables)

The migration runs as a **script that can be re-run safely**. It matches records by `legacy_id`, so running it twice changes nothing. It has a **dry-run mode** and writes a report of counts and every skipped or flagged record.

| Step | From | To | Rules |
|---|---|---|---|
| 1. Accounts | Auth export + `profile/*` with a `uid` | `auth.users` + `profiles` | Import **Google, Apple and phone** accounts only. **Email + password accounts are skipped** (decided 2026-12-16, very few); their events and RSVPs are still migrated, and the account links up if the person later signs in with a Google/Apple account using the same email, or with their phone. Google/Apple users are linked automatically on first sign-in with the same verified email. Don't import passwords. Ignore `deviceToken`, `newNotificationCount`, `appVersion`, and any `password` field. `legacy_id` = old profile ID. |
| 2. Placeholders | `profile/*` without a `uid` (phone- or email-keyed) | not users | They become invites with no account attached (step 4) and get linked when the person signs up. |
| 3. Events | `eventlookup/*` | `events` | `type`=potluck. `starts_at`/`ends_at` from the timestamps. `timezone` from the recovered offset (−4/−5 → `America/New_York`, +5.5 → `Asia/Kolkata`, and so on; quirk 1). `location_name`/`address` = `location`. `description` = `message`. `diet_tags` normalized from `eventType` (string or list). `status`=published. `cover_url` = `photoUrl` only if it's not the host's Google avatar. |
| 4. Invites | `invitees[]` ∪ `inviteesDetails` ∪ `response` keys ∪ `web/*` | `invites` | Normalize: valid E.164 phones; dashed IDs → email (prefer the `email` field, flag unclear cases). Drop `"undefined"`, `"+1"` and duplicates. Exclude the host. Fill in `name` from `inviteesDetails`. Link `user_id` when the email matches an account, or when the phone matches **exactly one** account (quirk 5). Generate a new `token` for each. `channel`=legacy. |
| 5. RSVPs | `response/{yes,maybe,no}/*` + `guest/*` + `web/*` | `rsvps` | `adults`/`kids` from `guest` (default 1/0 when missing). `message` from "no" replies. `via`=legacy, or web for `web/*`. |
| 6. Menu | `menulookup/{eid}/*` | `menu_categories` + `menu_items` | One category per event, named "Menu" (the old app had none), plus the old `foodType` → `diet_tags`. `quantity`=`howmany`, `unit`=`measure`, `serves`=`goodFor` (number from 1 to 500, otherwise empty). `claimed_by` = the assignee's invite (quirk 8). New IDs, with `legacy_id` keeping the old one (quirk 7). |
| 7. Images | `images[]`, event `photoUrl`, profile pictures | Supabase Storage | Copy files from both Firebase buckets. Rewrite URLs. Keep Google avatar URLs as they are. |
| 8. Groups | `grouplookup/{owner}/*`, `messagelookup/*` | `groups`, `group_members`, `group_messages` | Messages only have a `groupName`, so match them to the sender's or owner's group with that name. Flag any that can't be matched. |
| 9. Notifications | `notificationlookup` | **not migrated** | Old and noisy (271 in dev, mostly test spam). The new list starts empty. |
| 10. Lookups | `mobilelookup`, `countrylookup`, `version`, `appVersion`, `error` | **not migrated** | No longer needed. |

### Running it
1. **Rehearse on the dev export** (this file) → review the report together.
2. **Dry run on production data** → check the counts and flagged records.
3. **Cut-over:** freeze the old app (an in-app banner and read-only mode, or just a release date), take a final export, run the migration, release v1. Then email existing users, since the old app's push notifications no longer work.

---

## 4. Open questions
- [ ] **The auth export** (`firebase auth:export`) is needed for step 1, to import Google, Apple and phone accounts.
- [x] **Production size:** under 4k users. A single migration run and the storage copy are small at this size.
- [ ] **Old events that haven't ended yet** at cut-over: migrate them as live events (guests can keep RSVPing in v1), or treat everything as past? Recommendation: live.
