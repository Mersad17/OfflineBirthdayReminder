# Birthdayly

An offline-first app for remembering birthdays and keeping in touch with the people you care about.

Everything is stored on the phone in SQLite. There is **no server and no account**. The app never sends contact data anywhere. The only way data leaves the phone is a backup file that the user exports.

---

## Quick start

```bash
npm install
npx expo start          # dev server
npx expo run:android    # native dev build (needed for notifications, contacts, etc.)
```

Before you open a pull request, run these checks:

```bash
npx tsc --noEmit -p .                       # type check (must pass)
npm test                                    # automatic tests (must pass)
npx expo export --platform android          # make sure the JS bundle builds
```

Builds for testers and the stores go through EAS (`eas.json`): `development`, `preview` (APK) and `production`.

---

## Tech stack

| What | Library |
|---|---|
| App framework | Expo SDK 56, React Native, TypeScript |
| Navigation | React Navigation 7 (native stack + bottom tabs) |
| Database | `expo-sqlite` + Drizzle ORM |
| Small settings | AsyncStorage |
| Notifications | `expo-notifications` (local only, no push server) |
| Translations | i18next / react-i18next (English, French, Albanian) |
| Backup encryption | `@noble/ciphers` + `@noble/hashes` (AES-256-GCM, PBKDF2) |

---

## Folder layout

```
index.ts            Entry point (also turns off console.log in release builds)
App.tsx             Providers: safe area → toast → language → DB migrations → navigation
app.config.ts       Expo config (the only one: there is no app.json)

src/
  db/               SQLite connection, Drizzle schema, generated migrations
  navigation/       Root stack, bottom tabs, one stack per tab
  screens/          One folder per area (Home, Contacts, Events, Reminders, Settings, ...)
  components/ui/    Shared UI pieces (Toast, PressableScale, haptics)

  contacts/         Contact data access, phone-contacts import, call/SMS helpers
  events/           Events (birthdays, anniversaries, ...) and next-occurrence math
  reminders/        Reminder rows + the notification sync (see below)
  notifications/    Low-level expo-notifications wrappers, action buttons, tap handling
  interactions/     "Talked to X" log
  memories/         Notes about a person
  albums/           Per-contact photo albums (files in app storage)
  customInfo/       User-defined fields on a contact profile
  profileSections/  Which sections a contact profile shows, and in what order
  relationship/     Links between contacts ("Life circle")
  calendar/         Data for the calendar screen
  home/             Home extras: "Reach out" list, weekly goal and streak, "on this day",
                    birthday milestones, and the Sunday summary notification

  backup/           Export / import, encryption, photos inside backups
  settings/         Small app-wide flags (advanced mode, backup status, onboarding)
  appearance/       Theme, colors, background image
  access/           Plans and limits (all features are on during the private beta)
  i18n/             i18next setup, language switcher, translation files
  config/links.ts   Optional external links (feedback, privacy...), https only
  lib/              Small helpers: ids, dates, group/tag icons
  dev/              Dummy data seeder (only shown in dev builds)
```

**Rule of thumb:** screens never touch the database directly. They call a `repository.ts` in the matching data folder (`contacts/`, `events/`, `reminders/`...).

---

## Data layer

- The schema lives in `src/db/schema.ts`. All ids are UUID strings (`lib/id.ts`). Every table has `userId = "local"`, which is left over from the old server version.
- Migrations are created by drizzle-kit into `src/db/drizzle/` and run on startup by `MigrationProvider`. The app only renders after they finish.

  ```bash
  # after changing schema.ts
  npx drizzle-kit generate
  ```

  Never edit a migration that has already shipped. Add a new one instead.
- Always use Drizzle query builders (`eq`, `inArray`, ...). Never build SQL by joining strings together.

---

## Notifications

There is a single place that schedules event reminders: **`src/reminders/notificationSync.ts`**.

The app doesn't schedule a notification once when a reminder is created. Instead, a *sync* rebuilds the phone's schedule from the database:

