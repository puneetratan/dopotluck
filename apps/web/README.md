# dopotluck RSVP website

Next.js 16 (App Router, Cache Components) for guests who open an invite link without the app.
Invite pages live at `/e/[token]`. Guests never touch the database directly; the server calls
the `guest-invite` and `guest-rsvp` Edge Functions.

```sh
cp .env.example .env.local
pnpm dev
```
