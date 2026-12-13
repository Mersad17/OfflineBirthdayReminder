import i18n from "../i18n";
import { ReminderDTO } from "../events/types";

export function formatReminder(r: ReminderDTO) {
  if (r.days_before != null) {
    return r.days_before === 0
      ? i18n.t("events:reminderText.sameDay")
      : i18n.t("events:reminderText.daysBefore", { count: r.days_before });
  }
  if (r.absolute_datetime) {
    return i18n.t("events:reminderText.at", {
      date: new Date(r.absolute_datetime).toLocaleString(i18n.language),
    });
  }
  return i18n.t("events:reminderText.custom");
}

export function formatSendAt(r: ReminderDTO) {
  return r.send_at ? new Date(r.send_at).toLocaleString() : "—";
}


export function formatDateTime(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);

  return d.toLocaleString(i18n.language, {
    day: "2-digit",   // "10"
    month: "short",   // "Dec"
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