- it runs on app start, when the app comes back to the foreground (at most once a minute), when the language changes, and after any reminder change;
- it schedules only the soonest `MAX_SCHEDULED_REMINDERS` (50), because iOS keeps at most 64 pending notifications;
- calls that overlap are merged, so calling it often is safe.

If you add a feature that changes reminders, call `syncReminderNotifications()` afterwards. Don't schedule notifications yourself.

The sync also refreshes the **Sunday summary** (`home/weeklySummary.ts`): one notification each Sunday at 18:00 with next week's dates and how many people are waiting. Its text is fixed when scheduled, so it is rebuilt on every sync. It has its own identifier (`weekly-summary`), outside the reminder slots, and a switch in Settings > Notifications.

---

## Translations

Translation files are in `src/i18n/locales/<lang>/<namespace>.json` and are registered in `src/i18n/resources.ts`. Every key must exist in **en, fr and sq**.

Two patterns are used:

```tsx
// In a component: re-renders when the language changes
const { t } = useTranslation("settings");
t("backup.title");
```

```ts
// In big files or outside components: a small helper at the top of the file
function tr(key: string, options?: Record<string, unknown>) {
  return String(i18n.t(`settings:backup.${key}`, options));
}
```

If a file uses `tr`, the component still calls `useTranslation(ns)` so it redraws when the language changes. Constant tables (for example a list of options) use label *getters* instead of fixed strings, so the labels follow the current language.

---

## Backups

`src/backup/`:

- `backupRepository.ts` reads and writes every table (export, preview, merge or replace on import).
- `backupFiles.ts` saves, shares and picks the file. Only the newest backup is kept in app storage.
- `backupCrypto.ts` handles optional password encryption: AES-256-GCM, with a PBKDF2-SHA256 key (310k rounds). Imported files are checked for shape and limits before they are decrypted.
- `backupMedia.ts` packs photos into the backup and restores them with safe file names.

After an import, reminders are rescheduled through the normal sync.

---

## Animations

Shared pieces in `components/ui/`: `PressableScale` (press effect), `FadeIn` (entrance, with a `delay` for staggering), `celebrate()` (confetti burst over the whole app, for small wins), and `haptics`. All of them respect the phone's "reduce motion" setting through `useReducedMotion`, so use them instead of writing new animations.

---

## App-wide settings

Small flags are kept in AsyncStorage and shared through a module plus a hook. Examples: `settings/advancedMode.ts`, `settings/backupStatus.ts`, `settings/onboarding.ts`. Each one keeps the value in memory, notifies listeners when it changes, and exposes a `useXxx()` hook.

- **Advanced mode** (off by default) shows the extra profile sections: albums, life circle, custom info, layout editor.
- **Onboarding**: the root stack opens on the `Welcome` screen until `markOnboardingDone()` is called.

---

## Tests

Tests use Jest with the `jest-expo` preset. They live next to the code, in `__tests__/*.test.ts` folders:

| Test | What it protects |
|---|---|
| `events/__tests__/occurrence.test.ts` | Next birthday date, Feb 29 birthdays, day counting |
| `reminders/__tests__/nextReminderSendAt.test.ts` | When each reminder notification fires |
| `backup/__tests__/backupCrypto.test.ts` | Password backups: unlock, wrong password, damaged or tampered files |
| `contacts/__tests__/phone.test.ts` | Phone numbers are cleaned before being put in call/SMS links |
| `home/__tests__/engagement.test.ts` | Weekly goal and streak, ages and milestones, "on this day" dates, Sunday summary time |

Native phone modules don't exist on a computer. `jest.setup.ts` and `jest.mock(...)` at the top of a test replace them with stand-ins. Tests that depend on "now" freeze the clock with `jest.setSystemTime`.

---

## External links

Feedback, bug report, privacy and terms links are set in `app.config.ts` under `extra`. They are read by `config/links.ts`, which accepts only `https://` addresses. If a link is empty, its row is hidden in Settings.
