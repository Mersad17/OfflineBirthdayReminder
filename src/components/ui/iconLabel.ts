// src/components/ui/iconLabel.ts
// Spoken names for icon-only buttons. Screen readers (TalkBack, VoiceOver)
// would otherwise just say "button". The shared TouchableOpacity uses this
// when a button has no text and no accessibilityLabel of its own.
import React from "react";
import i18n from "../../i18n";

/** Icon name → text key in common.json → "a11y" */
const ICON_KEYS: Record<string, string> = {
  "chevron-back": "back",
  "arrow-back": "back",
  "close": "close",
  "close-outline": "close",
  "close-circle": "clear",
  "close-circle-outline": "clear",
  "trash": "delete",
  "trash-outline": "delete",
  "pencil": "edit",
  "pencil-outline": "edit",
  "create": "edit",
  "create-outline": "edit",
  "add": "add",
  "add-outline": "add",
  "add-circle": "add",
  "add-circle-outline": "add",
  "ellipsis-horizontal": "more",
  "ellipsis-vertical": "more",
  "search": "search",
  "search-outline": "search",
  "filter": "filter",
  "filter-outline": "filter",
  "options-outline": "filter",
  "checkmark": "done",
  "chevron-down": "expand",
  "chevron-up": "collapse",
  "chevron-forward": "open",
  "call": "call",
  "call-outline": "call",
  "chatbubble": "message",
  "chatbubble-outline": "message",
  "notifications-outline": "notifications",
  "share-outline": "share",
  "share-social-outline": "share",
  "camera-outline": "photo",
  "image-outline": "photo",
  "refresh": "refresh",
  "refresh-outline": "refresh",
};

/** The spoken name for an icon, or null when we don't know one. */
export function labelForIcon(iconName: string): string | null {
  const key = ICON_KEYS[iconName];
  return key ? String(i18n.t(`common:a11y.${key}`)) : null;
}

/**
 * Looks through a button's children. Returns the label of its first known
 * icon, or null when the button shows text (the reader already says it) or
 * has no known icon.
 */
export function labelFromChildren(children: React.ReactNode): string | null {
  let label: string | null = null;
  let hasText = false;

  const visit = (node: React.ReactNode) => {
    if (hasText) return;
    if (typeof node === "string" || typeof node === "number") {
      if (String(node).trim()) hasText = true;
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!React.isValidElement(node)) return;

    const props = node.props as { name?: unknown; children?: React.ReactNode };
    if (label === null && typeof props.name === "string" && isIconComponent(node.type)) {
      label = labelForIcon(props.name);
    }
    if (props.children !== undefined) visit(props.children);
  };

  visit(children);
  return hasText ? null : label;
}

function isIconComponent(type: unknown) {
  // @expo/vector-icons sets give their component a static glyphMap
  return !!type && typeof type === "function" && "glyphMap" in (type as object);
}

/** A text from common.json → "a11y", for buttons that need a hand-written name. */
export function a11yText(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(`common:a11y.${key}`, options));
}

/**
 * Screen-reader props for one choice in a row of colour or icon swatches:
 * "Colour 3, selected".
 */
export function choiceA11y(kind: "color" | "icon", index: number, selected: boolean) {
  return {
    accessibilityLabel: a11yText(kind === "color" ? "colorChoice" : "iconChoice", { number: index + 1 }),
    accessibilityState: { selected },
  };
}
