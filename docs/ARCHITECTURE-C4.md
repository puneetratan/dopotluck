# dopotluck v1: C4 architecture model

The **C4 model** describes a system at increasing levels of zoom:

| Level | Diagram | Question it answers |
|---|---|---|
| **C1** | System Context | Who uses dopotluck, and which outside systems does it rely on? |
| **C2** | Containers | Which deployable parts make up dopotluck, and how do they talk? |
| **C3** | Components | What's inside each container? |

Overview diagrams and key flows are in [ARCHITECTURE.md](ARCHITECTURE.md). The schema is in [DATA-MODEL.md](DATA-MODEL.md).

> These use Mermaid's **C4 diagram** syntax. It renders on GitHub, and in VS Code with the "Markdown Preview Mermaid Support" extension (Mermaid 9.3 or newer).

---

## C1: System Context

```mermaid
C4Context
  title C1 · System Context · dopotluck v1

  Person(host, "Host", "Creates potlucks and parties · invites friends · manages the menu")
  Person(appGuest, "Guest with the app", "RSVPs · claims and brings dishes · gets reminders")
  Person_Ext(webGuest, "Guest without the app", "Opens an invite link from WhatsApp · SMS or email and RSVPs in the browser")

  System(dopotluck, "dopotluck", "Plan potlucks and parties · invites · RSVPs · potluck menu slots · notifications")

  System_Ext(identity, "Apple and Google sign-in", "Social login identity providers")
  System_Ext(push, "Expo Push · APNs · FCM", "Delivers push notifications to phones")
  System_Ext(email, "Email service", "Resend or Postmark · invites and updates for web-only guests")
  System_Ext(sms, "SMS provider", "Sends phone sign-in codes only")
  System_Ext(messaging, "WhatsApp · iMessage · phone SMS app", "Hosts share invite links from their own phone")
  System_Ext(legacy, "Old dopotluck (Firebase)", "Source of the one-time migration of users and events")

  Rel(host, dopotluck, "Creates events · invites · manages menu", "iOS / Android app")
  Rel(appGuest, dopotluck, "RSVPs · claims dishes", "iOS / Android app")
  Rel(webGuest, dopotluck, "Views invite · RSVPs", "Web browser")
  Rel(host, messaging, "Sends invite links")
  Rel(messaging, webGuest, "Delivers invite link")
  Rel(dopotluck, identity, "Verifies sign-in")
  Rel(dopotluck, push, "Sends notifications")
  Rel(dopotluck, email, "Sends emails")
  Rel(dopotluck, sms, "Sends sign-in codes")
  Rel(legacy, dopotluck, "Data migrated once")

  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

**Key points**
- **Three kinds of people.** Hosts and app guests use the mobile app. Web guests never install anything; they reach dopotluck only through an invite link.
- **dopotluck doesn't send invite texts itself.** Hosts send them from their own phone (WhatsApp, iMessage, SMS), which costs nothing. The SMS provider is only used for sign-in codes.
- **The old Firebase app** is a source for a one-time migration, not something v1 depends on.

---

## C2: Containers

```mermaid
C4Container
  title C2 · Containers · dopotluck v1

  Person(host, "Host / app guest", "Uses the mobile app")
  Person_Ext(webGuest, "Web guest", "No account · has an invite link")

  System_Boundary(dp, "dopotluck") {
    Container(mobile, "Mobile app", "Expo · React Native · TypeScript", "Create events · invite · RSVP · menu · notifications")
    Container(web, "RSVP website", "Next.js on Vercel", "dopotluck.com/e/token · themed invite page · link previews · RSVP form")
    Container(auth, "Auth", "Supabase Auth", "Apple · Google · phone OTP · issues JWTs")
    Container(api, "Data API", "Supabase PostgREST", "Auto-generated API · enforces row-level security")
    Container(realtime, "Realtime", "Supabase Realtime", "Pushes live menu and RSVP changes to the app")
    Container(functions, "Edge Functions", "Deno · TypeScript", "Web RSVP · notification fan-out · reminders · nudges · account deletion")
    ContainerDb(db, "Database", "Postgres 15", "Events · invites · RSVPs · menu · notifications · RLS policies · DB functions")
    ContainerDb(storage, "File storage", "Supabase Storage", "Dish photos · event covers · avatars")
    Container(cron, "Scheduler", "pg_cron", "Daily reminder and nudge jobs")
    Container(migrate, "Migration tool", "Node · TypeScript", "One-time import from old Firebase · dry run · report")
  }

  System_Ext(identity, "Apple and Google sign-in", "Identity providers")
  System_Ext(push, "Expo Push", "APNs · FCM")
  System_Ext(email, "Email service", "Resend or Postmark")
  System_Ext(sms, "SMS provider", "Sign-in codes")
  System_Ext(legacy, "Old Firebase", "Realtime DB · Auth · Storage exports")

  Rel(host, mobile, "Uses")
  Rel(webGuest, web, "Opens invite link", "HTTPS")
  Rel(mobile, auth, "Signs in", "HTTPS")
  Rel(mobile, api, "Reads and writes data", "HTTPS + JWT")
  Rel(mobile, realtime, "Subscribes to changes", "WebSocket")
  Rel(mobile, storage, "Uploads and loads photos", "HTTPS")
  Rel(mobile, functions, "Calls privileged actions", "HTTPS + JWT")
  Rel(web, functions, "Gets invite · submits RSVP", "HTTPS + invite token")
  Rel(auth, identity, "Verifies tokens")
  Rel(auth, sms, "Sends codes")
  Rel(api, db, "SQL")
  Rel(realtime, db, "Listens to changes")
  Rel(functions, db, "SQL · service role")
  Rel(cron, functions, "Triggers daily jobs")
  Rel(db, functions, "Database webhooks on new RSVPs · claims · invites")
  Rel(functions, push, "Sends pushes")
  Rel(functions, email, "Sends emails")
  Rel(migrate, legacy, "Reads exports")
  Rel(migrate, db, "Writes migrated data")
  Rel(migrate, storage, "Copies photos")

  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

