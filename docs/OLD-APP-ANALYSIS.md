# Old dopotluck app: what it does and how its data is stored

Source: `~/workspace/potluck` (Ionic 6 + Angular 14 + Capacitor 5, app version 2.0.8, last commit June 2024).
Read-only review, done 2026-12-16. No secrets are copied into this document.

## Stack
- **Database:** Firebase **Realtime Database** (not Firestore). Firebase project: `potluck-mobile-app`.
- **Server logic:** Firebase Cloud Functions, called from the app. Their source is **not in this repo**.
- **Files:** Firebase Storage for dish photos (`menupictures/{menuId}/…`) and **AWS S3** for other images and logs.
- **Push:** FCM. **Sign-in:** email + password, Google, Apple, and phone OTP through custom functions (`registerAndSendOTP`, `sendOTP`, `verifyOTP`).

## Data layout (Realtime Database paths)

| Path | What it holds |
|---|---|
| `profile/{profileId}` | User: `displayName`, `email`, `uid`, `photoUrl`, `mobileNo`, `countrycode`, `platform`, `deviceToken`, `appVersion`, `lastActiveTime`, `theme`, plus nested `event/{eid}` (eid, eventCreatedDate, eventEndDate), `group/…`, `messages/…`, `notifications/…` |
| `profile/{mobileNo}` | **Placeholder profile** for someone invited by phone who hasn't signed up. Merged into the real profile on sign-up. |
| `mobilelookup/{mobileNo}` | `{ email, profileId }`: maps phone numbers to users. |
| `eventlookup/{eid}` | Event: `name`, `createdBy`, `displayName`, `profileId`, `uid`, `createdDate`, `startDate`/`endDate`, `startTime`/`endTime`, `startTimeStamp`/`endTimeStamp`, `location`, `geolocation {lat,lng}`, `eventType` (veg / non-veg / vegan), `invitees` (list of emails/phones), `inviteesDetails`, `photoUrl`, `message`, `accepted`, `response`, `gId` (group), `userImages`, `sharedImages`, and `guest/{profileId}` (RSVP details) |
| `menulookup/{eid}/{mid}` | Dish: `dishName`, `foodType`, `howmany`, `measure`, `goodFor`, `description`, `images`, `photoUrl`, `createdBy`, `displayName`, `uid`, `createdDate`, `assignToMe` / `assignToOthers` / `assignTo` (host can assign a dish to a guest) |
| `gallerylookup/{eid}/{profileId}` | List of photos each person added to an event's gallery |
| `grouplookup/{dashedEmail}/{gid}` | Saved friend groups: `name`, `createdBy`, `createdDate`, `members` |
| `messagelookup/{mid}` | Group messages: `message`, `sender`, `senderName`, `photoUrl`, `groupName`, `createdDate` |
| `countrylookup` | Country list with phone codes and number lengths |
| `error` | Client error logs |

**Key IDs**
- `profileId` = the user's **email with `.` replaced by `-`**, or their phone number for placeholder profiles.
- Events, dishes, groups and messages use Firebase push keys.
- Dates are stored both as strings and as millisecond timestamps, with **no time zone**.

## Features the old app had (compared with the v1 plan)

| Old feature | In the v1 plan? | Note |
|---|---|---|
| Events, invitees, RSVP, menu/dishes | Yes | v1 adds slots, templates, themes |
| **Email + password sign-in** (with forgot password) | **No, needs adding** | Existing users signed up this way |
| Google, Apple, phone OTP | Yes | |
| Past events | Yes | |
| Notifications list | Yes | |
| **Groups** (saved friend lists to invite at once) | Partly ("friends from past events") | Consider adding saved groups |
| **Group messages** (chat) | No (Later) | Existing users used this |
| **Event photo gallery** | No (Later) | Existing users used this |
| Host assigns a dish to a guest | **No** | Consider adding |
| Dish photos, quantity + unit, "good for N" | Servings yes, photos no | |
| Event diet type (veg / non-veg / vegan) | As dish tags | Could also be an event-level filter |
| Tutorial / how-to, support, terms | Not mocked | Standard screens |
| Theme setting in profile | Replaced by event themes | |
| Contacts access | Yes | |

