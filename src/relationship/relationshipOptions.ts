// src/relationships/relationshipOptions.ts
import { Ionicons } from "@expo/vector-icons";

import i18n from "../i18n";

/** A relationship name ("Wife", "Friend"…) in the user's language. */
function relationshipLabel(type: string): string {
  return String(i18n.t(`person:lifeCircle.types.${type}`));
}

export type ContactRelationshipGroup =
  | "partner"
  | "children"
  | "parents"
  | "siblings"
  | "extended_family"
  | "social"
  | "work"
  | "other";

export type RelationshipOption = {
  type: string;
  label: string;
  reverseType: string;
  reverseLabel: string;
  group: ContactRelationshipGroup;
  icon: keyof typeof Ionicons.glyphMap;
};

export const RELATIONSHIP_GROUP_ORDER: ContactRelationshipGroup[] = [
  "partner",
  "children",
  "parents",
  "siblings",
  "extended_family",
  "social",
  "work",
  "other",
];

export const RELATIONSHIP_GROUP_LABELS: Record<ContactRelationshipGroup, string> =
  {
    get partner() {
      return String(i18n.t("person:lifeCircle.groups.partner"));
    },
    get children() {
      return String(i18n.t("person:lifeCircle.groups.children"));
    },
    get parents() {
      return String(i18n.t("person:lifeCircle.groups.parents"));
    },
    get siblings() {
      return String(i18n.t("person:lifeCircle.groups.siblings"));
    },
    get extended_family() {
      return String(i18n.t("person:lifeCircle.groups.extended_family"));
    },
    get social() {
      return String(i18n.t("person:lifeCircle.groups.social"));
    },
    get work() {
      return String(i18n.t("person:lifeCircle.groups.work"));
    },
    get other() {
      return String(i18n.t("person:lifeCircle.groups.other"));
    },
  };

