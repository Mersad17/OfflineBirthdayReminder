import i18n from "../i18n";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export const REMINDER_CHANNEL_ID = "relationship_reminders";

export type ReminderNotificationKind =
  | "birthday"
  | "anniversary"
  | "important_date"
  | "meeting"
  | "holiday"
  | "event"
  | "check_in"
  | "ask_next_time"
  | "generic"
  | "test";

export type ReminderNotificationArgs = {
  kind?: ReminderNotificationKind;

  contactName?: string | null;
  eventTitle?: string | null;
  message?: string | null;

  reminderId?: string | null;
  eventId?: string | null;
  contactId?: string | null;

  /** Days between the notification and the event (0 = on the day). */
  daysUntilEvent?: number | null;
  eventType?: number | null;
  /** Action buttons (Call / Text / Wished), see notifications/actions.ts */
  categoryIdentifier?: string | null;
  /** One more line under the message, e.g. "🎁 Gift ideas: …" */
  extraLine?: string | null;
};

export type ScheduleReminderNotificationArgs = ReminderNotificationArgs & {
  sendAt: Date | string;
  identifier?: string;
};

const TEST_NOTIFICATION_KINDS: ReminderNotificationKind[] = [
  "test",
  "birthday",
  "anniversary",
  "important_date",
  "meeting",
  "holiday",
  "event",
  "check_in",
  "ask_next_time",
  "generic",
];

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function configureAndroidChannel() {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: String(i18n.t("notify:channel")),
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#FFFFFF",
    lockscreenVisibility:
      Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  await configureAndroidChannel();

  const existing = await Notifications.getPermissionsAsync();

  if (existing.granted || existing.status === "granted") {
    return true;
  }

  const requested = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: false,
      allowSound: true,
    },
  });

  return Boolean(requested.granted || requested.status === "granted");
}

export async function scheduleReminderNotification(
  args: ScheduleReminderNotificationArgs
): Promise<string | null> {
  const allowed = await ensureNotificationPermissions();

  if (!allowed) {
    console.log("Notification permission was not granted.");
    return null;
  }

  const date =
    typeof args.sendAt === "string" ? new Date(args.sendAt) : args.sendAt;

  if (Number.isNaN(date.getTime())) {
    console.log("Invalid notification date:", args.sendAt);
    return null;
  }

  if (date.getTime() <= Date.now()) {
    console.log("Notification date is in the past:", date.toISOString());
    return null;
  }

  try {
    return await Notifications.scheduleNotificationAsync({
      identifier: args.identifier,
      content: buildReminderNotificationContent(args),
      trigger: buildDateTrigger(date),
    });
  } catch (error) {
    console.log("Schedule notification failed:", error);
    return null;
  }
}

/**
 * Schedules ready-made content at `sendAt`. Never asks for permission: the
 * caller checks it first. Returns null if the date is past or scheduling fails.
 */
export async function scheduleNotificationContent(args: {
  identifier: string;
  content: Notifications.NotificationContentInput;
  sendAt: Date;
}): Promise<string | null> {
  if (Number.isNaN(args.sendAt.getTime()) || args.sendAt.getTime() <= Date.now()) {
    return null;
  }

  try {
    await configureAndroidChannel();
    return await Notifications.scheduleNotificationAsync({
      identifier: args.identifier,
      content: args.content,
      trigger: buildDateTrigger(args.sendAt),
    });
  } catch (error) {
    console.log("Schedule notification failed:", error);
    return null;
  }
}

export async function scheduleTestNotification(
  kind: ReminderNotificationKind = "test"
): Promise<string | null> {
  const allowed = await ensureNotificationPermissions();

  if (!allowed) {
    return null;
  }

  try {
    return await Notifications.scheduleNotificationAsync({
      identifier: `test-${kind}-${Date.now()}`,
      content: buildReminderNotificationContent(getTestNotificationArgs(kind)),
      trigger: buildTimeIntervalTrigger(2),
    });
  } catch (error) {
    console.log("Schedule test notification failed:", error);
    return null;
  }
}

export async function scheduleAllTestNotifications(): Promise<string[]> {
  const allowed = await ensureNotificationPermissions();

  if (!allowed) {
    return [];
  }

  const ids: string[] = [];
  const createdAt = Date.now();

  for (let index = 0; index < TEST_NOTIFICATION_KINDS.length; index += 1) {
    const kind = TEST_NOTIFICATION_KINDS[index];
    const seconds = 2 + index * 4;

    try {
      const id = await Notifications.scheduleNotificationAsync({
        identifier: `test-${kind}-${createdAt}`,
        content: buildReminderNotificationContent(getTestNotificationArgs(kind)),
        trigger: buildTimeIntervalTrigger(seconds),
      });

      ids.push(id);
    } catch (error) {
      console.log(`Schedule ${kind} test notification failed:`, error);
    }
  }

  return ids;
}

export async function cancelReminderNotification(
  notificationId?: string | null
) {
  if (!notificationId) return;

  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (error) {
    console.log("Cancel notification failed:", error);
  }
}

export async function cancelAllScheduledNotifications() {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (error) {
    console.log("Cancel all scheduled notifications failed:", error);
  }
}

