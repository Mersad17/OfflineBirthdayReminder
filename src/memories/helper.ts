import i18n from "../i18n";
export const MEMORY_TYPES = [
  {
    value: "note",
    get label() {
      return i18n.t("shared:memoryTypes.note");
    },
    icon: "📝",
  },
  {
    value: "important",
    get label() {
      return i18n.t("shared:memoryTypes.important");
    },
    icon: "⭐",
  },
  {
    value: "ask_next_time",
    get label() {
      return i18n.t("shared:memoryTypes.ask_next_time");
    },
    icon: "💬",
  },
  {
    value: "date",
    get label() {
      return i18n.t("shared:memoryTypes.date");
    },
    icon: "📅",
  },
] as const;