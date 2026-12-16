# dopotluck mobile app

Expo SDK 58, Expo Router, TanStack Query, Supabase. See the root README and docs/SETUP.md.

```sh
cp .env.example .env.local   # fill in the local Supabase anon key
pnpm start                   # then press i (iOS simulator) or a (Android)
```

Routes live in `src/app/`. Non-route code goes in `src/lib`, `src/providers` and `src/ui`.
Add native libraries with `npx expo install <package>`, never `pnpm add`, so versions match the SDK.
