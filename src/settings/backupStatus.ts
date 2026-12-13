// src/settings/backupStatus.ts
// Remembers when the user last saved a full backup outside the app, so the app
// can remind them. All data lives only on the phone: no backup means a lost or
// reset phone loses everything.
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import i18n from "../i18n";

const LAST_BACKUP_KEY = "backup_last_saved_at";
const SNOOZED_UNTIL_KEY = "backup_reminder_snoozed_until";

/** Remind when the last backup is older than this. */
export const BACKUP_REMIND_AFTER_DAYS = 30;
/** "Later" hides the reminder for this long. */
export const BACKUP_SNOOZE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export type BackupStatus = {
  /** null: never backed up */
  lastBackupAt: Date | null;
  snoozedUntil: Date | null;
  loaded: boolean;
};

let current: BackupStatus = { lastBackupAt: null, snoozedUntil: null, loaded: false };
let loading: Promise<BackupStatus> | null = null;
const listeners = new Set<(status: BackupStatus) => void>();

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function publish(next: BackupStatus) {
  current = next;
  listeners.forEach((listener) => listener(next));
}

function load(): Promise<BackupStatus> {
  if (current.loaded) return Promise.resolve(current);

  if (!loading) {
    loading = (async () => {
      try {
        const [last, snoozed] = await Promise.all([
          AsyncStorage.getItem(LAST_BACKUP_KEY),
          AsyncStorage.getItem(SNOOZED_UNTIL_KEY),
        ]);
        publish({ lastBackupAt: parseDate(last), snoozedUntil: parseDate(snoozed), loaded: true });
      } catch (error) {
        console.log("Load backup status failed:", error);
        publish({ ...current, loaded: true });
      } finally {
        loading = null;
      }
      return current;
    })();
  }

  return loading;
}

/** Call after a full backup was saved to the phone or shared out of the app. */
export async function markBackupSaved(at = new Date()) {
  publish({ lastBackupAt: at, snoozedUntil: null, loaded: true });
  await AsyncStorage.setItem(LAST_BACKUP_KEY, at.toISOString());
  await AsyncStorage.removeItem(SNOOZED_UNTIL_KEY);
}

/** "Later": hide the reminder for a few days. */
export async function snoozeBackupReminder(days = BACKUP_SNOOZE_DAYS) {
  const until = new Date(Date.now() + days * DAY_MS);
  publish({ ...current, snoozedUntil: until, loaded: true });
  await AsyncStorage.setItem(SNOOZED_UNTIL_KEY, until.toISOString());
}

/** Current status; re-renders when it changes anywhere in the app. */
export function useBackupStatus(): BackupStatus {
  const [status, setStatus] = useState(current);

  useEffect(() => {
    listeners.add(setStatus);
    void load().then(setStatus);

    return () => {
      listeners.delete(setStatus);
    };
  }, []);

  return status;
}

/** Whole days since the last backup, or null when there was none. */
export function daysSinceBackup(status: BackupStatus, now = new Date()): number | null {
  if (!status.lastBackupAt) return null;
  return Math.max(0, Math.floor((now.getTime() - status.lastBackupAt.getTime()) / DAY_MS));
}

/**
 * Show the reminder when there is something to lose (at least one person),
 * the last backup is missing or old, and the user did not tap "Later" recently.
 */
export function shouldRemindBackup(status: BackupStatus, peopleCount: number, now = new Date()) {
  if (!status.loaded || peopleCount <= 0) return false;
  if (status.snoozedUntil && status.snoozedUntil.getTime() > now.getTime()) return false;

  const days = daysSinceBackup(status, now);
  return days === null || days >= BACKUP_REMIND_AFTER_DAYS;
}

/** "Last backup: 12 days ago" / "No backup yet", in the user's language. */
export function lastBackupLabel(status: BackupStatus, now = new Date()): string {
  const days = daysSinceBackup(status, now);
  if (days === null) return String(i18n.t("shared:backupStatus.never"));
  if (days === 0) return String(i18n.t("shared:backupStatus.today"));
  if (days === 1) return String(i18n.t("shared:backupStatus.yesterday"));
  return String(i18n.t("shared:backupStatus.daysAgo", { count: days }));
}