| Container | Runs on | Talks to | Notes |
|---|---|---|---|
| Mobile app | Phones (built with EAS) | Auth, Data API, Realtime, Storage, Edge Functions | No secrets in the app. All access goes through the user's JWT and row-level security |
| RSVP website | Vercel | Edge Functions only | Server-rendered for WhatsApp/iMessage previews. Hosts the app-link files for `dopotluck.com` |
| Auth | Supabase | Apple, Google, SMS provider | Same email → identities linked automatically |
| Data API | Supabase | Database | Generated from the schema; security is enforced by row-level security |
| Realtime | Supabase | Database | Live menu claims and RSVP counts |
| Edge Functions | Supabase | Database, Expo Push, Email | The only place with elevated access |
| Database | Supabase Postgres | — | Single source of truth |
| File storage | Supabase | — | Per-user upload permissions |
| Scheduler | Inside Postgres | Edge Functions | Reminders (day before) and nudges (3 days before) |
| Migration tool | Developer machine, run once | Old exports, Database, Storage | Re-runnable, matched by `legacy_id` |

---

## C3: Components

### C3a: Mobile app

```mermaid
C4Component
  title C3a · Components · Mobile app

  Container_Boundary(mobile, "Mobile app · Expo / React Native") {
    Component(router, "Screens and navigation", "Expo Router", "Sign in · Home · Templates · Create · Preview · Event · Invite · Contacts · Notifications · Profile")
    Component(authMod, "Auth module", "Supabase Auth client", "Apple · Google · phone OTP · session storage · welcome-back for migrated users")
    Component(events, "Events feature", "React + TanStack Query", "Create · edit · cancel · host again · preview")
    Component(templates, "Templates and themes", "React", "Loads templates and themes from the DB · applies theme tokens")
    Component(menu, "Menu feature", "React + Realtime", "Slots · claim · add dish · dietary tags · host assigns dishes · still needed")
    Component(invites, "Invites feature", "expo-contacts · expo-sms · Share", "Share link · past guests · contact picker · opens the phone's SMS app")
    Component(rsvp, "RSVP feature", "React", "Going · maybe · can't · headcount · +1 names · dietary note")
    Component(notif, "Notifications module", "expo-notifications", "Registers push token · handles taps · bell list · per-type settings")
    Component(data, "Data layer", "supabase-js · TanStack Query", "Typed queries and mutations · cache · retries · realtime subscriptions")
    Component(shared, "Shared package", "packages/shared", "DB types · Zod validation · translations · theme tokens")
    Component(obs, "Observability", "Sentry · analytics SDK", "Crash reports · funnel events")
  }

  Container(api, "Data API", "PostgREST", "Row-level security enforced")
  Container(realtime, "Realtime", "Supabase", "Live changes")
  Container(auth, "Auth", "Supabase Auth", "Sessions")
  Container(functions, "Edge Functions", "Deno", "Privileged actions")
  ContainerDb(storage, "File storage", "Supabase Storage", "Photos")

  Rel(router, events, "Uses")
  Rel(router, menu, "Uses")
  Rel(router, invites, "Uses")
  Rel(router, rsvp, "Uses")
  Rel(router, notif, "Uses")
  Rel(events, templates, "Uses")
  Rel(events, data, "Uses")
  Rel(menu, data, "Uses")
  Rel(invites, data, "Uses")
  Rel(rsvp, data, "Uses")
  Rel(notif, data, "Uses")
  Rel(data, shared, "Types and validation")
  Rel(authMod, auth, "Signs in", "HTTPS")
  Rel(data, api, "Queries", "HTTPS + JWT")
  Rel(data, realtime, "Subscribes", "WebSocket")
  Rel(data, functions, "Invokes", "HTTPS + JWT")
  Rel(data, storage, "Uploads", "HTTPS")

  UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")
```

