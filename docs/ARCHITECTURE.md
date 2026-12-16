# dopotluck v1: architecture

How the parts of dopotluck v1 fit together. For the formal C4 diagrams (context, containers, components), see [ARCHITECTURE-C4.md](ARCHITECTURE-C4.md). Related docs: [ROADMAP.md](ROADMAP.md) (scope), [DATA-MODEL.md](DATA-MODEL.md) (database and migration), [OLD-APP-ANALYSIS.md](OLD-APP-ANALYSIS.md) (the old app).

> The diagrams use **Mermaid**. They render on GitHub, and in VS Code with the "Markdown Preview Mermaid Support" extension.

---

## 1. System overview

```mermaid
flowchart LR
    subgraph Users
        Host["Host / guest<br/>(app user)"]
        WebGuest["Guest without the app<br/>(link from WhatsApp, SMS, email)"]
    end

    subgraph Clients
        App["Mobile app<br/>Expo · React Native · TypeScript<br/>iOS + Android"]
        Web["RSVP website<br/>Next.js on Vercel<br/>dopotluck.com"]
    end

    subgraph Supabase
        Auth["Auth<br/>Apple · Google · Phone OTP"]
        DB[("Postgres<br/>+ row-level security")]
        RT["Realtime<br/>(live menu & RSVPs)"]
        Fn["Edge Functions<br/>(server-side logic)"]
        Store[("Storage<br/>photos & covers")]
        Cron["Scheduled jobs<br/>pg_cron"]
    end

    subgraph Services["External services"]
        Push["Expo Push<br/>→ APNs / FCM"]
        Mail["Email<br/>Resend or Postmark"]
        SMS["SMS provider<br/>(phone sign-in codes only)"]
        Sentry["Sentry<br/>crash reports"]
        Analytics["Product analytics"]
    end

    Host --> App
    WebGuest --> Web
    App -- "sign in" --> Auth
    App -- "read/write (RLS)" --> DB
    App -- "subscribe" --> RT
    App -- "upload" --> Store
    Web -- "server-side, token checked" --> Fn
    Fn --> DB
    Cron --> Fn
    Fn --> Push
    Fn --> Mail
    Auth --> SMS
    Push --> App
    App --> Sentry
    App --> Analytics
    Web --> Analytics
```

**In words**
- **App users** talk to Supabase directly. Row-level security in Postgres decides what each person can read and write.
- **Web guests have no account.** The website's server checks the secret token in their invite link, then calls server-only functions that touch only that one invite. The browser never talks to the database.
- **Edge Functions** handle anything that needs elevated access or sends messages: fanning out notifications, emails, reminders and nudges, and web RSVPs.
- The **SMS provider is used only for phone sign-in codes.** Invites by text go through the host's own phone (see flow 3).

---

## 2. Code layout (one repository)

```mermaid
flowchart TB
    subgraph Repo["dopotluck repo (pnpm + Turborepo)"]
        Mobile["apps/mobile<br/>Expo app"]
        WebApp["apps/web<br/>Next.js RSVP site"]
        Shared["packages/shared<br/>types · Zod validation · API client · translations · theme tokens"]
        Supa["supabase/<br/>migrations · Edge Functions · seed (templates & themes)"]
        Migr["tools/migrate<br/>old Firebase → Supabase script"]
        Docs["docs/"]
    end
    Mobile --> Shared
    WebApp --> Shared
    Supa -. "generates DB types" .-> Shared
    Migr --> Supa
```

| Part | Main libraries |
|---|---|
| `apps/mobile` | Expo SDK, Expo Router, TanStack Query, Zustand (drafts that span screens), Zod validation from `packages/shared`, react-native-svg, community date picker, expo-notifications, expo-contacts, expo-sms, expo-image, expo-calendar, i18next, Sentry. Builds and over-the-air updates with EAS |
| `apps/web` | Next.js (server-rendered for link previews), Supabase server client, generated Open Graph preview images |
| `supabase/` | SQL migrations, row-level security policies, Edge Functions (Deno/TypeScript), seed data for templates and themes |
| `tools/migrate` | Node/TypeScript script. Can be re-run safely, has a dry-run mode, and writes a report |

---

## 3. Key flows

### Flow 1: host creates an event and invites people

```mermaid
sequenceDiagram
    actor H as Host
    participant A as Mobile app
    participant DB as Supabase DB
    participant F as Edge Function
    participant P as Push / Email

    H->>A: Pick template → edit details → Preview
    A->>DB: insert event (draft) + menu categories/slots
    H->>A: "Looks good · Invite friends"
    A->>DB: update event status = published
    H->>A: Select past guests / phone contacts
    A->>DB: insert invites (each gets a secret token)
    DB-->>F: database webhook (new invites)
    F->>P: push to app users · email to email-only contacts
    A->>A: Open phone's SMS app with link prefilled (contacts with a phone)
    H->>A: Taps Send in their own SMS app
```

### Flow 2: guest RSVPs on the web (no app)