export const RELATIONSHIP_OPTIONS: RelationshipOption[] = [
  {
    type: "wife",
    get label() {
      return relationshipLabel("wife");
    },
    reverseType: "partner",
    get reverseLabel() {
      return relationshipLabel("partner");
    },
    group: "partner",
    icon: "heart-outline",
  },
  {
    type: "husband",
    get label() {
      return relationshipLabel("husband");
    },
    reverseType: "partner",
    get reverseLabel() {
      return relationshipLabel("partner");
    },
    group: "partner",
    icon: "heart-outline",
  },
  {
    type: "partner",
    get label() {
      return relationshipLabel("partner");
    },
    reverseType: "partner",
    get reverseLabel() {
      return relationshipLabel("partner");
    },
    group: "partner",
    icon: "heart-outline",
  },
  {
    type: "girlfriend",
    get label() {
      return relationshipLabel("girlfriend");
    },
    reverseType: "partner",
    get reverseLabel() {
      return relationshipLabel("partner");
    },
    group: "partner",
    icon: "heart-outline",
  },
  {
    type: "boyfriend",
    get label() {
      return relationshipLabel("boyfriend");
    },
    reverseType: "partner",
    get reverseLabel() {
      return relationshipLabel("partner");
    },
    group: "partner",
    icon: "heart-outline",
  },
  {
    type: "daughter",
    get label() {
      return relationshipLabel("daughter");
    },
    reverseType: "parent",
    get reverseLabel() {
      return relationshipLabel("parent");
    },
    group: "children",
    icon: "flower-outline",
  },
  {
    type: "son",
    get label() {
      return relationshipLabel("son");
    },
    reverseType: "parent",
    get reverseLabel() {
      return relationshipLabel("parent");
    },
    group: "children",
    icon: "happy-outline",
  },
  {
    type: "child",
    get label() {
      return relationshipLabel("child");
    },
    reverseType: "parent",
    get reverseLabel() {
      return relationshipLabel("parent");
    },
    group: "children",
    icon: "happy-outline",
  },
  {
    type: "mother",
    get label() {
      return relationshipLabel("mother");
    },
    reverseType: "child",
    get reverseLabel() {
      return relationshipLabel("child");
    },
    group: "parents",
    icon: "home-outline",
  },
  {
    type: "father",
    get label() {
      return relationshipLabel("father");
    },
    reverseType: "child",
    get reverseLabel() {
      return relationshipLabel("child");
    },
    group: "parents",
    icon: "home-outline",
  },
  {
    type: "parent",
    get label() {
      return relationshipLabel("parent");
    },
    reverseType: "child",
    get reverseLabel() {
      return relationshipLabel("child");
    },
    group: "parents",
    icon: "home-outline",
  },
  {
    type: "sister",
    get label() {
      return relationshipLabel("sister");
    },
    reverseType: "sibling",
    get reverseLabel() {
      return relationshipLabel("sibling");
    },
    group: "siblings",
    icon: "people-outline",
  },
  {
    type: "brother",
    get label() {
      return relationshipLabel("brother");
    },
    reverseType: "sibling",
    get reverseLabel() {
      return relationshipLabel("sibling");
    },
    group: "siblings",
    icon: "people-outline",
  },
  {
    type: "sibling",
    get label() {
      return relationshipLabel("sibling");
    },
    reverseType: "sibling",
    get reverseLabel() {
      return relationshipLabel("sibling");
    },
    group: "siblings",
    icon: "people-outline",
  },
  {
    type: "grandmother",
    get label() {
      return relationshipLabel("grandmother");
    },
    reverseType: "grandchild",
    get reverseLabel() {
      return relationshipLabel("grandchild");
    },
    group: "extended_family",
    icon: "leaf-outline",
  },
  {
    type: "grandfather",
    get label() {
      return relationshipLabel("grandfather");
    },
    reverseType: "grandchild",
    get reverseLabel() {
      return relationshipLabel("grandchild");
    },
    group: "extended_family",
    icon: "leaf-outline",
  },
  {
    type: "cousin",
    get label() {
      return relationshipLabel("cousin");
    },
    reverseType: "cousin",
    get reverseLabel() {
      return relationshipLabel("cousin");
    },
    group: "extended_family",
    icon: "git-network-outline",
  },
  {
    type: "friend",
    get label() {
      return relationshipLabel("friend");
    },
    reverseType: "friend",
    get reverseLabel() {
      return relationshipLabel("friend");
    },
    group: "social",
    icon: "sparkles-outline",
  },
  {
    type: "best_friend",
    get label() {
      return relationshipLabel("best_friend");
    },
    reverseType: "best_friend",
    get reverseLabel() {
      return relationshipLabel("best_friend");
    },
    group: "social",
    icon: "star-outline",
  },
  {
    type: "roommate",
    get label() {
      return relationshipLabel("roommate");
    },
    reverseType: "roommate",
    get reverseLabel() {
      return relationshipLabel("roommate");
    },
    group: "social",
    icon: "bed-outline",
  },
  {
    type: "colleague",
    get label() {
      return relationshipLabel("colleague");
    },
    reverseType: "colleague",
    get reverseLabel() {
      return relationshipLabel("colleague");
    },
    group: "work",
    icon: "briefcase-outline",
  },
  {
    type: "client",
    get label() {
      return relationshipLabel("client");
    },
    reverseType: "professional_contact",
    get reverseLabel() {
      return relationshipLabel("professional_contact");
    },
    group: "work",
    icon: "briefcase-outline",
  },
];

export function getRelationshipOption(type: string) {
  return (
    RELATIONSHIP_OPTIONS.find((option) => option.type === type) ?? {
      type,
      label: humanizeRelationship(type),
      reverseType: "related",
      get reverseLabel() {
        return relationshipLabel("related");
      },
      group: "other" as ContactRelationshipGroup,
      icon: "link-outline" as keyof typeof Ionicons.glyphMap,
    }
  );
}

function humanizeRelationship(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}