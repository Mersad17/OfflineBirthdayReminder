import i18n from "../i18n";
import { AppId } from "../contacts/types";

export enum InteractionType {
  CALL = 1,
  IN_PERSON = 2,
  MESSAGE = 3,
  VIDEO = 4,
  OTHER = 5,
}

export interface CreateInteractionPayload {
  contact_id: AppId;
  happened_at: string;
  duration_minutes: number | null;
  note: string | null;
  type: InteractionType;
}

export type Interaction = {
  id: AppId;
  happened_at: string;
  duration_minutes: number | null;
  note: string | null;
  type: InteractionType;
  type_label?: string;
  created_at: string;
};

export type PaginatedResponse<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export function interactionTypeLabel(type?: number) {
  switch (type) {
    case InteractionType.CALL:
      return i18n.t("shared:interactionTypes.call");
    case InteractionType.IN_PERSON:
      return i18n.t("shared:interactionTypes.inPerson");
    case InteractionType.MESSAGE:
      return i18n.t("shared:interactionTypes.message");
    case InteractionType.VIDEO:
      return i18n.t("shared:interactionTypes.video");
    case InteractionType.OTHER:
    default:
      return i18n.t("shared:interactionTypes.other");
  }
}

export interface UpdateInteractionPayload {
  happened_at: string;
  duration_minutes: number | null;
  note: string | null;
  type: InteractionType;
}