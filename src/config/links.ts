// src/config/links.ts
// Web addresses the app can send people to. Set them in app.config.ts → extra.
// A missing or placeholder address turns the matching feature off, so nothing
// the user writes is ever sent to an address the app owner does not control.
import Constants from "expo-constants";

export type AppLinkKey = "feedbackUrl" | "bugReportUrl" | "privacyUrl" | "termsUrl";

const PLACEHOLDER_HOSTS = ["example.com", "yourwebsite.com"];

/** The configured https address, or null when it is not set up. */
export function getAppLink(key: AppLinkKey): string | null {
  const value = Constants.expoConfig?.extra?.[key];
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") return null;
    if (PLACEHOLDER_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}