## What this means for migration
1. **Every path maps cleanly to tables:** profiles → `profiles`, eventlookup → `events` + `invites` + `rsvps`, menulookup → `menu_items`, grouplookup → `groups`, gallerylookup → `photos`, messagelookup → `messages`, notifications → `notifications`.
2. **Placeholder phone profiles** (`profile/{mobileNo}`) become invites with no user attached, so they link up when the person signs up.
3. **Email + password users:** Supabase can't directly check Firebase's password hashes. Simplest option: imported users sign in with a **one-time email link / password reset** on their first login. Google, Apple and phone users just sign in as before.
4. **Dates:** old events have no time zone. Assume each host's device time zone, or show them as past events (most are).
5. **Images** live in Firebase Storage and S3. Copy them to Supabase Storage during migration.
6. **RSVP logic partly lives in the Cloud Functions** (`AddorRemoveInvitees`, `SendNotificationToHost`, and others). Their source would help confirm what `accepted` / `response` / `guest` contain. A sample data export will also show this.

## Cloud Functions (`potluck/functions`, Node 16, firebase-functions v4)

About 27 callable functions plus 2 database triggers and 1 scheduled job, mostly in `index.js` (~1,800 lines).

**Invites** (`AddorRemoveInvitees`, `SendNotificationToPeopleOnInvite`, `…OnRemoval`)
- Invitees are a list of emails and phone numbers. Each invitee's profile gets `event/{eid}`. `eventlookup/{eid}/inviteesDetails/details/{profileId or phone}` stores `{email, displayName, photoUrl, number}`, written twice (once under the profile ID and once under the phone).
- Delivery: **push** if the person has a device token, otherwise **email** (Office 365 SMTP from `support@dopotluck.com`, HTML templates in `templates/`), otherwise **SMS through Twilio** with a link to `https://dopotluck.com/downloads`.

**RSVPs**
- `eventlookup/{eid}/response/{yes|no|maybe}/{profileId}` = `{email, displayName, mobileNo}`. "No" replies can include a `message`.
- `eventlookup/{eid}/guest/{profileId}` = `{adult, children, total}` (headcount).
- The host gets a push ("X accepted / rejected / is tentative") through `SendNotificationToHost`.

**The old app already had a web RSVP**
- The web page writes to `/web/{profileId}`. The `onWebResponseCreate` / `onWebResponseUpdate` triggers copy the reply into the profile, event and `mobilelookup`, then delete `/web/{profileId}`.

**Notifications**
- Shared `notificationlookup/{nid}` = `{message, createdDate, eventId, eventEndDate, photoUrl, sender, action}`.
- Each user has `profile/{id}/notifications/{nid}` (a pointer) and a `newNotificationCount`.
- Pushes use the legacy FCM `sendToDevice` API, which **Google has shut down**.

**Phone sign-in and OTP**
- Used the **Twilio Authy API**, which **Twilio has discontinued**, so phone sign-in in the live old app is probably broken.
- Password reset used Firebase email action links.

**Groups and messages** (`groups.js`): create, update, delete or leave a group. Group messages are copied into each member's `profile/{id}/messages`, and members without the app get them by SMS.

**Scheduled reminders** (`scheduleEventReminders`, daily): unfinished, only logs. **Event reminders were never actually sent.**

**Dead code:** `singupUsers` calls a function that doesn't exist. `users.createProfileAndEventDetails` would store a **plain-text password** in the profile. It appears unused, but the migration will **drop any `password` field** found in profiles.

**Two Firebase projects are referenced:** `potluck-mobile-app` (functions, database) and `dopotluckapp` (storage for email images).

**Database security rules aren't in the repo** (they're managed in the Firebase console). Worth checking them, since the web RSVP writes to `/web` and may need public write access.

## Security notes
- The old repo (`github.com/puneetratan/potluck`) is **private** (confirmed 2026-12-16). Committed keystores and Firebase config are visible only to collaborators. Keep a backup of the keystores outside GitHub: they're needed to publish v1 as an update to the existing Play Store listing.
- A long-term **AWS access key** is in `src/environments/environment.ts` and compiled into the shipped app, so anyone with the app can extract it. **Rotate it.** If the old app must keep uploading until v1 ships, use a replacement key that can only upload to that one bucket. The new app keeps no cloud credentials in the client.
- **Firebase service-account keys** (`functions/serviceAccountKey-dev.json`, `-prod.json`) and `functions/config*.js` (Twilio, Office 365 SMTP credentials) are **in the git history**. They are not in the current working copy and were not opened. The service-account keys give full admin access to the Firebase project and all user data. **Delete and reissue them** in Google Cloud → IAM → Service accounts, and rotate the Twilio auth token and the Office 365 password.

## Needed from the user
- The **Cloud Functions source**, if it's in another repo or folder.
- A **sample Realtime Database export** (Firebase console → Realtime Database → ⋮ → Export JSON). A trimmed or anonymized copy is fine. **Keep it out of git.**
- An **auth export**: `firebase auth:export users.json --format=JSON --project potluck-mobile-app`. Keep it out of git.
