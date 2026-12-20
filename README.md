# dopotluck

Plan potlucks and parties: invite friends, collect RSVPs, sort out who brings what.
*Food · Friends · Fun*

| Folder | What it is |
|---|---|
| `apps/mobile` | iOS and Android app (Expo / React Native) |
| `apps/web` | RSVP website for guests without the app (Next.js) |
| `packages/shared` | Brand tokens, shared enums and Zod validation used by both apps |
| `supabase` | Database migrations, seed data, Edge Functions and database tests |
| `docs` | Roadmap, architecture, data model, old-app analysis, setup |

## Quick start

```sh
corepack enable || npm i -g pnpm   # pnpm 10 (pinned in package.json)
pnpm install
pnpm test        # shared + database tests (no Docker needed)
pnpm typecheck
pnpm lint
```

Running the apps against a local backend needs Docker: see [docs/SETUP.md](docs/SETUP.md).

## Docs

- [ROADMAP.md](docs/ROADMAP.md): v1, v1.1 and later scope, decisions log
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [ARCHITECTURE-C4.md](docs/ARCHITECTURE-C4.md)
- [DATA-MODEL.md](docs/DATA-MODEL.md): schema and migration plan
- [SETUP.md](docs/SETUP.md): local setup and the accounts and keys still needed
- [RELEASING.md](docs/RELEASING.md): the CI/CD pipeline, store releases and over-the-air updates
- [TESTING.md](docs/TESTING.md): what each test layer covers and how to run it
