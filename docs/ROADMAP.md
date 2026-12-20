# dopotluck — Roadmap

React Native rewrite of dopotluck (the Ionic + Firebase app with about 4k users worldwide).
An app for hosting **potlucks** (guests bring dishes) and **parties** (host provides, guests RSVP).

- Clickable mockup: https://claude.ai/artifact/SFHNDD8ufP4StuBkgUoPHg
- Status (2026-12-16): **v1 screens built** on branch `feature/v1-complete`; see *v1 build status* below for what is done and what is left.

---

## v1 build status (2026-12-16)

**Built and tested** (database tests run every security rule; screens checked on the iOS simulator):
- Sign in with phone (code), Apple and Google (Apple and Google need the provider keys, see SETUP.md). First-run name step.
- Home: Hosting / Invited with status lines, past events with Host again, notification bell, profile.
- Templates, create, preview (invite page and chat link), publish, edit, cancel with message, delete.
- Menu: slots, "I'll bring", dish details (servings, diet tags, allergens), similar-dish warning, give a dish up,
  host adds/removes slots and categories, **host assigns a dish to a guest** (accept / can't), live updates.
- Inviting: share link (copy, WhatsApp, Messages, Email, share sheet), reset link, friends from past events,
  phone contacts (texts and emails go from the host's phone), re-invite after Host again.
- Guests in the app: invite links open the app (also after sign-in), RSVP with headcount, updates from the host.
- Guests on the web: themed invite page, RSVP (name, headcount, dietary needs), address after Going,
  add to calendar, Open in Maps, menu with "get the app", link preview image.
- Notifications: in-app list with filters and mark-all-read, live unread badge, push (Expo) with per-type switches,
  day-before reminders, nudges (manual, and automatic 3 days before while slots are open; hosts can turn it off).
- +1 names on RSVPs (app and web).
- Profile: name, dietary needs, push switches, report a problem, sign out, delete account.
- Address suggestions (Google Places, needs a key).
- **Cover photo:** the host picks a photo from their phone (resized to 1600 px, JPEG) as the invite cover, on the
  event screen, the RSVP website and the link preview. Theme colours stay. Kept by Host again.
- **Group chat per event:** host and guests who said Going or Maybe; live; mute per event; one grouped
  notification per chat until it's read; long-press to delete your own message (hosts can remove any), report
  (kept for review with a copy of the text) or block. Profile → Blocked people to unblock. Read-only once
  the event is cancelled.
- **Block people** (from the chat): their messages disappear and no notifications of any kind come from them.
- **Website pages:** Privacy policy (`/privacy`), Terms and conditions (`/terms`) and Contact us (`/contact`),
  linked in a footer on every page. Contact messages are saved in `contact_messages` (5 an hour per sender,
  deleted after 2 years) and emailed to the team through Resend once its key is set (see apps/web/.env.example).
  The legal text is a plain-English draft: have it reviewed before the store release.

**Not built yet (still v1):**
- **Migration from the old app** (`tools/migrate`) and the "welcome back" message: needs the Firebase Auth export.
- Email sent **from dopotluck** (web guests' updates and reminders; email invites from the server): needs an email service.
  Update the privacy policy when it's added (it says today that invites go from the host's own apps).
- A Resend account with dopotluck.com verified, so Contact us messages are emailed (they're saved until then).
- Links to the privacy policy and terms inside the app (sign-in screen and Profile); App Store and Play need the URLs.
- Guest limit with waitlist, "repeat monthly" in Host again.
- Language and time zone settings; translations (i18n).
- A way for the team to see new chat **reports** quickly (an email or Slack alert; App Store reviewers expect
  reports to be acted on within 24 hours). Reports are in the `reports` table for now.
- Crash reporting (Sentry), product analytics, rate limiting on the RSVP website.

---

## v1: launch

### Accounts
- Sign in with **Apple**, **Google** or a **6-digit code by email**. No passwords, and no phone codes (no SMS service; decided 2026-12-17).
  - Migrated email + password users get in when their email matches their Google/Apple account, or through their phone number. **Decided 2026-12-16: no fallback.** Very few users signed up with email + password, so the rest are accepted as lost.
- **Migration:** existing dopotluck users and their data move to the new app. Old events become *past events*.
- **Welcome back:** on first sign-in after migration, show "We brought over your N past events and N friends".
- **Profile:** name, dietary needs (shared with hosts when RSVPing), language and time zone, notification settings.
- **Delete account** (required by the App Store), **block** and **report a problem**.

### Creating events
- Start from a **template** (Holiday Potluck, Diwali Potluck, Friendsgiving, Eid Gathering, Sunday Brunch, Summer BBQ, Birthday, New Year's Eve, Game Night) or a blank event.
  - A template sets the type, menu categories and slots, suggested time, description and default theme.
- **Type:** Potluck or Party.
- Details: name, date, time (stored with the event's time zone), location.
- **Theme:** about 9 built-in themes (colors and motif) used on the event page, the guest web page and the link preview.
- **Potluck menu:** categories with a number of slots, plus an option to let guests add their own dishes.
- **Party options:** dress code or theme, allow +1s, show the guest list.
- **Privacy:** show the exact address only to guests who RSVP Going. Optional guest limit with a waitlist.
- **Preview before publishing:** the guest's invite page and the link as it appears in a chat. Edit, then publish.
- **Templates and themes are stored as data**, so new seasonal ones ship without an app release.

### Inviting
- **Share link** (copy, WhatsApp, Messages, Email, system share sheet).
- **Friends from past events:** pick from a list.
- **Phone contacts:** pick contacts, then the phone's own SMS app opens with the invite filled in. Email-only contacts get an email from the server. No contact data is uploaded.
- **Reset invite link** if it has been forwarded too widely.

### Guests on the web (no app install)
- Themed invite page reached from the link, with a preview image in WhatsApp and iMessage.
- RSVP: Going, Maybe or Can't; name; dietary needs; headcount with **+1 names and number of kids**.
- See the menu and which slots are open. **Claiming a dish requires the app** (decided). Web dish claiming was mocked as an option and can be revisited.
- Add to calendar and open in Maps (the full address appears after RSVPing Going).
- Links open the app if it's installed, otherwise the web page.

### Event page (host and guests)
- RSVP counts and the guest list with each person's status.
- **Menu:** claim a slot ("I'll bring"), then add the dish name, servings, dietary tags and allergens.
  - Warning when someone is already bringing a similar dish.
  - Claims are **atomic** (two people can't take the same slot) and the menu **updates live**.
  - **Host can assign a slot to a specific guest** ("Ravi: samosas"). The guest is notified and can accept or swap. *(Old app had this.)*
- **Still needed:** open slots, planned servings compared with the headcount, and nudges to guests (manual or automatic 3 days before).
- **Updates:** posts from the host to all guests.
- **Group chat** for the host and guests who are coming, with report, block and mute.
- **Cover photo** from the host's phone on the invite.
- **Edit event:** guests are notified of changes. **Cancel event** with an optional message.
- **Host again:** copy a past event (guests, menu, location, previous dishes) with a new date. Option to repeat monthly.

### Notifications
- In-app **notifications list** (bell icon with unread badge on Home), filterable by RSVPs, Dishes and Updates.
- **Push** for app users and **email** for web-only guests:
  - RSVPs (going, maybe, can't come)
  - dish claims and changes
  - host updates and new invites
  - day-before reminder
  - still-needed nudges
- Each type can be turned on or off in the Profile.

### Behind the scenes
- Crash reporting (Sentry) and **product analytics** from day one. Key numbers to track: invite → RSVP, RSVP → dish claim, guest → host.
- Rate limiting on the public RSVP page.
- Multiple languages and time zones supported from the start.
- Over-the-air updates (Expo EAS).

---

## v1.1: about 1–2 months after launch

- **Day-of mode:** on the event day, the event page becomes a checklist (arrivals, dishes, directions). Guests get "On my way" and "Running late" buttons.
- **After the event:** automatic thank-you from the host, a recap ("14 came, 11 dishes"), **ask for the recipe** on any dish, and a Host again prompt.
- **Guest → host conversion:** a "Host your own potluck, it's free" prompt on the web page and in the post-event email.
- **Kitchen needs per dish:** needs oven reheat, needs fridge space, bring a serving spoon.
- **Food labels:** printable or on-screen cards with dish name, who made it and allergens, generated from the dish tags.
- **Questions for the host:** guests ask, the host answers, and answers appear as an event FAQ.
- **Photo gallery:** guests upload party photos. Web guests can view; uploading requires the app. *(Old app had this, so migrated galleries are kept and shown once this ships.)*
- **Saved friend groups:** create named groups and invite a whole group at once. *(Old app had this, so migrated groups are kept.)*

---

## Later

- **AI theme customization (Pro, paid):** the host describes a vibe and gets generated themes, cover art and invite wording. The AI stays within design-system limits (colors are checked for readability). In-app purchases through RevenueCat. Hidden in v1, with no teaser.
- **Pro tier**, which may also include extra themes, removing dopotluck branding and vendor discounts.
- **Restaurants as vendors:** vendors can fill menu slots for parties and potlucks, with discounts.
  - v1 already prepares for this: each menu item has a *provider type* (guest / host / vendor) and each event stores a *city*.
- **"Already on dopotluck" contact matching** (uploads hashed phone numbers, so it needs privacy work).
- **Date poll** before creating an event.
- **Cost splitting.**
- **Group chat for saved groups** (the event chat is in v1). *(Old app had group messages; migrated messages are kept in the database.)*
- **Menu suggestions** ("18 guests, you're short on mains"), possibly using AI.
- **Secret Santa / gift exchange.**
- **Regional template suggestions.**

---

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-15 | Rewrite as React Native (Expo). Mockup first, then build. |
| 2026-12-15 | Migrate existing users and data from the old Firebase app. |
| 2026-12-15 | Guests RSVP on the web without installing. Claiming a dish requires the app. |
| 2026-12-15 | Sign-in: Apple, Google, phone OTP. |
| 2026-12-16 | Contact invites go through the phone's own SMS app. No server SMS, no contact matching in v1. |
| 2026-12-17 | v1 sign-in: Apple, Google and an email code. Phone codes dropped (Supabase needs a paid SMS service such as Twilio). The email code lets old-app email + password users on non-Gmail addresses get back into their accounts. Email codes need Resend (custom SMTP) before they work on staging or production. |
| 2026-12-16 | Templates and themes are in v1, stored as data. |
| 2026-12-16 | Preview step before publishing an event. |
| 2026-12-16 | AI theme customization is a later paid feature, hidden in v1. |
| 2026-12-16 | v1 / v1.1 / Later scope as in this document. |
| 2026-12-16 | Backend: **Supabase**, starting on the free tier. |
| 2026-12-16 | Email + password accounts are not migrated (very few). Production is under 4k users. |
| 2026-12-16 | Old app reviewed (see OLD-APP-ANALYSIS.md). v1 sign-in is social + phone only. Host assigns dishes: v1. Photo gallery and saved groups: v1.1. Group chat: Later. All old data (galleries, groups, messages) is migrated even where the feature ships later. |
| 2026-12-16 | Moved into v1: **host's own cover photo** and **group chat per event** (Going/Maybe guests and hosts, with report, block and mute). Chat for saved groups stays Later. |

## Open items

- [x] **Backend:** Supabase (decided 2026-12-16).
- [x] **Old app code reviewed:** see `docs/OLD-APP-ANALYSIS.md`.
- [x] **Dev database export reviewed:** data model and migration plan are in `docs/DATA-MODEL.md`.
- [x] **Auth approach:** most users signed up with social login, so email + password accounts are skipped (2026-12-16).
- [x] **Production size:** under 4k users. Fits Supabase's free tier during development; plan on Pro at launch for backups and always-on.
- [ ] **Auth export:** still needed at migration time to import Google, Apple and phone accounts.
- [ ] **Old Cloud Functions source:** if available.
- [ ] **Rotate old-app secrets:** the AWS key, the Firebase service-account keys, the Twilio auth token and the Office 365 SMTP password (see OLD-APP-ANALYSIS.md).
- [x] **Old Cloud Functions reviewed.**
- [x] **Branding (2026-12-16):** keep the ant mascot and refresh it: a simplified head-and-cloche icon for small sizes, and a cleaner splash with no sun rays. Colors: purple `#5A3E9A` (primary), magenta `#BE2566` (accent), ant orange `#E8894A` (decorative only, not for text), light lavender background `#F8F5FB`. Tagline: "Food · Friends · Fun". One name everywhere: **dopotluck**. Source assets are in the old repo at `resources/` and `src/assets/img/`.
- [ ] **Icon redraw:** needs original vector art (AI, SVG or PSD) if available, or a designer working from the 1024 px PNG.
- [ ] **Domain** for invite links. The old app already uses **`dopotluck.com`** (and `support@dopotluck.com`), so reuse it. The mockup's `dopotluck.app` was a placeholder.
