// src/screens/Settings/SettingsScreen.tsx
import { useTranslation } from "react-i18next";
import React, { useMemo } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { showToast, TouchableOpacity } from "../../components/ui";
import { exportBirthdayCalendar } from "../../calendarExport/exportCalendar";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import { SettingsStackParamsList } from "../../navigation/SettingsStack";
import { useAppearance } from "../../appearance/AppearanceContext";
import { Screen } from "../../components/Screen";
import { clearDummyData, seedDummyData } from "../../dev/dummyDataSeeder";
import { setAdvancedMode, useAdvancedMode } from "../../settings/advancedMode";
import { lastBackupLabel, useBackupStatus } from "../../settings/backupStatus";
import { getAppLink } from "../../config/links";

type Props = NativeStackScreenProps<SettingsStackParamsList, "SettingsHome">;

type SettingsColors = {
  background: string;
  card: string;
  title: string;
  text: string;
  primary: string;
  button: string;
  buttonText: string;
  border: string;
  muted: string;
  softCard: string;
  softPrimary: string;
  danger: string;
  warning: string;
  success: string;
  purple: string;
  blue: string;
  shadow: string;
};

type SettingsRowProps = {
  icon?: keyof typeof Ionicons.glyphMap;
  customIcon?: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: string;
  onPress: () => void;
  colors: SettingsColors;
};

