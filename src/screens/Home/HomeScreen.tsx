// src/screens/Home/HomeScreen.tsx
// Home answers one question: who should I reach out to?
// - This week   — weekly goal and streak (home/engagement.ts)
// 1. Reach out  — people you haven't talked to in a while
// 2. Today      — birthdays and dates happening today
// - On this day — talks and notes from this day in earlier years
// 3. Coming up  — dates in the next 30 days, with ages and milestones
import i18n from "../../i18n";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  RefreshControl,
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
import {
  celebrate,
  FadeIn,
  haptics,
  PressableScale,
  showToast,
  useReducedMotion,
} from "../../components/ui";
import { useAppearance } from "../../appearance/AppearanceContext";
import { useAccess } from "../../access/AccessContext";
import { getPlanLabel, getRemainingContacts } from "../../access/plans";
import { AppId } from "../../contacts/types";
import { EventTypeValue, EVENT_TYPE_META, HomeEventDTO } from "../../events/types";
import { fetchHomeSummary } from "../../events/repository";
import { createInteraction } from "../../interactions/repository";
import { InteractionType } from "../../interactions/types";
import { fetchReachOutList, ReachOutItem } from "../../home/reachOut";
import { isMilestone, WeeklyProgress } from "../../home/engagement";
import {
  fetchOnThisDay,
  fetchWeeklyProgress,
  OnThisDayItem,
} from "../../home/engagementRepository";
import {
  BackupStatus,
  daysSinceBackup,
  shouldRemindBackup,
  snoozeBackupReminder,
  useBackupStatus,
} from "../../settings/backupStatus";

type Props = {
  navigation: any;
};

type DateItem = {
  id: AppId;
  contactId: AppId;
  name: string;
  type: EventTypeValue;
  dateLabel: string;
  daysUntil: number;
  years: number | null;
};

type HomeColors = ReturnType<typeof makeHomeColors>;

const REACH_OUT_LIMIT = 5;
const UPCOMING_LIMIT = 5;
const UPCOMING_WINDOW_DAYS = 30;
const STALE_AFTER_MS = 30_000;

