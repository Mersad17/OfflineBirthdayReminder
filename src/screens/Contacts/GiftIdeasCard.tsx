// src/screens/Contacts/GiftIdeasCard.tsx
// "Gift ideas" card on a person's profile: write ideas down whenever they
// come up, then tap one to mark it bought, then given. Open ideas show up in
// birthday reminders shortly before the day (see reminders/notificationSync).
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { haptics, TouchableOpacity } from "../../components/ui";
import { useAppearance } from "../../appearance/AppearanceContext";
import { Gift, GIFT_TEXT_MAX, GiftStatus, nextGiftStatus } from "../../gifts/gifts";
import {
  addGiftIdea,
  deleteGift,
  fetchGiftsForContact,
  setGiftStatus,
} from "../../gifts/repository";

/** Translate a key from person → gifts. */
function tr(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(`person:gifts.${key}`, options));
}

const STATUS_ICON: Record<GiftStatus, keyof typeof Ionicons.glyphMap> = {
  idea: "bulb-outline",
  bought: "bag-check-outline",
  given: "gift",
};

type Props = {
  contactId: string;
  firstName: string;
};

export default function GiftIdeasCard({ contactId, firstName }: Props) {
  useTranslation("person"); // re-render when the language changes
  const isFocused = useIsFocused();
  const { settings } = useAppearance();
  const colors = useMemo(() => makeColors(settings), [settings]);

  const [gifts, setGifts] = useState<Gift[]>([]);
  const [draft, setDraft] = useState("");
  const [showGiven, setShowGiven] = useState(false);

  const load = useCallback(async () => {
    try {
      setGifts(await fetchGiftsForContact(contactId));
    } catch (error) {
      console.log("Load gift ideas failed:", error);
    }
  }, [contactId]);

  useEffect(() => {
    if (isFocused) load();
  }, [isFocused, load]);

  async function add() {
    try {
      const added = await addGiftIdea(contactId, draft);
      if (!added) return;
      haptics.success();
      setDraft("");
      await load();
    } catch (error) {
      console.log("Add gift idea failed:", error);
      Alert.alert(tr("title"), tr("saveFailed"));
    }
  }

  async function advance(gift: Gift) {
    const status = nextGiftStatus(gift.status);
    try {
      await setGiftStatus(gift.id, status);
      if (status === "given") haptics.success();
      else haptics.select();
      await load();
    } catch (error) {
      console.log("Update gift failed:", error);
      Alert.alert(tr("title"), tr("saveFailed"));
    }
  }

  function confirmDelete(gift: Gift) {
    Alert.alert(tr("deleteTitle"), tr("deleteMessage", { gift: gift.text }), [
      { text: tr("cancel"), style: "cancel" },
      {
        text: tr("delete"),
        style: "destructive",
        onPress: async () => {
          try {
            await deleteGift(gift.id);
            haptics.warning();
            await load();
          } catch (error) {
            console.log("Delete gift failed:", error);
            Alert.alert(tr("title"), tr("saveFailed"));
          }
        },
      },
    ]);
  }

  const open = gifts.filter((gift) => gift.status !== "given");
  const given = gifts.filter((gift) => gift.status === "given");
  const visible = showGiven ? [...open, ...given] : open;
  const name = firstName || String(i18n.t("shared:auto.thisPerson"));

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={[styles.headerIcon, { backgroundColor: colors.softPrimary }]}>
          <Ionicons name="gift-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.title, { color: colors.title }]}>{tr("title")}</Text>
          <Text style={[styles.subtitle, { color: colors.text }]}>
            {tr("subtitle", { name })}
          </Text>
        </View>
      </View>

      <View style={[styles.inputRow, { backgroundColor: colors.softCard, borderColor: colors.border }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={tr("placeholder")}
          placeholderTextColor={colors.muted}
          maxLength={GIFT_TEXT_MAX}
          returnKeyType="done"
          onSubmitEditing={add}
          style={[styles.input, { color: colors.title }]}
          accessibilityLabel={tr("placeholder")}
        />
        <TouchableOpacity
          style={[
            styles.addButton,
            { backgroundColor: colors.button, opacity: draft.trim() ? 1 : 0.45 },
          ]}
          onPress={add}
          disabled={!draft.trim()}
          accessibilityLabel={tr("add")}
        >
          <Ionicons name="add" size={18} color={colors.buttonText} />
        </TouchableOpacity>
      </View>

      {visible.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.text }]}>{tr("empty", { name })}</Text>
      ) : (
        <View style={styles.list}>
          {visible.map((gift) => (
            <View
              key={gift.id}
              style={[styles.giftRow, { backgroundColor: colors.softCard, borderColor: colors.border }]}
            >
              <TouchableOpacity
                style={styles.giftMain}
                onPress={() => advance(gift)}
                accessibilityLabel={`${gift.text}, ${tr(`status.${gift.status}`)}`}
                accessibilityHint={tr(`next.${gift.status}`)}
              >
                <View
                  style={[
                    styles.statusIcon,
                    {
                      backgroundColor:
                        gift.status === "idea" ? colors.softPrimary : withOpacity(colors.success, "22"),
                    },
                  ]}
                >
                  <Ionicons
                    name={STATUS_ICON[gift.status]}
                    size={16}
                    color={gift.status === "idea" ? colors.primary : colors.success}
                  />
                </View>
                <View style={styles.giftTextWrap}>
                  <Text
                    style={[
                      styles.giftText,
                      { color: colors.title },
                      gift.status === "given" && styles.giftTextDone,
                    ]}
                    numberOfLines={2}
                  >
                    {gift.text}
                  </Text>
                  <Text style={[styles.giftStatus, { color: colors.muted }]}>
                    {tr(`status.${gift.status}`)} · {tr(`next.${gift.status}`)}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => confirmDelete(gift)}
                accessibilityLabel={tr("deleteLabel", { gift: gift.text })}
              >
                <Ionicons name="trash-outline" size={16} color={colors.muted} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {given.length > 0 ? (
        <TouchableOpacity style={styles.toggleGiven} onPress={() => setShowGiven((value) => !value)}>
          <Text style={[styles.toggleGivenText, { color: colors.primary }]}>
            {showGiven ? tr("hideGiven") : tr("showGiven", { count: given.length })}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function withOpacity(hexColor?: string | null, opacityHex = "22") {
  if (!hexColor || typeof hexColor !== "string") return `#000000${opacityHex}`;
  const normalized = hexColor.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(normalized) ? `${normalized}${opacityHex}` : normalized;
}

function makeColors(settings: any) {
  return {
    card: settings.cardColor,
    title: settings.titleColor,
    text: settings.textColor,
    primary: settings.primaryColor,
    button: settings.buttonColor || settings.primaryColor,
    buttonText: settings.buttonTextColor,
    border: withOpacity(settings.textColor, "16"),
    muted: withOpacity(settings.textColor, "88"),
    softCard: withOpacity(settings.textColor, "08"),
    softPrimary: withOpacity(settings.primaryColor, "16"),
    success: "#7DA56D",
    shadow: settings.themeMode === "dark" ? "#000000" : "#6F3D2E",
  };
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 15,
    marginHorizontal: 14,
    marginTop: 12,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTextWrap: { flex: 1, minWidth: 0 },
  title: { fontSize: 17, fontWeight: "900" },
  subtitle: { fontSize: 12, lineHeight: 17, fontWeight: "700", opacity: 0.74, marginTop: 2 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 5,
    paddingVertical: 5,
    marginTop: 14,
  },
  input: { flex: 1, fontSize: 14, fontWeight: "700", paddingVertical: 6 },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "700",
    opacity: 0.74,
    textAlign: "center",
    marginTop: 12,
  },
  list: { gap: 8, marginTop: 12 },
  giftRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    paddingLeft: 10,
  },
  giftMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  statusIcon: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  giftTextWrap: { flex: 1, minWidth: 0 },
  giftText: { fontSize: 14, fontWeight: "800" },
  giftTextDone: { textDecorationLine: "line-through", opacity: 0.7 },
  giftStatus: { fontSize: 11, fontWeight: "700", marginTop: 2 },
  deleteButton: { padding: 12 },
  toggleGiven: { alignSelf: "center", paddingVertical: 8, paddingHorizontal: 12, marginTop: 4 },
  toggleGivenText: { fontSize: 12, fontWeight: "800" },
});