export default function SettingsScreen({ navigation }: Props) {
  const { t } = useTranslation("settings");

  async function exportCalendar() {
    try {
      const result = await exportBirthdayCalendar();
      if (result.status === "empty") {
        showToast(t("calendarExport.empty"), "info");
      }
    } catch (error) {
      console.log("Calendar export failed:", error);
      showToast(t("calendarExport.failed"), "error");
    }
  }
  const backupStatus = useBackupStatus();
  const { settings } = useAppearance();
  const colors = useMemo(() => makeSettingsColors(settings), [settings]);
  const advancedMode = useAdvancedMode();

  React.useEffect(() => {
    navigation.setOptions?.({
      headerShown: false,
    });
  }, [navigation]);
  async function handleSeedDummyData() {
    Alert.alert(
      "Seed dummy data",
      "This will delete previous dummy data and create 120 test contacts with memories, reminders, events, albums, and relationships.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Seed data",
          style: "default",
          onPress: async () => {
            try {
              const result = await seedDummyData({
                contactCount: 120,
                resetExistingDummyData: true,
              });

              Alert.alert(
                "Dummy data created",
                `${result.contacts} contacts\n${result.memories} memories\n${result.events} events\n${result.reminders} reminders\n${result.interactions} interactions\n${result.photos} photos\n${result.relationships} relationships`
              );
            } catch (error) {
              console.log("Seed dummy data error", error);

              Alert.alert(
                "Error",
                "Could not seed dummy data. Check the console logs."
              );
            }
          },
        },
      ]
    );
  }

  async function handleClearDummyData() {
    Alert.alert(
      "Clear dummy data",
      "This will remove only rows with dummy_ IDs. Your real manually-created data should stay untouched.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            try {
              await clearDummyData();

              Alert.alert("Dummy data cleared");
            } catch (error) {
              console.log("Clear dummy data error", error);

              Alert.alert(
                "Error",
                "Could not clear dummy data. Check the console logs."
              );
            }
          },
        },
      ]
    );
  }
  return (
    <Screen>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          <Text style={[styles.plainTitle, { color: colors.title }]}>
            {t("main.title")}
          </Text>

          <SettingsSection title={t("main.people")} icon="people-outline" colors={colors}>
            <SettingsRow
              icon="download-outline"
              title={t("main.import")}
              subtitle={t("main.importSub")}
              onPress={() => navigation.navigate("ImportContacts")}
              colors={colors}
            />
            <SettingsRow
              icon="pricetags-outline"
              title={t("main.groups")}
              subtitle={t("main.groupsSub")}
              onPress={() => navigation.navigate("ManageGroupsTags")}
              colors={colors}
            />
          </SettingsSection>

          <SettingsSection title={t("main.reminders")} icon="notifications-outline" colors={colors}>
            <SettingsRow
              icon="notifications-outline"
              title={t("main.notifications")}
              subtitle={t("main.notificationsSub")}
              onPress={() => navigation.navigate("Notifications")}
              colors={colors}
            />
            <SettingsRow
              icon="gift-outline"
              title={t("main.birthdayReminders")}
              subtitle={t("main.birthdayRemindersSub")}
              onPress={() => navigation.navigate("DefaultReminders")}
              colors={colors}
            />
          </SettingsSection>

          <SettingsSection title={t("main.look")} icon="color-palette-outline" colors={colors}>
            <SettingsRow
              icon="color-palette-outline"
              title={t("main.theme")}
              subtitle={t("main.themeSub")}
              onPress={() => navigation.navigate("Appearance")}
              colors={colors}
            />
            <SettingsRow
              icon="language-outline"
              title={t("main.language")}
              subtitle={t("main.languageSub")}
              onPress={() => navigation.navigate("Language")}
              colors={colors}
            />
          </SettingsSection>

          <SettingsSection title={t("main.data")} icon="shield-checkmark-outline" colors={colors}>
            <SettingsRow
              icon="cloud-upload-outline"
              title={t("main.backup")}
              subtitle={backupStatus.loaded ? lastBackupLabel(backupStatus) : t("main.backupSub")}
              onPress={() => navigation.navigate("Backup")}
              colors={colors}
            />
            <SettingsRow
              icon="calendar-outline"
              title={t("calendarExport.row")}
              subtitle={t("calendarExport.rowSub")}
              onPress={exportCalendar}
              colors={colors}
            />
            <SettingsRow
              icon="phone-portrait-outline"
              title={t("main.privacy")}
              subtitle={t("main.privacySub")}
              badge={t("main.privateBadge")}
              onPress={() => navigation.navigate("LocalFirst")}
              colors={colors}
            />
          </SettingsSection>

          <SettingsSection title={t("main.help")} icon="help-buoy-outline" colors={colors}>
            {getAppLink("bugReportUrl") ? (
            <SettingsRow
              customIcon={
                <MaterialCommunityIcons
                  name="bug-outline"
                  size={20}
                  color={colors.primary}
                />
              }
              title={t("main.report")}
              subtitle={t("main.reportSub")}
              onPress={() => navigation.navigate("ReportBug")}
              colors={colors}
            />
            ) : null}
            {getAppLink("feedbackUrl") ? (
            <SettingsRow
              icon="chatbubble-ellipses-outline"
              title={t("main.feedback")}
              subtitle={t("main.feedbackSub")}
              onPress={() => navigation.navigate("Feedback")}
              colors={colors}
            />
            ) : null}
            <SettingsRow
              icon="diamond-outline"
              title={t("main.plan")}
              subtitle={t("main.planSub")}
              badge={t("main.betaBadge")}
              onPress={() => navigation.navigate("PlanAccess")}
              colors={colors}
            />
            <SettingsRow
              icon="sparkles-outline"
              title={t("main.welcome")}
              subtitle={t("main.welcomeSub")}
              onPress={() => (navigation as any).getParent?.()?.getParent?.()?.navigate("Welcome")}
              colors={colors}
            />
            <SettingsRow
              icon="information-circle-outline"
              title={t("main.about")}
              subtitle={t("main.aboutSub")}
              onPress={() => navigation.navigate("AppInfo")}
              colors={colors}
            />
          </SettingsSection>

          <SettingsSection title={t("main.advanced")} icon="options-outline" colors={colors}>
            <SettingsRow
              icon="options-outline"
              title={t("main.advancedFeatures")}
              subtitle={
                advancedMode
                  ? t("main.advancedHide")
                  : t("main.advancedShow")
              }
              badge={advancedMode ? t("main.on") : t("main.off")}
              onPress={() => void setAdvancedMode(!advancedMode)}
              colors={colors}
            />

            {/* Test data tools: only in development builds with Advanced on */}
            {process.env.NODE_ENV !== "production" && advancedMode ? (
              <>
                <SettingsRow
                  icon="flask-outline"
                  title="Fill with dummy data"
                  subtitle="Create 120 test contacts"
                  badge="Dev"
                  onPress={handleSeedDummyData}
                  colors={colors}
                />
                <SettingsRow
                  icon="trash-outline"
                  title="Clear dummy data"
                  subtitle="Remove only generated test data"
                  onPress={handleClearDummyData}
                  colors={colors}
                />
              </>
            ) : null}
          </SettingsSection>
        </ScrollView>
      </View>
    </Screen>
  );
}

