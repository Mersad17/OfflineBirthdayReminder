// src/home/weeklySummary.ts
// One notification every Sunday at 18:00: the dates coming up in the next
// week and how many people are waiting for a message.
//
// A phone notification's text is fixed when it is scheduled, so this is
// rebuilt on every reminder sync (app start, back to the foreground, language
// change, reminder edits) and always describes the data as of that moment.
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

import i18n from "../i18n";
import { scheduleNotificationContent } from "../notifications/notification";
import { nextSummaryTime } from "./engagement";
import { fetchWeekAhead, WeekAheadItem } from "./engagementRepository";
import { fetchReachOutList } from "./reachOut";

export const WEEKLY_SUMMARY_ID = "weekly-summary";
export const WEEKLY_SUMMARY_TYPE = "weekly_summary";

const STORAGE_KEY = "weekly_summary_enabled";
/** Names listed in the notification before "and N more" */
const MAX_NAMES = 3;

// ---------------------------------------------------------------------------
// On/off setting (on by default)
// ---------------------------------------------------------------------------

let current = true;
let loaded = false;
const listeners = new Set<(value: boolean) => void>();

export async function isWeeklySummaryEnabled() {
  if (loaded) return current;
  try {
    current = (await AsyncStorage.getItem(STORAGE_KEY)) !== "false";
  } catch {
    current = true;
  }
  loaded = true;
  listeners.forEach((listener) => listener(current));
  return current;
}

export async function setWeeklySummaryEnabled(value: boolean) {
  current = value;
  loaded = true;
  listeners.forEach((listener) => listener(value));
  await AsyncStorage.setItem(STORAGE_KEY, value ? "true" : "false");

  if (value) await scheduleWeeklySummary();
  else await cancelWeeklySummary();
}

export function useWeeklySummaryEnabled() {
  const [value, setValue] = useState(current);
  useEffect(() => {
    listeners.add(setValue);
    void isWeeklySummaryEnabled().then(setValue);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

export async function cancelWeeklySummary() {
  try {
    await Notifications.cancelScheduledNotificationAsync(WEEKLY_SUMMARY_ID);
  } catch {
    // Nothing was scheduled
  }
}

/**
 * Replaces the scheduled summary with a fresh one. Called by the reminder
 * sync, which has already checked that notifications are allowed.
 */
export async function scheduleWeeklySummary(now: Date = new Date()) {
  if (!(await isWeeklySummaryEnabled())) {
    await cancelWeeklySummary();
    return;
  }

  const sendAt = nextSummaryTime(now);
  const [dates, reachOut] = await Promise.all([fetchWeekAhead(sendAt), fetchReachOutList()]);

  const body = summaryBody(dates, reachOut.length);
  if (!body) {
    // Nothing to say this week: don't send an empty nudge
    await cancelWeeklySummary();
    return;
  }

  await scheduleNotificationContent({
    identifier: WEEKLY_SUMMARY_ID,
    sendAt,
    content: {
      title: String(i18n.t("notify:weekly.title")),
      body,
      sound: true,
      data: { type: WEEKLY_SUMMARY_TYPE },
    },
  });
}

function summaryBody(dates: WeekAheadItem[], waiting: number): string | null {
  const parts: string[] = [];

  if (dates.length > 0) {
    const names = dates.slice(0, MAX_NAMES).map((item) => `${item.name} (${weekday(item.date)})`);
    const more = dates.length - MAX_NAMES;
    parts.push(
      more > 0
        ? String(i18n.t("notify:weekly.datesMore", { names: names.join(", "), count: more }))
        : String(i18n.t("notify:weekly.dates", { names: names.join(", ") }))
    );
  }

  if (waiting > 0) {
    parts.push(String(i18n.t("notify:weekly.reachOut", { count: waiting })));
  }

  return parts.length > 0 ? parts.join("\n") : null;
}

function weekday(ymd: string) {
  const [year, month, day] = ymd.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(i18n.language, { weekday: "short" });
}
