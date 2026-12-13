import enCommon from "./locales/en/common.json";
import enAuth from "./locales/en/auth.json";
import enHome from "./locales/en/home.json";
import enSettings from "./locales/en/settings.json";

import frCommon from "./locales/fr/common.json";
import frAuth from "./locales/fr/auth.json";
import frHome from "./locales/fr/home.json";
import frSettings from "./locales/fr/settings.json";

import sqCommon from "./locales/sq/common.json";
import sqAuth from "./locales/sq/auth.json";
import sqHome from "./locales/sq/home.json";

import sqSettings from "./locales/sq/settings.json";
import enNav from "./locales/en/nav.json";
import frNav from "./locales/fr/nav.json";
import sqNav from "./locales/sq/nav.json";
import enPeople from "./locales/en/people.json";
import frPeople from "./locales/fr/people.json";
import sqPeople from "./locales/sq/people.json";
import enShared from "./locales/en/shared.json";
import frShared from "./locales/fr/shared.json";
import sqShared from "./locales/sq/shared.json";
import enPerson from "./locales/en/person.json";
import frPerson from "./locales/fr/person.json";
import sqPerson from "./locales/sq/person.json";
import enCalendar from "./locales/en/calendar.json";
import frCalendar from "./locales/fr/calendar.json";
import sqCalendar from "./locales/sq/calendar.json";
import enEvents from "./locales/en/events.json";
import frEvents from "./locales/fr/events.json";
import sqEvents from "./locales/sq/events.json";
import enTalks from "./locales/en/talks.json";
import frTalks from "./locales/fr/talks.json";
import sqTalks from "./locales/sq/talks.json";
import enNotify from "./locales/en/notify.json";
import frNotify from "./locales/fr/notify.json";
import sqNotify from "./locales/sq/notify.json";
import enBackupText from "./locales/en/backupText.json";
import frBackupText from "./locales/fr/backupText.json";
import sqBackupText from "./locales/sq/backupText.json";
import enReminders from "./locales/en/reminders.json";
import frReminders from "./locales/fr/reminders.json";
import sqReminders from "./locales/sq/reminders.json";
import enWelcome from "./locales/en/welcome.json";
import frWelcome from "./locales/fr/welcome.json";
import sqWelcome from "./locales/sq/welcome.json";

export const resources = {
  en: {
    welcome: enWelcome,
    reminders: enReminders,
    backupText: enBackupText,
    notify: enNotify,
    talks: enTalks,
    events: enEvents,
    calendar: enCalendar,
    person: enPerson,
    shared: enShared,
    people: enPeople,
    nav: enNav,
    common: enCommon,
    auth: enAuth,
    home: enHome,
    settings: enSettings,
  },
  fr: {
    welcome: frWelcome,
    reminders: frReminders,
    backupText: frBackupText,
    notify: frNotify,
    talks: frTalks,
    events: frEvents,
    calendar: frCalendar,
    person: frPerson,
    shared: frShared,
    people: frPeople,
    nav: frNav,
    common: frCommon,
    auth: frAuth,
    home: frHome,
    settings: frSettings,
  },
  sq: {
    welcome: sqWelcome,
    reminders: sqReminders,
    backupText: sqBackupText,
    notify: sqNotify,
    talks: sqTalks,
    events: sqEvents,
    calendar: sqCalendar,
    person: sqPerson,
    shared: sqShared,
    people: sqPeople,
    nav: sqNav,
    common: sqCommon,
    auth: sqAuth,
    home: sqHome,
    settings: sqSettings,
  },
} as const;

export const supportedLanguages = ["en", "fr", "sq"] as const;

export type SupportedLanguage = (typeof supportedLanguages)[number];