function SettingsSection({
  title,
  icon,
  colors,
  children,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  colors: SettingsColors;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View
          style={[
            styles.sectionIcon,
            { backgroundColor: colors.softPrimary },
          ]}
        >
          <Ionicons name={icon} size={14} color={colors.primary} />
        </View>

        <Text style={[styles.sectionTitle, { color: colors.title }]}>
          {title}
        </Text>
      </View>

      <View
        style={[
          styles.sectionCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            shadowColor: colors.shadow,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

function SettingsRow({
  icon,
  customIcon,
  title,
  subtitle,
  badge,
  onPress,
  colors,
}: SettingsRowProps) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.82}
    >
      <View style={styles.rowLeft}>
        <View
          style={[
            styles.iconBox,
            { backgroundColor: colors.softPrimary },
          ]}
        >
          {customIcon ? (
            customIcon
          ) : (
            <Ionicons
              name={icon || "ellipse-outline"}
              size={20}
              color={colors.primary}
            />
          )}
        </View>

        <View style={styles.rowTextBox}>
          <View style={styles.rowTitleLine}>
            <Text
              style={[styles.rowTitle, { color: colors.title }]}
              numberOfLines={1}
            >
              {title}
            </Text>

            {badge ? (
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: withOpacity(colors.success, "16"),
                    borderColor: withOpacity(colors.success, "35"),
                  },
                ]}
              >
                <Text style={[styles.badgeText, { color: colors.success }]}>
                  {badge}
                </Text>
              </View>
            ) : null}
          </View>

          {subtitle ? (
            <Text
              style={[styles.rowSubtitle, { color: colors.text }]}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      <View
        style={[
          styles.chevronCircle,
          { backgroundColor: colors.softCard },
        ]}
      >
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </View>
    </TouchableOpacity>
  );
}

/* helpers */

function makeSettingsColors(settings: any): SettingsColors {
  return {
    background: settings.backgroundColor,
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
    danger: "#EE6A5E",
    warning: "#EBA55B",
    success: "#7DA56D",
    purple: "#8A6BD8",
    blue: "#4D82D8",
    shadow: settings.themeMode === "dark" ? "#000000" : "#6F3D2E",
  };
}

function withOpacity(hexColor?: string | null, opacityHex = "22") {
  if (!hexColor || typeof hexColor !== "string") {
    return `#000000${opacityHex}`;
  }

  const normalized = hexColor.trim();

  if (/^#[0-9A-Fa-f]{6}$/.test(normalized)) {
    return `${normalized}${opacityHex}`;
  }

  return normalized;
}

/* styles */

const styles = StyleSheet.create({
  plainTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "900",
    letterSpacing: -0.4,
    marginBottom: 18,
  },

  root: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 14,
    paddingTop: 38,
    paddingBottom: 34,
  },

  compactHeader: {
    minHeight: 122,
    borderRadius: 28,
    padding: 16,
    marginBottom: 12,
    overflow: "hidden",
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },

  headerGlowOne: {
    position: "absolute",
    top: -60,
    right: -40,
    width: 145,
    height: 145,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.16)",
  },

  headerGlowTwo: {
    position: "absolute",
    bottom: -75,
    left: -55,
    width: 160,
    height: 160,
    borderRadius: 86,
    backgroundColor: "rgba(255,255,255,0.10)",
  },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },

  headerIconBubble: {
    width: 54,
    height: 54,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },

  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },

  headerEyebrow: {
    color: "rgba(255,255,255,0.66)",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1,
  },

  headerTitle: {
    color: "#FFFFFF",
    fontSize: 28,
    lineHeight: 33,
    fontWeight: "900",
    marginTop: 3,
  },

  headerSubtitle: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
    marginTop: 2,
  },

  section: {
    marginTop: 12,
  },

  sectionHeader: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
    paddingHorizontal: 2,
  },

  sectionIcon: {
    width: 28,
    height: 28,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  sectionTitle: {
    fontSize: 13,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },

  sectionCard: {
    borderRadius: 26,
    borderWidth: 1,
    paddingVertical: 4,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  row: {
    minHeight: 72,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },

  rowLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },

  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },

  rowTextBox: {
    flex: 1,
    minWidth: 0,
  },

  rowTitleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  rowTitle: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "900",
  },

  rowSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
    opacity: 0.72,
    marginTop: 2,
  },

  badge: {
    minHeight: 22,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
  },

  badgeText: {
    fontSize: 10,
    fontWeight: "900",
  },

  chevronCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
});