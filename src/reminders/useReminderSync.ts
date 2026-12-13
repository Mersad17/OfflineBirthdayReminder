// src/reminders/useReminderSync.ts
// Re-syncs reminder notifications when the app starts and each time it comes
// back to the foreground (a birthday may have passed, the date may have
// changed, or notifications may have been allowed in the phone's settings).
import { useEffect } from "react";
import { AppState } from "react-native";

import i18n from "../i18n";
import { registerNotificationCategories } from "../notifications/categories";
import { syncReminderNotifications } from "./notificationSync";

/** Coming back to the app more often than this does not re-sync. */
const MIN_INTERVAL_MS = 60_000;

export function useReminderSync() {
  useEffect(() => {
    let lastRun = 0;

    const run = () => {
      const now = Date.now();
      if (now - lastRun < MIN_INTERVAL_MS) return;
      lastRun = now;
      void syncReminderNotifications();
    };

    void registerNotificationCategories();
    run();

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });

    // New language: rewrite the buttons and the scheduled reminder texts
    const onLanguageChanged = () => {
      void registerNotificationCategories();
      void syncReminderNotifications();
    };
    i18n.on("languageChanged", onLanguageChanged);

    return () => {
      subscription.remove();
      i18n.off("languageChanged", onLanguageChanged);
    };
  }, []);
}