export function buildReminderNotificationContent(
  args: ReminderNotificationArgs
): Notifications.NotificationContentInput {
  const kind = args.kind ?? "generic";
  const contactName = cleanName(args.contactName);
  const eventTitle = cleanText(args.eventTitle);
  const message = cleanText(args.message);

  const copy = getNotificationCopy({
    kind,
    contactName,
    eventTitle,
    message,
    daysUntilEvent: args.daysUntilEvent ?? null,
  });

  return {
    title: limitText(copy.title, 70),
    body: args.extraLine
      ? `${limitText(copy.body, 140)}\n${limitText(args.extraLine, 90)}`
      : limitText(copy.body, 140),
    sound: true,
    ...(args.categoryIdentifier
      ? { categoryIdentifier: args.categoryIdentifier }
      : {}),
    data: {
      type: kind === "test" ? "test_notification" : "relationship_reminder",
      kind,
      reminderId: args.reminderId ?? null,
      eventId: args.eventId ?? null,
      contactId: args.contactId ?? null,
      contactName,
      eventType: args.eventType ?? null,
    },
  };
}

export function notificationKindFromEventType(
  eventType?: number | null
): ReminderNotificationKind {
  switch (eventType) {
    case 1:
      return "birthday";
    case 2:
      return "anniversary";
    case 3:
      return "important_date";
    case 4:
      return "meeting";
    case 5:
      return "holiday";
    case 6:
      return "event";
    default:
      return "generic";
  }
}

export function getTestNotificationArgs(
  kind: ReminderNotificationKind
): ReminderNotificationArgs {
  switch (kind) {
    case "birthday":
      return {
        kind,
        contactName: "Sarah",
        eventTitle: String(i18n.t("notify:samples.birthday")),
      };

    case "anniversary":
      return {
        kind,
        contactName: "Emma",
        eventTitle: String(i18n.t("notify:samples.anniversary")),
      };

    case "important_date":
      return {
        kind,
        contactName: "Arben",
        eventTitle: String(i18n.t("notify:samples.important")),
      };

    case "meeting":
      return {
        kind,
        contactName: "Maria",
        eventTitle: String(i18n.t("notify:samples.meeting")),
      };

    case "holiday":
      return {
        kind,
        contactName: "Luan",
        eventTitle: String(i18n.t("notify:samples.holiday")),
      };

    case "event":
      return {
        kind,
        contactName: "Alex",
        eventTitle: String(i18n.t("notify:samples.event")),
      };

    case "check_in":
      return {
        kind,
        contactName: "John",
        message: String(i18n.t("notify:samples.checkIn")),
      };

    case "ask_next_time":
      return {
        kind,
        contactName: "Sarah",
        message: String(i18n.t("notify:samples.ask")),
      };

    case "generic":
      return {
        kind,
        contactName: "Daniel",
        eventTitle: String(i18n.t("notify:samples.generic")),
      };

    case "test":
    default:
      return {
        kind: "test",
      };
  }
}

function buildDateTrigger(date: Date): Notifications.NotificationTriggerInput {
  if (Platform.OS === "android") {
    return {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      channelId: REMINDER_CHANNEL_ID,
    };
  }

  return {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date,
  };
}

function buildTimeIntervalTrigger(
  seconds: number
): Notifications.NotificationTriggerInput {
  if (Platform.OS === "android") {
    return {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
      repeats: false,
      channelId: REMINDER_CHANNEL_ID,
    };
  }

  return {
    type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
    seconds,
    repeats: false,
  };
}

function getNotificationCopy(args: {
  kind: ReminderNotificationKind;
  contactName: string;
  eventTitle: string;
  message: string;
  daysUntilEvent?: number | null;
}) {
  const name = args.contactName || String(i18n.t("notify:someone"));
  const days = args.daysUntilEvent;
  // "today" only when the reminder fires on the day itself
  const isToday = days === null || days === undefined || days <= 0;
  const when = isToday
    ? String(i18n.t("notify:when.today"))
    : days === 1
    ? String(i18n.t("notify:when.tomorrow"))
    : String(i18n.t("notify:when.inDays", { count: days }));
  const title = args.eventTitle;
  const message = args.message;

  if (args.kind === "birthday") {
    return {
      title: String(i18n.t("notify:birthday.title", { name, when })),
      body: message || (isToday ? String(i18n.t("notify:birthday.bodyToday")) : String(i18n.t("notify:birthday.bodySoon"))),
    };
  }

  if (args.kind === "anniversary") {
    return {
      title: String(i18n.t("notify:anniversary.title", { name })),
      body: message || title || String(i18n.t("notify:anniversary.body")),
    };
  }

  if (args.kind === "important_date") {
    return {
      title: String(i18n.t("notify:important.title", { name })),
      body: message || title || String(i18n.t("notify:important.body")),
    };
  }

  if (args.kind === "meeting") {
    return {
      title: String(i18n.t("notify:meeting.title", { name })),
      body: message || title || String(i18n.t("notify:meeting.body")),
    };
  }

  if (args.kind === "holiday") {
    return {
      title: String(i18n.t("notify:holiday.title", { name })),
      body: message || title || String(i18n.t("notify:holiday.body")),
    };
  }

  if (args.kind === "check_in") {
    return {
      title: String(i18n.t("notify:checkIn.title", { name })),
      body: message || String(i18n.t("notify:checkIn.body")),
    };
  }

  if (args.kind === "ask_next_time") {
    return {
      title: String(i18n.t("notify:ask.title", { name })),
      body: message || String(i18n.t("notify:ask.body")),
    };
  }

  if (args.kind === "test") {
    return {
      title: String(i18n.t("notify:test.title")),
      body: String(i18n.t("notify:test.body")),
    };
  }

  return {
    title: String(i18n.t("notify:generic.title", { name })),
    body: message || title || String(i18n.t("notify:generic.body")),
  };
}

function cleanName(value?: string | null) {
  const clean = cleanText(value);

  return clean || String(i18n.t("notify:someone"));
}

function cleanText(value?: string | null) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function limitText(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;

  return `${value.slice(0, Math.max(0, maxLength - 1)).trim()}…`;
}
