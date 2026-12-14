// src/calendarExport/exportCalendar.ts
// "Add birthdays to my calendar": reads every saved birthday, writes an .ics
// file into the app's cache folder and opens the share sheet, where the user
// picks a calendar app (or saves / sends the file).
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { and, isNotNull, isNull, eq } from "drizzle-orm";

import i18n from "../i18n";
import { db } from "../db/client";
import { contact } from "../db/schema";
import { buildBirthdayCalendar, countExportable, CalendarPerson } from "./ics";

const FILE_NAME = "birthdayly-birthdays.ics";
const LOCAL_USER_ID = "local";

export type CalendarExportResult = { status: "shared"; count: number } | { status: "empty" };

async function fetchBirthdays(): Promise<CalendarPerson[]> {
  const rows = await db
    .select({
      id: contact.id,
      firstName: contact.firstName,
      lastName: contact.lastName,
      birthday: contact.birthday,
    })
    .from(contact)
    .where(
      and(
        eq(contact.userId, LOCAL_USER_ID),
        isNull(contact.deletedAt),
        isNotNull(contact.birthday)
      )
    );

  return rows.map((row) => ({
    id: row.id,
    name: [row.firstName, row.lastName].filter(Boolean).join(" ").trim(),
    birthday: row.birthday ?? "",
  }));
}

export async function exportBirthdayCalendar(): Promise<CalendarExportResult> {
  const people = await fetchBirthdays();
  const count = countExportable(people);
  if (count === 0) return { status: "empty" };

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing is not available on this device.");
  }

  const content = buildBirthdayCalendar(people, {
    now: new Date(),
    calendarName: String(i18n.t("settings:calendarExport.calendarName")),
    titleFor: (name) => String(i18n.t("settings:calendarExport.eventTitle", { name })),
  });

  const file = new File(Paths.cache, FILE_NAME);
  if (file.exists) file.delete();
  file.create();
  file.write(content);

  await Sharing.shareAsync(file.uri, {
    mimeType: "text/calendar",
    UTI: "com.apple.ical.ics",
    dialogTitle: String(i18n.t("settings:calendarExport.shareTitle")),
  });

  return { status: "shared", count };
}