export default function HomeScreen({ navigation }: Props) {
  const { settings } = useAppearance();
  const { access } = useAccess();
  const { t } = useTranslation("home");
  const backupStatus = useBackupStatus();

  const colors = useMemo(() => makeHomeColors(settings), [settings]);

  const [reachOut, setReachOut] = useState<ReachOutItem[]>([]);
  const [todayItems, setTodayItems] = useState<DateItem[]>([]);
  const [upcoming, setUpcoming] = useState<DateItem[]>([]);
  const [totalContacts, setTotalContacts] = useState(0);
  const [progress, setProgress] = useState<WeeklyProgress | null>(null);
  const [onThisDay, setOnThisDay] = useState<OnThisDayItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAllReachOut, setShowAllReachOut] = useState(false);
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [savingId, setSavingId] = useState<AppId | null>(null);

  const loadingRef = useRef(false);
  const lastLoadedAtRef = useRef<number | null>(null);

  const loadHome = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;

    try {
      // The extras must never keep Home from loading
      const [summary, reachOutList, weekly, memories] = await Promise.all([
        fetchHomeSummary(),
        fetchReachOutList(),
        fetchWeeklyProgress().catch(() => null),
        fetchOnThisDay().catch(() => [] as OnThisDayItem[]),
      ]);

      const toItem = (dto: HomeEventDTO) => mapDateItem(dto, t);

      setReachOut(reachOutList);
      setTodayItems((summary.today ?? []).map(toItem));
      setUpcoming(
        (summary.upcoming ?? [])
          .map(toItem)
          .filter(
            (item) =>
              item.daysUntil > 0 && item.daysUntil <= UPCOMING_WINDOW_DAYS
          )
          .sort((a, b) => a.daysUntil - b.daysUntil)
      );
      setTotalContacts(summary.meta?.total_contacts ?? 0);
      setProgress(weekly);
      setOnThisDay(memories);

      lastLoadedAtRef.current = Date.now();
    } catch (error) {
      console.log("Home load error", error);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      const last = lastLoadedAtRef.current;

      if (!last || Date.now() - last > STALE_AFTER_MS) {
        void loadHome();
      } else {
        // Cheap: keeps the weekly card right after a talk logged elsewhere
        fetchWeeklyProgress().then(setProgress).catch(() => {});
      }
    }, [loadHome])
  );

  async function onRefresh() {
    haptics.tap();
    if (refreshing) return;
    setRefreshing(true);

    try {
      await loadHome();
    } finally {
      setRefreshing(false);
    }
  }

  function openContact(contactId: AppId, name: string) {
    navigation.navigate("ContactDetail", { contactId, contactName: name });
  }

  async function markTalked(item: ReachOutItem) {
    if (savingId) return;

    setSavingId(item.contactId);
    haptics.tap();

    try {
      await createInteraction({
        contact_id: item.contactId,
        happened_at: new Date().toISOString(),
        duration_minutes: null,
        note: null,
        type: InteractionType.OTHER,
      });

      celebrate();

      const before = progress;
      const after = await fetchWeeklyProgress().catch(() => null);
      if (after) setProgress(after);

      const goalJustReached =
        !!before && !!after &&
        before.peopleThisWeek < before.goal &&
        after.peopleThisWeek >= after.goal;

      showToast(
        goalJustReached
          ? t("weekly.goalToast")
          : t("reachOut.saved", { name: firstName(item.name) })
      );

      // Take them off the list right away, then refresh in the background.
      setReachOut((list) =>
        list.filter((entry) => entry.contactId !== item.contactId)
      );
      void loadHome();
    } catch (error) {
      console.log("Mark talked error", error);
      showToast(t("reachOut.saveError"), "error");
    } finally {
      setSavingId(null);
    }
  }

  if (loading) {
    return (
      <Screen>
        <View style={[styles.loading, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </Screen>
    );
  }

  const visibleReachOut = showAllReachOut
    ? reachOut
    : reachOut.slice(0, REACH_OUT_LIMIT);

  const visibleUpcoming = showAllUpcoming
    ? upcoming
    : upcoming.slice(0, UPCOMING_LIMIT);

  const showPlanCard = shouldShowPlanCard(access, totalContacts);
  const showBackupReminder = shouldRemindBackup(backupStatus, totalContacts);

  function openBackup() {
    // Backup lives in the Settings tab; going back returns to Settings
    (navigation as any).getParent?.()?.navigate("Settings", {
      screen: "Backup",
      initial: false,
    });
  }

  return (
    <Screen>
      <View style={[styles.page, { backgroundColor: colors.background }]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.container}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
        >
          {/* Header */}
          <FadeIn style={styles.header}>
            <Text style={[styles.hello, { color: colors.title }]}>
              {t("header.hello")}
            </Text>
            <Text style={[styles.headerSubtitle, { color: colors.text }]}>
              {formatToday()} · {t("header.subtitle")}
            </Text>
          </FadeIn>

          {/* Backup reminder: all data lives only on this phone */}
          {showBackupReminder ? (
            <FadeIn delay={40}>
              <BackupReminderCard
                status={backupStatus}
                colors={colors}
                t={t}
                onBackup={openBackup}
                onLater={() => void snoozeBackupReminder()}
              />
            </FadeIn>
          ) : null}

          {/* This week: goal and streak */}
          {progress && totalContacts > 0 ? (
            <FadeIn delay={80}>
              <WeeklyCard progress={progress} colors={colors} t={t} />
            </FadeIn>
          ) : null}

          {/* 1. Reach out */}
          <FadeIn delay={120}>
          <Section title={t("reachOut.title")} count={reachOut.length} colors={colors}>
            {reachOut.length === 0 ? (
              <EmptyCard
                icon="checkmark-circle-outline"
                title={t("reachOut.emptyTitle")}
                text={t("reachOut.emptyText")}
                colors={colors}
              />
            ) : (
              <>
                {visibleReachOut.map((item) => (
                  <ReachOutRow
                    key={String(item.contactId)}
                    item={item}
                    colors={colors}
                    t={t}
                    saving={savingId === item.contactId}
                    onOpen={() => openContact(item.contactId, item.name)}
                    onTalked={() => void markTalked(item)}
                  />
                ))}

                {reachOut.length > REACH_OUT_LIMIT ? (
                  <ShowMoreButton
                    label={
                      showAllReachOut
                        ? t("upcoming.showLess")
                        : t("upcoming.showMore")
                    }
                    colors={colors}
                    onPress={() => setShowAllReachOut((v) => !v)}
                  />
                ) : null}
              </>
            )}
          </Section>
          </FadeIn>

          {/* 2. Today (only when something is happening) */}
          {todayItems.length > 0 ? (
            <FadeIn delay={160}>
            <Section title={t("today.title")} count={todayItems.length} colors={colors}>
              {todayItems.map((item) => (
                <DateRow
                  key={String(item.id)}
                  item={item}
                  colors={colors}
                  t={t}
                  onPress={() => openContact(item.contactId, item.name)}
                />
              ))}
            </Section>
            </FadeIn>
          ) : null}

          {/* On this day (only when there is something to remember) */}
          {onThisDay.length > 0 ? (
            <FadeIn delay={200}>
              <Section title={t("onThisDay.title")} count={0} colors={colors}>
                {onThisDay.map((item) => (
                  <OnThisDayRow
                    key={item.key}
                    item={item}
                    colors={colors}
                    t={t}
                    onPress={() => openContact(item.contactId, item.name)}
                  />
                ))}
              </Section>
            </FadeIn>
          ) : null}

          {/* 3. Coming up */}
          <FadeIn delay={240}>
          <Section title={t("upcoming.title")} count={upcoming.length} colors={colors}>
            {upcoming.length === 0 ? (
              <EmptyCard
                icon="calendar-clear-outline"
                title={t("upcoming.emptyTitle")}
                text={t("upcoming.emptyText")}
                colors={colors}
              />
            ) : (
              <>
                {visibleUpcoming.map((item) => (
                  <DateRow
                    key={String(item.id)}
                    item={item}
                    colors={colors}
                    t={t}
                    onPress={() => openContact(item.contactId, item.name)}
                  />
                ))}

                {upcoming.length > UPCOMING_LIMIT ? (
                  <ShowMoreButton
                    label={
                      showAllUpcoming
                        ? t("upcoming.showLess")
                        : t("upcoming.showMore")
                    }
                    colors={colors}
                    onPress={() => setShowAllUpcoming((v) => !v)}
                  />
                ) : null}
              </>
            )}
          </Section>
          </FadeIn>

          {showPlanCard ? (
            <PlanCard
              access={access}
              totalContacts={totalContacts}
              colors={colors}
              onPress={() => navigation.navigate("PlanAccess")}
            />
          ) : null}
        </ScrollView>
      </View>
    </Screen>
  );
}

/* -------------------------------------------------------------------------- */
/* Pieces                                                                     */
/* -------------------------------------------------------------------------- */

function Section({
  title,
  count,
  colors,
  children,
}: {
  title: string;
  count: number;
  colors: HomeColors;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.title }]}>{title}</Text>
        {count > 0 ? (
          <View style={[styles.countPill, { backgroundColor: colors.softPrimary }]}>
            <Text style={[styles.countText, { color: colors.primary }]}>{count}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function ReachOutRow({
  item,
  colors,
  t,
  saving,
  onOpen,
  onTalked,
}: {
  item: ReachOutItem;
  colors: HomeColors;
  t: any;
  saving: boolean;
  onOpen: () => void;
  onTalked: () => void;
}) {
  return (
    <PressableScale
      style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={onOpen}
      scaleTo={0.98}
      accessibilityLabel={item.name}
    >
      <Avatar name={item.name} colors={colors} />

      <View style={styles.rowText}>
        <Text style={[styles.rowName, { color: colors.title }]} numberOfLines={1}>
          {item.name || t("event.unknownContact")}
        </Text>
        <Text style={[styles.rowSub, { color: colors.text }]} numberOfLines={1}>
          {reachOutLabel(item, t)}
        </Text>
      </View>

      <PressableScale
        style={[styles.talkedButton, { backgroundColor: colors.button }]}
        onPress={onTalked}
        disabled={saving}
        scaleTo={0.92}
        hitSlop={8}
        accessibilityLabel={`${t("reachOut.talked")}: ${item.name}`}
      >
        {saving ? (
          <ActivityIndicator size="small" color={colors.buttonText} />
        ) : (
          <>
            <Ionicons name="checkmark" size={16} color={colors.buttonText} />
            <Text style={[styles.talkedText, { color: colors.buttonText }]}>
              {t("reachOut.talked")}
            </Text>
          </>
        )}
      </PressableScale>
    </PressableScale>
  );
}

function DateRow({
  item,
  colors,
  t,
  onPress,
}: {
  item: DateItem;
  colors: HomeColors;
  t: any;
  onPress: () => void;
}) {
  const meta = EVENT_TYPE_META[item.type] ?? { icon: "✨", label: String(i18n.t("shared:eventTypes.fallback")) };
  const isToday = item.daysUntil === 0;
  const accent = isToday ? colors.warning : colors.primary;
  const milestone = isMilestone(item.type, item.years);
  const yearsText = yearsLabel(item, t);

  return (
    <PressableScale
      style={[
        styles.row,
        {
          backgroundColor: colors.card,
          borderColor: milestone ? withOpacity(colors.warning, "88") : colors.border,
        },
      ]}
      onPress={onPress}
      scaleTo={0.98}
      accessibilityLabel={[item.name, meta.label, yearsText, item.dateLabel].filter(Boolean).join(", ")}
    >
      <View style={[styles.emojiBubble, { backgroundColor: withOpacity(accent, "18") }]}>
        <Text style={styles.emoji}>{meta.icon}</Text>
      </View>

      <View style={styles.rowText}>
        <Text style={[styles.rowName, { color: colors.title }]} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={[styles.rowSub, { color: colors.text }]} numberOfLines={1}>
          {meta.label}
          {yearsText ? (
            <Text style={milestone ? [styles.milestoneText, { color: colors.warning }] : null}>
              {" · "}
              {milestone ? "★ " : ""}
              {yearsText}
            </Text>
          ) : null}
          {" · "}
          {item.dateLabel}
        </Text>
      </View>

      <View style={[styles.whenPill, { backgroundColor: withOpacity(accent, "16") }]}>
        <Text style={[styles.whenText, { color: accent }]}>
          {relativeLabel(item.daysUntil, t)}
        </Text>
      </View>
    </PressableScale>
  );
}

function WeeklyCard({
  progress,
  colors,
  t,
}: {
  progress: WeeklyProgress;
  colors: HomeColors;
  t: any;
}) {
  const { peopleThisWeek, goal, streakWeeks, streakAtRisk } = progress;
  const reached = peopleThisWeek >= goal;

  const streakText =
    streakWeeks === 0
      ? t("weekly.streakStart")
      : streakAtRisk
      ? t("weekly.streakAtRisk", { count: streakWeeks })
      : t("weekly.streak", { count: streakWeeks });

  return (
    <View
      style={[
        styles.weeklyCard,
        {
          backgroundColor: colors.card,
          borderColor: reached ? withOpacity(colors.success, "66") : colors.border,
        },
      ]}
      accessible
      accessibilityLabel={`${t("weekly.title")}. ${t("weekly.progress", {
        count: peopleThisWeek,
        goal,
      })}. ${streakText}`}
    >
      <View style={styles.weeklyTop}>
        <View
          style={[
            styles.emojiBubble,
            { backgroundColor: withOpacity(reached ? colors.success : colors.warning, "1F") },
          ]}
        >
          <Text style={styles.emoji}>{reached ? "🎉" : "🔥"}</Text>
        </View>

        <View style={styles.rowText}>
          <Text style={[styles.rowName, { color: colors.title }]}>
            {reached ? t("weekly.reachedTitle") : t("weekly.title")}
          </Text>
          <Text style={[styles.rowSub, { color: colors.text }]}>
            {t("weekly.progress", { count: peopleThisWeek, goal })}
          </Text>
        </View>

        <View style={styles.goalDots}>
          {Array.from({ length: goal }, (_, index) => (
            <GoalDot
              key={index}
              filled={index < peopleThisWeek}
              color={reached ? colors.success : colors.primary}
              emptyColor={colors.border}
            />
          ))}
        </View>
      </View>

      <Text
        style={[
          styles.streakText,
          { color: streakAtRisk ? colors.warning : colors.text },
        ]}
      >
        {streakText}
      </Text>
    </View>
  );
}

/** One step of the weekly goal; pops when it fills. */
function GoalDot({
  filled,
  color,
  emptyColor,
}: {
  filled: boolean;
  color: string;
  emptyColor: string;
}) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const wasFilled = useRef(filled);

  useEffect(() => {
    if (filled && !wasFilled.current && !reduced) {
      scale.setValue(0.4);
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 12,
        bounciness: 14,
      }).start();
    }
    wasFilled.current = filled;
  }, [filled, reduced, scale]);

  return (
    <Animated.View
      style={[
        styles.goalDot,
        filled
          ? { backgroundColor: color, borderColor: color }
          : { backgroundColor: "transparent", borderColor: emptyColor },
        { transform: [{ scale }] },
      ]}
    >
      {filled ? <Ionicons name="checkmark" size={12} color="#FFFFFF" /> : null}
    </Animated.View>
  );
}

