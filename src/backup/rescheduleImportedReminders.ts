import { syncReminderNotifications } from "../reminders/notificationSync";

export type RescheduleImportedRemindersResult = {
  scheduled: number;
  skipped: number;
  failed: number;
  notificationsEnabled: boolean;
};

/**
 * After a backup is restored: schedule notifications for the restored
 * reminders (soonest first, next occurrence of yearly events).
 */
export async function rescheduleActiveImportedReminders(): Promise<RescheduleImportedRemindersResult> {
  const result = await syncReminderNotifications();

  return {
    scheduled: result.scheduled + result.kept,
    skipped: result.skipped + result.waiting,
    failed: result.failed,
    notificationsEnabled: result.notificationsEnabled,
  };
}