### C3b: RSVP website

```mermaid
C4Component
  title C3b · Components · RSVP website

  Person_Ext(webGuest, "Web guest", "Has an invite link")

  Container_Boundary(web, "RSVP website · Next.js") {
    Component(page, "Invite page", "Route /e/[token] · server-rendered", "Themed invite · menu preview · address hidden until RSVP Going")
    Component(og, "Link preview image", "Route /e/[token]/og · generated image", "Themed card shown in WhatsApp and iMessage")
    Component(form, "RSVP form", "Server action", "Going · maybe · can't · headcount · dietary note · validated with Zod")
    Component(ics, "Add to calendar", "Route /e/[token]/ics", "Calendar file with the event time zone")
    Component(links, "App-link files", "Static files", "Open the app if installed · otherwise show the web page")
    Component(cta, "Get the app prompt", "React", "App Store / Google Play · deep link back to the event")
    Component(client, "Server client", "supabase-js · server only", "Calls Edge Functions with the invite token · rate-limited")
  }

  Container(functions, "Edge Functions", "Deno", "guest-invite · guest-rsvp")

  Rel(webGuest, page, "Opens link", "HTTPS")
  Rel(page, client, "Loads invite")
  Rel(og, client, "Loads event title and theme")
  Rel(form, client, "Submits RSVP")
  Rel(ics, client, "Loads event time")
  Rel(client, functions, "Calls", "HTTPS + invite token")

  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

### C3c: Backend (Edge Functions and database)

```mermaid
C4Component
  title C3c · Components · Backend · Edge Functions and database

  Container(mobile, "Mobile app", "Expo", "Signed-in users")
  Container(web, "RSVP website", "Next.js", "Web guests via token")
  Container(cron, "Scheduler", "pg_cron", "Daily")

  Container_Boundary(fn, "Edge Functions · Deno") {
    Component(guestInvite, "guest-invite", "Function", "Checks the token · returns the event and this invite only · masks the address")
    Component(guestRsvp, "guest-rsvp", "Function", "Checks the token · saves the RSVP · notifies the host")
    Component(notify, "notify", "Function", "Fans out one event to the in-app list · push · email · respects user settings")
    Component(jobs, "reminders and nudges", "Function", "Day-before reminders · 3-day open-slot nudges")
    Component(linkReset, "reset-invite-link", "Function", "Host regenerates tokens if a link leaks")
    Component(accountDelete, "delete-account", "Function", "Removes the profile and hosted events · anonymizes RSVPs at other events")
  }

  Container_Boundary(pg, "Database · Postgres") {
    ComponentDb(tables, "Tables", "SQL", "profiles · events · invites · rsvps · menu_categories · menu_items · notifications · themes · templates · push_tokens")
    Component(rls, "Row-level security policies", "SQL", "Host vs invited vs Going access rules")
    Component(dbfn, "Database functions", "PL/pgSQL", "claim_slot (atomic) · event_for_guest (address masking) · host_again")
    Component(hooks, "Triggers and webhooks", "SQL · pg_net", "On new RSVP · claim · invite · event change → call notify")
  }

  System_Ext(push, "Expo Push", "APNs · FCM")
  System_Ext(email, "Email service", "Resend or Postmark")

  Rel(web, guestInvite, "Gets invite", "HTTPS + token")
  Rel(web, guestRsvp, "Submits RSVP", "HTTPS + token")
  Rel(mobile, linkReset, "Invokes", "JWT")
  Rel(mobile, accountDelete, "Invokes", "JWT")
  Rel(mobile, dbfn, "Calls claim_slot", "JWT · RLS")
  Rel(cron, jobs, "Triggers")
  Rel(guestInvite, dbfn, "event_for_guest")
  Rel(guestRsvp, tables, "Upserts RSVP")
  Rel(hooks, notify, "Calls")
  Rel(jobs, notify, "Calls")
  Rel(notify, tables, "Writes notifications")
  Rel(notify, push, "Sends")
  Rel(notify, email, "Sends")
  Rel(rls, tables, "Guards")
  Rel(dbfn, tables, "Reads and writes")

  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

---

## How the levels connect

| C1 element | C2 containers | C3 components |
|---|---|---|
| dopotluck system | Mobile app | Screens, Auth module, Events, Templates and themes, Menu, Invites, RSVP, Notifications, Data layer, Shared package, Observability |
| | RSVP website | Invite page, Link preview image, RSVP form, Add to calendar, App-link files, Get the app prompt, Server client |
| | Edge Functions + Database | guest-invite, guest-rsvp, notify, reminders and nudges, reset-invite-link, delete-account · tables, row-level security, database functions, triggers |
| | Auth · Data API · Realtime · Storage · Scheduler | Provided by Supabase (configured, not custom code) |
| | Migration tool | One-time script (see DATA-MODEL.md) |
