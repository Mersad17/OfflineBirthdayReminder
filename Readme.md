# Birthdayly

An offline-first app for remembering birthdays and keeping in touch with the people you care about.

Everything is stored on the phone in SQLite. There is **no server and no account**. The app never sends contact data anywhere. Data leaves the phone only in a file the user chooses to export and share: a backup, or the birthday calendar file (names and birth dates only).

---

## Quick start

```bash
npm install
npx expo start          # dev server
npx expo run:android    # native dev build (needed for notifications, contacts, etc.)
```

Before you open a pull request, run the checks:

```bash
npm run check                               # type check + translations + tests
npx expo export --platform android          # make sure the JS bundle builds
```

`npm run check` runs `npm run typecheck`, `npm run check:translations` and `npm test`. GitHub runs the same checks, plus the bundle build, on every pull request (`.github/workflows/ci.yml`). A pull request with a failing check should not be merged.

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
  components/ui/    Shared UI pieces (buttons, switches, animations, haptics, toasts,
                    screen-reader names)

  contacts/         Contact data access, phone-contacts import, call/SMS helpers,
                    ready-made birthday messages (wishTemplates.ts)
  events/           Events (birthdays, anniversaries, ...) and next-occurrence math
  reminders/        Reminder rows + the notification sync (see below)
  notifications/    Low-level expo-notifications wrappers, action buttons, tap handling
  interactions/     "Talked to X" log
  memories/         Notes about a person
  gifts/            Gift ideas per person (idea → bought → given)
  calendarExport/   Birthdays as an .ics file for Google / Apple / Outlook calendars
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
- it schedules only the soonest `MAX_SCHEDULED_REMINDERS` (50), fewer when many "talk every X days" check-ins are scheduled (never under 30), because iOS keeps at most 64 pending notifications;
- calls that overlap are merged, so calling it often is safe.

If you add a feature that changes reminders, call `syncReminderNotifications()` afterwards. Don't schedule notifications yourself.

Birthday reminders that fire 1–14 days before the day add a line with the person's open gift ideas (`gifts/`). Changing a gift re-runs the sync, so the text stays current.

The **Text** button on a birthday or anniversary notification opens the SMS app with a ready-made message (`contacts/wishTemplates.ts`, texts in `notify.json` → `wishTemplates`). The message is picked from the person's name and the year: the same all year for one person, different between people and years. If you add or remove a template, update `WISH_TEMPLATE_COUNT`; a test checks that every language has exactly that many.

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

`npm run check:translations` (`scripts/check-translations.mjs`) fails when a key is missing in one language, when plural forms (`_one` / `_other`) don't match, or when the code uses a key that doesn't exist.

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

Shared pieces in `components/ui/`, used instead of React Native's own:

| Piece | What it adds |
|---|---|
| `TouchableOpacity` (`Touchable.tsx`) | Same props as React Native's. Adds a soft press spring and a vibration on long press. Ignores extra taps while an async `onPress` (a save) is running, so double taps can't save twice |
| `Switch` | Same props as React Native's, plus a light vibration when flipped |
| `PressableScale` | Press spring with an optional tap vibration |
| `FadeIn` | Entrance animation, with a `delay` for staggering |
| `useListEntrance` | Staggered fade-in for the first rows of a list, only when it first loads |
| `celebrate()` | Confetti burst over the whole app, for small wins |
| `haptics` | `tap`, `press`, `select`, `success`, `warning` |

Import `TouchableOpacity` and `Switch` from `components/ui`, not from `react-native`.

**Screen readers (TalkBack / VoiceOver):** the shared `TouchableOpacity` is announced as a button. If it shows only an icon and has no `accessibilityLabel`, it gets a spoken name from the icon (`components/ui/iconLabel.ts`, texts in `common.json` → `a11y`). When an icon can mean different things (an arrow that moves an item, a colour swatch), give the button its own `accessibilityLabel`; `a11yText(key)` and `choiceA11y("color" | "icon", index, selected)` help with that. Everything respects the phone's "reduce motion" setting through `useReducedMotion`.

Photos the app keeps must live in its documents folder (`lib/appFiles.ts`): the cache folder can be emptied by the phone, and paths read from a backup are only trusted inside the documents folder.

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
| `reminders/__tests__/nextReminderSendAt.test.ts` | When each reminder notification fires, and the gift-ideas line |
| `backup/__tests__/backupCrypto.test.ts` | Password backups: unlock, wrong password, damaged or tampered files |
| `contacts/__tests__/phone.test.ts` | Phone numbers are cleaned before being put in call/SMS links |
| `home/__tests__/engagement.test.ts` | Weekly goal and streak, ages and milestones, "on this day" dates, Sunday summary time |
| `lib/__tests__/appFiles.test.ts` | Only files inside the app's own folder are trusted or deleted |
| `components/ui/__tests__/Touchable.test.tsx` | No double saves on a double tap; buttons get a screen-reader name |
| `components/ui/__tests__/iconLabel.test.tsx` | Spoken names for icon-only buttons |
| `calendarExport/__tests__/ics.test.ts` | The calendar file: yearly events, Feb 29, escaping, line folding |
| `gifts/__tests__/gifts.test.ts` | Gift order and status steps, when reminders mention gift ideas |
| `contacts/__tests__/wishTemplates.test.ts` | Every language has all message templates; the pick is stable and varied |

Native phone modules don't exist on a computer. `jest.setup.ts` and `jest.mock(...)` at the top of a test replace them with stand-ins. Tests that depend on "now" freeze the clock with `jest.setSystemTime`.

---

## External links

Feedback, bug report, privacy and terms links are set in `app.config.ts` under `extra`. They are read by `config/links.ts`, which accepts only `https://` addresses. If a link is empty, its row is hidden in Settings.
