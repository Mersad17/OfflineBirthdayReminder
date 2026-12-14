import i18n from "../i18n";
import {
  ContactProfileLayout,
  ContactProfileLayoutItem,
  ContactProfileLayoutScope,
  ContactProfileSectionKey,
  ContactProfileSectionVariant,
} from "./types";

export const CONTACT_PROFILE_SECTION_KEYS = [
  "primary_actions",
  "about",
  "ask_next_time",
  "gift_ideas",
  "memory_hub",
  "custom_info",
  "events",
  "recent_history",
  "relationship_health",
  "life_circle",
  "photo_albums",
] as const satisfies readonly ContactProfileSectionKey[];

export const CONTACT_PROFILE_SECTION_META: Record<
  ContactProfileSectionKey,
  {
    title: string;
    subtitle: string;
    icon: string;
  }
> = {
  primary_actions: {
    get title() {
      return String(i18n.t("person:layout.sections.primary_actions.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.primary_actions.subtitle"));
    },
    icon: "flash-outline",
  },
  about: {
    get title() {
      return String(i18n.t("person:layout.sections.about.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.about.subtitle"));
    },
    icon: "person-outline",
  },
  ask_next_time: {
    get title() {
      return String(i18n.t("person:layout.sections.ask_next_time.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.ask_next_time.subtitle"));
    },
    icon: "bulb-outline",
  },
  gift_ideas: {
    get title() {
      return String(i18n.t("person:layout.sections.gift_ideas.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.gift_ideas.subtitle"));
    },
    icon: "gift-outline",
  },
  memory_hub: {
    get title() {
      return String(i18n.t("person:layout.sections.memory_hub.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.memory_hub.subtitle"));
    },
    icon: "albums-outline",
  },
  custom_info: {
    get title() {
      return String(i18n.t("person:layout.sections.custom_info.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.custom_info.subtitle"));
    },
    icon: "construct-outline",
  },
  events: {
    get title() {
      return String(i18n.t("person:layout.sections.events.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.events.subtitle"));
    },
    icon: "calendar-outline",
  },
  recent_history: {
    get title() {
      return String(i18n.t("person:layout.sections.recent_history.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.recent_history.subtitle"));
    },
    icon: "time-outline",
  },
  relationship_health: {
    get title() {
      return String(i18n.t("person:layout.sections.relationship_health.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.relationship_health.subtitle"));
    },
    icon: "heart-outline",
  },
  life_circle: {
    get title() {
      return String(i18n.t("person:layout.sections.life_circle.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.life_circle.subtitle"));
    },
    icon: "git-network-outline",
  },
  photo_albums: {
    get title() {
      return String(i18n.t("person:layout.sections.photo_albums.title"));
    },
    get subtitle() {
      return String(i18n.t("person:layout.sections.photo_albums.subtitle"));
    },
    icon: "images-outline",
  },
};

export const DEFAULT_CONTACT_PROFILE_LAYOUT_ITEMS: ContactProfileLayoutItem[] =
  CONTACT_PROFILE_SECTION_KEYS.map((key, index) => ({
    key,
    visible: true,
    order: index,
    variant: "default",
  }));

export function createDefaultContactProfileLayout(
  scope: ContactProfileLayoutScope = "global",
  scopeId: string | null = null
): ContactProfileLayout {
  return {
    version: 1,
    scope,
    scopeId,
    items: DEFAULT_CONTACT_PROFILE_LAYOUT_ITEMS.map((item) => ({ ...item })),
    updatedAt: new Date().toISOString(),
  };
}

function isSectionKey(value: unknown): value is ContactProfileSectionKey {
  return (
    typeof value === "string" &&
    (CONTACT_PROFILE_SECTION_KEYS as readonly string[]).includes(value)
  );
}

function isVariant(value: unknown): value is ContactProfileSectionVariant {
  return value === "default" || value === "compact" || value === "full";
}

export function normalizeContactProfileLayout(
  raw: unknown,
  scope: ContactProfileLayoutScope,
  scopeId: string | null
): ContactProfileLayout {
  const rawObject =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const rawItems = Array.isArray(rawObject.items) ? rawObject.items : [];

  const storedByKey = new Map<
    ContactProfileSectionKey,
    Partial<ContactProfileLayoutItem>
  >();

  for (const rawItem of rawItems) {
    if (!rawItem || typeof rawItem !== "object") continue;

    const item = rawItem as Record<string, unknown>;

    if (!isSectionKey(item.key)) continue;

    storedByKey.set(item.key, {
      key: item.key,
      visible: typeof item.visible === "boolean" ? item.visible : true,
      order: typeof item.order === "number" ? item.order : undefined,
      variant: isVariant(item.variant) ? item.variant : "default",
    });
  }

  const mergedItems = CONTACT_PROFILE_SECTION_KEYS.map((key, defaultIndex) => {
    const stored = storedByKey.get(key);

    return {
      key,
      visible: stored?.visible ?? true,
      order:
        typeof stored?.order === "number" && Number.isFinite(stored.order)
          ? stored.order
          : defaultIndex,
      variant: stored?.variant ?? "default",
    };
  })
    .sort((a, b) => a.order - b.order)
    .map((item, index) => ({
      ...item,
      order: index,
    }));

  return {
    version: 1,
    scope,
    scopeId,
    items: mergedItems,
    updatedAt:
      typeof rawObject.updatedAt === "string"
        ? rawObject.updatedAt
        : new Date().toISOString(),
  };
}

export function normalizeContactProfileLayoutItems(
  items: ContactProfileLayoutItem[]
): ContactProfileLayoutItem[] {
  const raw = {
    items,
    updatedAt: new Date().toISOString(),
  };

  return normalizeContactProfileLayout(raw, "global", null).items;
}