function OnThisDayRow({
  item,
  colors,
  t,
  onPress,
}: {
  item: OnThisDayItem;
  colors: HomeColors;
  t: any;
  onPress: () => void;
}) {
  const title =
    item.kind === "talk"
      ? t("onThisDay.talked", { count: item.yearsAgo, name: firstName(item.name) })
      : t("onThisDay.wrote", { count: item.yearsAgo, name: firstName(item.name) });

  return (
    <PressableScale
      style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={onPress}
      scaleTo={0.98}
      accessibilityLabel={item.text ? `${title}. ${item.text}` : title}
    >
      <View style={[styles.emojiBubble, { backgroundColor: colors.softPrimary }]}>
        <Ionicons
          name={item.kind === "talk" ? "chatbubbles-outline" : "document-text-outline"}
          size={19}
          color={colors.primary}
        />
      </View>

      <View style={styles.rowText}>
        <Text style={[styles.rowName, { color: colors.title }]} numberOfLines={2}>
          {title}
        </Text>
        {item.text ? (
          <Text style={[styles.rowSub, { color: colors.text }]} numberOfLines={2}>
            “{item.text}”
          </Text>
        ) : null}
      </View>

      <Ionicons name="chevron-forward" size={17} color={colors.text} />
    </PressableScale>
  );
}

