import i18n from "../i18n";

export type BackupProgress = {
  percent: number;
  message: string;
  detail?: string;
};

export type BackupProgressCallback = (progress: BackupProgress) => void;

export function clampPercent(value: number) {
  return Math.min(100, Math.max(0, Math.round(value)));
}

/**
 * The backup code reports its steps and errors in English. This turns them into
 * the user's language (src/i18n/locales/<lang>/backupText.json, keyed by the
 * English text). Unknown texts are shown as they are.
 */
export function backupText(text?: string | null): string {
  if (!text) return "";
  return String(
    i18n.t(text, {
      ns: "backupText",
      keySeparator: false,
      nsSeparator: false,
      defaultValue: text,
    })
  );
}

/** Translates the small count lines under a backup step, like "12 photos". */
export function backupDetailText(detail?: string | null): string | undefined {
  if (!detail) return undefined;
  const t = (key: string, options: Record<string, unknown>) =>
    String(i18n.t(`settings:backup.detail.${key}`, options));

  let m = detail.match(/^(\d+) contacts, (\d+) events(?:, (\d+) reminders)?$/);
  if (m) {
    const text = t("peopleDates", { people: Number(m[1]), dates: Number(m[2]) });
    return m[3] ? `${text}, ${t("reminders", { count: Number(m[3]) })}` : text;
  }
  if ((m = detail.match(/^(\d+) contacts, (\d+) groups$/))) {
    return `${t("people", { count: Number(m[1]) })}, ${t("groups", { count: Number(m[2]) })}`;
  }
  if ((m = detail.match(/^(\d+) photos$/))) return t("photos", { count: Number(m[1]) });
  if ((m = detail.match(/^(\d+) restored, (\d+) failed$/))) {
    return t("restoredFailed", { restored: Number(m[1]), failed: Number(m[2]) });
  }
  if ((m = detail.match(/^(\d+) (?:contacts checked|contact matches found|local contacts)$/))) {
    return t("people", { count: Number(m[1]) });
  }
  return detail;
}