```mermaid
sequenceDiagram
    actor G as Guest
    participant W as RSVP site (Next.js)
    participant F as Edge Function
    participant DB as Supabase DB
    participant P as Push

    G->>W: Opens dopotluck.com/e/{token}
    Note over W: The page is rendered on the server<br/>(WhatsApp shows a themed link preview)
    W->>F: get invite by token
    F->>DB: read event + this invite only
    F-->>W: event details (address hidden until RSVP Going)
    G->>W: Going · 2 adults, 1 kid · "vegetarian"
    W->>F: submit RSVP (token)
    F->>DB: upsert rsvp
    F->>DB: insert notification for the host
    F->>P: push to the host ("Jess is going · party of 3")
    F-->>W: OK + full address + "Add to calendar"
```

### Flow 3: why invites by text don't cost anything
```mermaid
flowchart LR
    C["Host picks contacts"] --> Q{"Contact has…"}
    Q -- "phone" --> S["Phone's own SMS app opens<br/>(expo-sms) · host taps Send<br/>💲 free"]
    Q -- "email only" --> E["Server sends an email<br/>💲 very cheap"]
    Q -- "already a dopotluck user" --> N["Push notification<br/>💲 free"]
```

### Flow 4: claiming a dish (atomic and live)

```mermaid
sequenceDiagram
    actor G1 as Guest A
    actor G2 as Guest B
    participant DB as Supabase DB
    participant RT as Realtime

    par at the same moment
        G1->>DB: claim slot X (only if unclaimed)
        G2->>DB: claim slot X (only if unclaimed)
    end
    DB-->>G1: ✅ claimed
    DB-->>G2: ❌ already taken → pick another
    DB-->>RT: menu_items changed
    RT-->>G1: live update
    RT-->>G2: live update (slot X shows "Guest A")
```

The claim is a single conditional update (`… WHERE claimed_by IS NULL`), so two people can never end up with the same slot.

### Flow 5: notifications and reminders

```mermaid
flowchart LR
    subgraph Triggers
        T1["RSVP saved"]
        T2["Dish claimed / assigned"]
        T3["Event edited / cancelled"]
        T4["Host posts an update"]
        T5["pg_cron: daily"]
    end
    T1 & T2 & T3 & T4 --> W["Database webhook"]
    T5 --> R["Reminder job<br/>(day before) · Nudge job<br/>(3 days before, open slots)"]
    W --> F["notify Edge Function"]
    R --> F
    F --> I[("notifications table<br/>= in-app bell list")]
    F --> X{"Recipient has the app<br/>and this type turned on?"}
    X -- yes --> P["Expo Push"]
    X -- "no (web-only guest)" --> M["Email"]
```

---

> **As built (2026-12-16):** web guests go through two database functions, `guest_event` and
> `guest_rsvp`, that only the website's server can call (with the secret key). They do the job the
> `guest-invite` / `guest-rsvp` Edge Functions were planned for, and are covered by the database tests.
> Notifications are written by database triggers; the `push` Edge Function sends them.

## 4. Security at a glance

```mermaid
flowchart TB
    U["App user (signed in)"] -->|"JWT"| RLS{"Row-level security"}
    RLS -->|"host / co-host"| Full["Full access to own events"]
    RLS -->|"invited user"| Read["Read event · own RSVP · claim slots"]
    RLS -->|"Going RSVP"| Addr["Exact address revealed"]
    WG["Web guest (no account)"] -->|"invite token"| SF["Server-only function"]
    SF -->|"service role, limited to that invite"| One["This invite's data only"]
```

- **No cloud keys in the app.** Uploads go through Supabase Storage with per-user permissions. This fixes the old app's committed AWS key.
- **Invite links can be reset.** The host can regenerate tokens if a link is forwarded too widely. The RSVP endpoint is rate-limited.
- **Secrets** live in EAS, Vercel and Supabase environment settings, never in git.
- **Account deletion** removes the profile and the events the user hosted. Their RSVPs and dishes at other people's events stay, anonymized as "Former guest".

---

## 5. Migration from the old app

```mermaid
flowchart LR
    subgraph Old["Old app (Firebase)"]
        RTDB[("Realtime Database export")]
        FAuth[("Auth export")]
        FStore[("Storage buckets<br/>potluck-mobile-app · dopotluckapp")]
    end
    subgraph Tool["tools/migrate"]
        N["Normalize & clean<br/>(phones, dashed emails, junk keys,<br/>time zones from offsets)"]
        Map["Map to new tables<br/>(legacy_id on every row)"]
        Rep["Report<br/>counts · skipped · flagged"]
    end
    subgraph New["Supabase"]
        NAuth["auth.users<br/>(Google · Apple · phone)"]
        NDB[("Postgres")]
        NStore[("Storage")]
    end
    RTDB --> N
    FAuth --> N
    N --> Map
    Map --> NAuth
    Map --> NDB
    FStore -->|"copy files"| NStore
    Map --> Rep
```

Steps: **rehearse on the dev export → dry run on production data → freeze the old app → final export and migration → release v1 → email existing users.** Details are in [DATA-MODEL.md](DATA-MODEL.md#3-migration-mapping-old-firebase--new-tables).

---

## 6. Environments

| | Development | Production |
|---|---|---|
| Supabase | Free-tier project (`dopotluck-dev`) | Pro project (`dopotluck-prod`): backups, never paused |
| Website | Vercel preview deployments | `dopotluck.com` |
| Mobile | Expo Go / development builds | EAS builds → App Store & Google Play (same listings as the old app, as an update) |
| Push / Email | Sandbox | Live |
