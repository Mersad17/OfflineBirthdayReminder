// src/screens/Welcome/WelcomeScreen.tsx
// First-run welcome flow, four short steps:
// 1. hello + language, 2. bring in people, 3. turn on reminders,
// 4. pick who to stay close to and how often.
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { TouchableOpacity } from "../../components/ui";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useTranslation } from "react-i18next";

import { Screen } from "../../components/Screen";
import { haptics, showToast } from "../../components/ui";
import { useAppearance } from "../../appearance/AppearanceContext";
import { useLanguage } from "../../i18n/LanguageContext";
import { SupportedLanguage } from "../../i18n/resources";
import { fetchContacts, updateContact } from "../../contacts/repository";
import { Contact } from "../../contacts/types";
import { enableLocalNotifications } from "../../notifications/api";
import { scheduleCheckInReminderForContact } from "../../reminders/checkInReminderService";
import { markOnboardingDone } from "../../settings/onboarding";

type Props = { navigation: any };

const STEP_COUNT = 4;
const LANGUAGES: { code: SupportedLanguage; name: string }[] = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
  { code: "sq", name: "Shqip" },
];
const RHYTHMS = [7, 14, 30] as const;

export default function WelcomeScreen({ navigation }: Props) {
  const { t } = useTranslation("welcome");
  const { settings } = useAppearance();
  const { activeLanguage, setLanguagePreference } = useLanguage();
  const colors = useMemo(() => makeColors(settings), [settings]);

  const [step, setStep] = useState(0);
  const [people, setPeople] = useState<Contact[]>([]);
  const [remindersOn, setRemindersOn] = useState(false);
  const [askingReminders, setAskingReminders] = useState(false);
  const [close, setClose] = useState<Set<string>>(new Set());
  const [rhythm, setRhythm] = useState<number>(14);
  const [finishing, setFinishing] = useState(false);

  // People may be added in the import / add screens: reload when coming back
  const loadPeople = useCallback(async () => {
    try {
      const response: any = await fetchContacts({ page: 1 });
      setPeople(response?.results ?? []);
    } catch (error) {
      console.log("Welcome load people error", error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadPeople();
    }, [loadPeople])
  );

  function next() {
    haptics.tap();
    setStep((s) => Math.min(s + 1, STEP_COUNT - 1));
  }

  function back() {
    setStep((s) => Math.max(s - 1, 0));
  }

  async function turnOnReminders() {
    if (askingReminders) return;
    setAskingReminders(true);
    try {
      const result = await enableLocalNotifications();
      setRemindersOn(!!result.push_enabled);
      if (result.push_enabled) {
        haptics.success();
        next();
      } else {
        showToast(t("reminders.denied"), "error");
      }
    } catch (error) {
      console.log("Welcome enable reminders error", error);
      showToast(t("reminders.denied"), "error");
    } finally {
      setAskingReminders(false);
    }
  }

  function toggleClose(id: string) {
    haptics.tap();
    setClose((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.has(id)) nextSet.delete(id);
      else nextSet.add(id);
      return nextSet;
    });
  }

  async function finish() {
    if (finishing) return;
    setFinishing(true);

    try {
      const nextTalkAt = toYMD(addDays(new Date(), rhythm));

      for (const person of people) {
        if (!close.has(String(person.id))) continue;
        try {
          await updateContact(person.id as any, {
            is_favorite: true,
            talk_every_days: rhythm,
            talk_next_at: nextTalkAt,
          } as any);
          await scheduleCheckInReminderForContact({
            contactId: person.id as any,
            contactName: fullName(person),
            nextTalkAt,
          });
        } catch (error) {
          // One person failing should not block the rest
          console.log("Welcome save rhythm error", error);
        }
      }

      await markOnboardingDone();
      haptics.success();

      if (navigation.canGoBack()) navigation.goBack();
      else navigation.reset({ index: 0, routes: [{ name: "MainTabs" }] });
    } finally {
      setFinishing(false);
    }
  }

  return (
    <Screen>
      <View style={[styles.page, { backgroundColor: colors.background }]}>
        {/* Top bar: back + progress dots + skip */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={back}
            disabled={step === 0}
            style={[styles.topButton, step === 0 && styles.hidden]}
            accessibilityRole="button"
            accessibilityLabel={t("back")}
          >
            <Ionicons name="chevron-back" size={22} color={colors.title} />
          </TouchableOpacity>

          <View style={styles.dots}>
            {Array.from({ length: STEP_COUNT }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  { backgroundColor: i === step ? colors.primary : colors.border },
                  i === step && styles.dotActive,
                ]}
              />
            ))}
          </View>

          <TouchableOpacity
            onPress={() => void finish()}
            style={styles.topButton}
            accessibilityRole="button"
          >
            <Text style={[styles.skipText, { color: colors.text }]}>{t("skipAll")}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {step === 0 ? (
            <>
              <StepIcon name="heart-outline" colors={colors} />
              <Text style={[styles.title, { color: colors.title }]}>{t("hello.title")}</Text>
              <Text style={[styles.text, { color: colors.text }]}>{t("hello.text")}</Text>

              <Point icon="gift-outline" text={t("hello.point1")} colors={colors} />
              <Point icon="chatbubbles-outline" text={t("hello.point2")} colors={colors} />
              <Point icon="lock-closed-outline" text={t("hello.point3")} colors={colors} />

              <Text style={[styles.label, { color: colors.title }]}>{t("hello.language")}</Text>
              <View style={styles.chips}>
                {LANGUAGES.map((lang) => {
                  const active = activeLanguage === lang.code;
                  return (
                    <TouchableOpacity
                      key={lang.code}
                      onPress={() => void setLanguagePreference(lang.code)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.card,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.chipText, { color: active ? colors.buttonText : colors.title }]}>
                        {lang.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <StepIcon name="people-outline" colors={colors} />
              <Text style={[styles.title, { color: colors.title }]}>{t("people.title")}</Text>
              <Text style={[styles.text, { color: colors.text }]}>{t("people.text")}</Text>

              <BigOption
                icon="phone-portrait-outline"
                title={t("people.import")}
                text={t("people.importText")}
                colors={colors}
                onPress={() => navigation.navigate("WelcomeImport")}
              />
              <BigOption
                icon="person-add-outline"
                title={t("people.add")}
                text={t("people.addText")}
                colors={colors}
                onPress={() => navigation.navigate("GlobalAddContact")}
              />

              {people.length > 0 ? (
                <View style={[styles.note, { backgroundColor: colors.softPrimary }]}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                  <Text style={[styles.noteText, { color: colors.title }]}>
                    {t("people.count", { count: people.length })}
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <StepIcon name="notifications-outline" colors={colors} />
              <Text style={[styles.title, { color: colors.title }]}>{t("reminders.title")}</Text>
              <Text style={[styles.text, { color: colors.text }]}>{t("reminders.text")}</Text>

              {remindersOn ? (
                <View style={[styles.note, { backgroundColor: colors.softPrimary }]}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                  <Text style={[styles.noteText, { color: colors.title }]}>{t("reminders.on")}</Text>
                </View>
              ) : (
                <PrimaryButton
                  label={t("reminders.turnOn")}
                  loading={askingReminders}
                  colors={colors}
                  onPress={() => void turnOnReminders()}
                />
              )}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <StepIcon name="sparkles-outline" colors={colors} />
              <Text style={[styles.title, { color: colors.title }]}>{t("close.title")}</Text>

              {people.length === 0 ? (
                <Text style={[styles.text, { color: colors.text }]}>{t("close.empty")}</Text>
              ) : (
                <>
                  <Text style={[styles.text, { color: colors.text }]}>{t("close.text")}</Text>

                  <Text style={[styles.label, { color: colors.title }]}>{t("close.how")}</Text>
                  <View style={styles.chips}>
                    {RHYTHMS.map((days) => {
                      const active = rhythm === days;
                      return (
                        <TouchableOpacity
                          key={days}
                          onPress={() => setRhythm(days)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.primary : colors.card,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                        >
                          <Text style={[styles.chipText, { color: active ? colors.buttonText : colors.title }]}>
                            {t(`close.every${days}`)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={styles.list}>
                    {people.map((person) => {
                      const id = String(person.id);
                      const picked = close.has(id);
                      return (
                        <TouchableOpacity
                          key={id}
                          onPress={() => toggleClose(id)}
                          style={[
                            styles.personRow,
                            {
                              backgroundColor: colors.card,
                              borderColor: picked ? colors.primary : colors.border,
                            },
                          ]}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: picked }}
                        >
                          <Text style={[styles.personName, { color: colors.title }]} numberOfLines={1}>
                            {fullName(person)}
                          </Text>
                          <Ionicons
                            name={picked ? "checkmark-circle" : "ellipse-outline"}
                            size={24}
                            color={picked ? colors.primary : colors.border}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}
            </>
          ) : null}
        </ScrollView>

        {/* Bottom button */}
        <View style={styles.bottom}>
          {step < STEP_COUNT - 1 ? (
            <PrimaryButton
              label={step === 0 ? t("start") : stepDone(step, people.length, remindersOn) ? t("next") : t("skip")}
              colors={colors}
              onPress={next}
              outline={step > 0 && !stepDone(step, people.length, remindersOn)}
            />
          ) : (
            <PrimaryButton
              label={close.size > 0 ? t("close.finishCount", { count: close.size }) : t("finish")}
              loading={finishing}
              colors={colors}
              onPress={() => void finish()}
            />
          )}
        </View>
      </View>
    </Screen>
  );
}

/* -------------------------------------------------------------------------- */

function stepDone(step: number, peopleCount: number, remindersOn: boolean) {
  if (step === 1) return peopleCount > 0;
  if (step === 2) return remindersOn;
  return true;
}

function StepIcon({ name, colors }: { name: keyof typeof Ionicons.glyphMap; colors: Colors }) {
  return (
    <View style={[styles.stepIcon, { backgroundColor: colors.softPrimary }]}>
      <Ionicons name={name} size={30} color={colors.primary} />
    </View>
  );
}

function Point({ icon, text, colors }: { icon: keyof typeof Ionicons.glyphMap; text: string; colors: Colors }) {
  return (
    <View style={styles.point}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={[styles.pointText, { color: colors.title }]}>{text}</Text>
    </View>
  );
}

function BigOption({
  icon,
  title,
  text,
  colors,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  colors: Colors;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={[styles.option, { backgroundColor: colors.card, borderColor: colors.border }]}
      accessibilityRole="button"
    >
      <View style={[styles.optionIcon, { backgroundColor: colors.softPrimary }]}>
        <Ionicons name={icon} size={22} color={colors.primary} />
      </View>
      <View style={styles.optionTextWrap}>
        <Text style={[styles.optionTitle, { color: colors.title }]}>{title}</Text>
        <Text style={[styles.optionText, { color: colors.text }]}>{text}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.text} />
    </TouchableOpacity>
  );
}

function PrimaryButton({
  label,
  colors,
  onPress,
  loading,
  outline,
}: {
  label: string;
  colors: Colors;
  onPress: () => void;
  loading?: boolean;
  outline?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={loading}
      activeOpacity={0.85}
      style={[
        styles.primary,
        outline
          ? { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.border }
          : { backgroundColor: colors.button },
      ]}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color={outline ? colors.primary : colors.buttonText} />
      ) : (
        <Text style={[styles.primaryText, { color: outline ? colors.title : colors.buttonText }]}>
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

/* -------------------------------------------------------------------------- */

type Colors = ReturnType<typeof makeColors>;

function makeColors(settings: any) {
  const primary = settings.primaryColor ?? "#6651E5";
  return {
    background: settings.backgroundColor ?? "#F8F4FF",
    card: settings.cardColor ?? "#FFFFFF",
    title: settings.titleColor ?? "#10162F",
    text: settings.textColor ?? "#5F6680",
    primary,
    button: settings.buttonColor || primary,
    buttonText: settings.buttonTextColor ?? "#FFFFFF",
    border: withOpacity(settings.textColor ?? "#10162F", "22"),
    softPrimary: withOpacity(primary, "16"),
  };
}

function withOpacity(hexColor?: string | null, opacityHex = "22") {
  if (!hexColor || !hexColor.startsWith("#")) return `#000000${opacityHex}`;
  const normalized = hexColor.length === 4
    ? `#${hexColor[1]}${hexColor[1]}${hexColor[2]}${hexColor[2]}${hexColor[3]}${hexColor[3]}`
    : hexColor.slice(0, 7);
  return `${normalized}${opacityHex}`;
}

function fullName(person: Contact) {
  return `${person.first_name || ""} ${person.last_name || ""}`.trim();
}

function addDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function toYMD(date: Date) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingTop: 8,
    height: 52,
  },
  topButton: { minWidth: 44, height: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  hidden: { opacity: 0 },
  skipText: { fontSize: 14, fontWeight: "700" },
  dots: { flexDirection: "row", gap: 6, alignItems: "center" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotActive: { width: 22 },
  content: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24 },
  stepIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  title: { fontSize: 28, fontWeight: "900", marginBottom: 10 },
  text: { fontSize: 16, lineHeight: 23, fontWeight: "500", marginBottom: 20 },
  label: { fontSize: 15, fontWeight: "800", marginTop: 12, marginBottom: 10 },
  point: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  pointText: { flex: 1, fontSize: 15, fontWeight: "600", lineHeight: 21 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, borderWidth: 1 },
  chipText: { fontSize: 14, fontWeight: "800" },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 10,
  },
  optionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  optionTextWrap: { flex: 1 },
  optionTitle: { fontSize: 16, fontWeight: "800" },
  optionText: { fontSize: 13, fontWeight: "500", marginTop: 2, lineHeight: 18 },
  note: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 14, marginTop: 8 },
  noteText: { flex: 1, fontSize: 14, fontWeight: "700" },
  list: { gap: 8, marginTop: 8 },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  personName: { flex: 1, fontSize: 15, fontWeight: "700", marginRight: 12 },
  bottom: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8 },
  primary: { height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" },
  primaryText: { fontSize: 16, fontWeight: "900" },
});