function Avatar({ name, colors }: { name: string; colors: HomeColors }) {
  return (
    <View style={[styles.avatar, { backgroundColor: colors.softPrimary }]}>
      <Text style={[styles.avatarText, { color: colors.primary }]}>
        {getInitials(name)}
      </Text>
    </View>
  );
}

function EmptyCard({
  icon,
  title,
  text,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  colors: HomeColors;
}) {
  return (
    <View style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Ionicons name={icon} size={22} color={colors.primary} />
      <View style={styles.rowText}>
        <Text style={[styles.rowName, { color: colors.title }]}>{title}</Text>
        <Text style={[styles.emptyText, { color: colors.text }]}>{text}</Text>
      </View>
    </View>
  );
}

function ShowMoreButton({
  label,
  colors,
  onPress,
}: {
  label: string;
  colors: HomeColors;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.showMore} onPress={onPress} activeOpacity={0.7}>
      <Text style={[styles.showMoreText, { color: colors.primary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function BackupReminderCard({
  status,
  colors,
  t,
  onBackup,
  onLater,
}: {
  status: BackupStatus;
  colors: HomeColors;
  t: any;
  onBackup: () => void;
  onLater: () => void;
}) {
  const days = daysSinceBackup(status);

  return (
    <View
      style={[
        styles.backupCard,
        { backgroundColor: colors.card, borderColor: withOpacity(colors.warning, "88") },
      ]}
    >
      <View style={styles.backupTop}>
        <View style={[styles.emojiBubble, { backgroundColor: withOpacity(colors.warning, "22") }]}>
          <Ionicons name="cloud-upload-outline" size={21} color={colors.warning} />
        </View>
        <View style={styles.rowText}>
          <Text style={[styles.rowName, { color: colors.title }]}>{t("backup.title")}</Text>
          <Text style={[styles.emptyText, { color: colors.text }]}>
            {days === null ? t("backup.never") : t("backup.old", { count: days })}
          </Text>
        </View>
      </View>

      <View style={styles.backupActions}>
        <TouchableOpacity
          style={styles.backupLater}
          onPress={onLater}
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          <Text style={[styles.showMoreText, { color: colors.text }]}>{t("backup.later")}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.talkedButton, { backgroundColor: colors.button }]}
          onPress={onBackup}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={[styles.talkedText, { color: colors.buttonText }]}>{t("backup.now")}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function PlanCard({
  access,
  totalContacts,
  colors,
  onPress,
}: {
  access: any;
  totalContacts: number;
  colors: HomeColors;
  onPress: () => void;
}) {
  const remaining = getRemainingContacts(access, totalContacts);

  return (
    <TouchableOpacity
      style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
      <View style={styles.rowText}>
        <Text style={[styles.rowName, { color: colors.title }]}>{getPlanLabel(access.plan)}</Text>
        <Text style={[styles.rowSub, { color: colors.text }]}>
          {i18n.t("settings:plan.usage", { count: totalContacts, max: access.maxContacts })}
          {remaining === "unlimited" ? "" : ` · ${i18n.t("settings:plan.remaining", { count: remaining })}`}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={colors.text} />
    </TouchableOpacity>
  );
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function makeHomeColors(settings: any) {
  const text = settings.textColor ?? "#5F6680";
  const primary = settings.primaryColor ?? "#6651E5";

  return {
    background: settings.backgroundColor ?? "#F8F4FF",
    card: settings.cardColor ?? "#FFFFFF",
    title: settings.titleColor ?? "#10162F",
    text,
    primary,
    button: settings.buttonColor || primary,
    buttonText: settings.buttonTextColor ?? "#FFFFFF",
    border: withOpacity(settings.textColor ?? "#10162F", "18"),
    softPrimary: withOpacity(primary, "16"),
    warning: "#EBA55B",
    success: "#16A34A",
  };
}

function mapDateItem(dto: HomeEventDTO, t: any): DateItem {
  return {
    id: dto.id,
    contactId: dto.contact_id,
    name: dto.contact_name || t("event.unknownContact"),
    type: dto.type as EventTypeValue,
    dateLabel: formatDateLabel(dto.next_occurrence),
    daysUntil: Number(dto.days_until ?? 999),
    years: dto.years ?? null,
  };
}

/** "turns 30" for a birthday, "10 years" for an anniversary. */
function yearsLabel(item: DateItem, t: any): string | null {
  if (!item.years) return null;
  if (item.type === 1) return t("years.turns", { count: item.years });
  if (item.type === 2) return t("years.anniversary", { count: item.years });
  return null;
}

function reachOutLabel(item: ReachOutItem, t: any) {
  if (item.reason === "due") {
    return item.daysOverdue === 0
      ? t("reachOut.due")
      : t("reachOut.dueDays", { count: item.daysOverdue });
  }

  if (item.daysSinceLastTalk === null) return t("reachOut.never");

  return t("reachOut.lastTalked", { count: item.daysSinceLastTalk });
}

function relativeLabel(daysUntil: number, t: any) {
  if (daysUntil === 0) return t("relative.today");
  if (daysUntil === 1) return t("relative.tomorrow");
  return t("relative.inDays", { count: daysUntil });
}

function shouldShowPlanCard(access: any, totalContacts: number) {
  if (!access || access.isBeta || access.maxContacts === "unlimited") return false;

  const remaining = getRemainingContacts(access, totalContacts);
  return remaining !== "unlimited" && Number(remaining) <= 3;
}

function formatToday() {
  return new Date().toLocaleDateString(i18n.language, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatDateLabel(ymd?: string | null) {
  if (!ymd) return "";

  const [year, month, day] = ymd.split("-").map(Number);
  const date =
    year && month && day ? new Date(year, month - 1, day) : new Date(ymd);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString(i18n.language, { month: "short", day: "numeric" });
}

function withOpacity(hexColor?: string | null, opacityHex = "22") {
  if (!hexColor || typeof hexColor !== "string") return `#000000${opacityHex}`;

  const normalized = hexColor.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(normalized)
    ? `${normalized}${opacityHex}`
    : normalized;
}

function getInitials(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?"
  );
}

function firstName(name: string) {
  return name.split(" ").filter(Boolean)[0] ?? "";
}

/* -------------------------------------------------------------------------- */
/* Styles                                                                     */
/* -------------------------------------------------------------------------- */

const styles = StyleSheet.create({
  page: { flex: 1 },

  loading: { flex: 1, alignItems: "center", justifyContent: "center" },

  container: {
    paddingHorizontal: 16,
    paddingTop: 38,
    paddingBottom: 40,
  },

  header: { marginBottom: 22 },

  hello: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "900",
    letterSpacing: -0.4,
  },

  headerSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    marginTop: 4,
  },

  section: { marginBottom: 24 },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },

  sectionTitle: { fontSize: 18, fontWeight: "900" },

  countPill: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
  },

  countText: { fontSize: 12, fontWeight: "900" },

  sectionBody: { gap: 8 },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
  },

  rowText: { flex: 1, minWidth: 0 },

  rowName: { fontSize: 15, fontWeight: "800" },

  rowSub: { fontSize: 13, fontWeight: "600", marginTop: 2 },

  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: { fontSize: 14, fontWeight: "900" },

  emojiBubble: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },

  emoji: { fontSize: 20 },

  talkedButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minWidth: 84,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    justifyContent: "center",
  },

  talkedText: { fontSize: 13, fontWeight: "800" },

  whenPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },

  whenText: { fontSize: 12, fontWeight: "800" },

  empty: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },

  emptyText: { fontSize: 13, lineHeight: 19, fontWeight: "600", marginTop: 3 },

  showMore: { alignSelf: "center", paddingVertical: 8, paddingHorizontal: 16 },

  backupCard: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 20,
    gap: 12,
  },

  backupTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },

  backupActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
  },

  backupLater: { paddingVertical: 8, paddingHorizontal: 12 },

  showMoreText: { fontSize: 14, fontWeight: "800" },

  milestoneText: { fontWeight: "900" },

  weeklyCard: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 24,
    gap: 10,
  },

  weeklyTop: { flexDirection: "row", alignItems: "center", gap: 12 },

  goalDots: { flexDirection: "row", gap: 6 },

  goalDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },

  streakText: { fontSize: 13, fontWeight: "700" },
});
