// src/screens/Contacts/ImportContactsScreen.tsx
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { TouchableOpacity } from "../../components/ui";
import { Ionicons } from "@expo/vector-icons";

import { Screen } from "../../components/Screen";
import { haptics, showToast } from "../../components/ui";
import { useAppearance } from "../../appearance/AppearanceContext";
import { useAccess } from "../../access/AccessContext";
import { getRemainingContacts } from "../../access/plans";
import {
  ImportCandidate,
  ImportItem,
  ImportResult,
  displayName,
  formatBirthdayParts,
  importContacts,
  loadImportCandidates,
  parseYearInput,
  requestContactsPermission,
  toIsoBirthday,
} from "../../contacts/phoneImport";

type Props = { navigation: any };

type Phase =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "denied"; canAskAgain: boolean }
  | { kind: "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "importing"; done: number; total: number };

type Filter = "birthday" | "all";

/** Birthday to send for a candidate, given the year the user may have typed. */
function resolveBirthday(c: ImportCandidate, yearText: string | undefined) {
  if (!c.birthday) return { iso: null, invalidYear: false };
  if (c.birthday.year != null) {
    return { iso: toIsoBirthday(c.birthday.day, c.birthday.month, c.birthday.year), invalidYear: false };
  }
  if (!yearText || !yearText.trim()) return { iso: null, invalidYear: false };
  const year = parseYearInput(yearText);
  const iso = year != null ? toIsoBirthday(c.birthday.day, c.birthday.month, year) : null;
  return { iso, invalidYear: iso == null };
}

function listNames(names: string[], max = 8) {
  if (names.length <= max) return names.join(", ");
  return i18n.t("people:import.andMore", {
    names: names.slice(0, max).join(", "),
    count: names.length - max,
  });
}

function buildSummary(r: ImportResult) {
  const lines: string[] = [];
  lines.push(i18n.t("people:import.imported", { count: r.imported.length }));
  if (r.birthdayNotSaved.length) {
    lines.push(
      "\n" + i18n.t("people:import.noYear", { names: listNames(r.birthdayNotSaved) })
    );
  }
  if (r.failed.length) {
    lines.push(
      "\n" +
        i18n.t("people:import.failed", {
          list:
            r.failed.length > 5
              ? i18n.t("people:import.andMore", {
                  names: r.failed.slice(0, 5).map((f) => `${f.name} (${f.reason})`).join("; "),
                  count: r.failed.length - 5,
                })
              : r.failed.map((f) => `${f.name} (${f.reason})`).join("; "),
        })
    );
  }
  if (r.limitReached) {
    lines.push(
      "\n" + i18n.t("people:import.limit", { names: listNames(r.limitReached.notImported) })
    );
  }
  return lines.join("\n");
}

export default function ImportContactsScreen({ navigation }: Props) {
  const { t } = useTranslation("people");
  const { settings } = useAppearance();
  const { access, refreshContactCount } = useAccess();

  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [candidates, setCandidates] = useState<ImportCandidate[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [years, setYears] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<Filter>("birthday");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setPhase({ kind: "loading" });
    try {
      const perm = await requestContactsPermission();
      if (perm.status === "unavailable") return setPhase({ kind: "unavailable" });
      if (perm.status === "denied") return setPhase({ kind: "denied", canAskAgain: perm.canAskAgain });

      const list = await loadImportCandidates();
      setCandidates(list);
      setSelected(new Set());
      setYears({});
      // If nobody has a birthday, showing an empty "With birthday" tab is confusing
      if (!list.some((c) => c.birthday)) setFilter("all");
      setPhase({ kind: "ready" });
    } catch (e: any) {
      setPhase({ kind: "error", message: e?.message ?? i18n.t("people:import.tryAgainText") });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(
    () => ({
      birthday: candidates.filter((c) => c.birthday).length,
      all: candidates.length,
    }),
    [candidates]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((c) => {
      if (filter === "birthday" && !c.birthday) return false;
      if (q && !displayName(c).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [candidates, filter, search]);

  // "Select all" skips names already in the account to avoid accidental duplicates;
  // those can still be ticked one by one (two people can share a name).
  const selectableVisible = useMemo(() => visible.filter((c) => !c.alreadyExists), [visible]);
  const allVisibleSelected =
    selectableVisible.length > 0 && selectableVisible.every((c) => selected.has(c.deviceId));

  const selectedCandidates = useMemo(
    () => candidates.filter((c) => selected.has(c.deviceId)),
    [candidates, selected]
  );
  const invalidYearCount = useMemo(
    () => selectedCandidates.filter((c) => resolveBirthday(c, years[c.deviceId]).invalidYear).length,
    [selectedCandidates, years]
  );

  const toggle = useCallback((id: string) => {
    haptics.select();
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  function toggleAllVisible() {
    haptics.select();
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((c) => next.delete(c.deviceId));
      else selectableVisible.forEach((c) => next.add(c.deviceId));
      return next;
    });
  }

  const setYear = useCallback((id: string, text: string) => {
    setYears((prev) => ({ ...prev, [id]: text.replace(/\D/g, "").slice(0, 4) }));
  }, []);

  async function onImport() {
    if (selectedCandidates.length === 0 || invalidYearCount > 0) return;

    const items: ImportItem[] = selectedCandidates.map((c) => ({
      candidate: c,
      isoBirthday: resolveBirthday(c, years[c.deviceId]).iso,
    }));

    setPhase({ kind: "importing", done: 0, total: items.length });
    let result: ImportResult;
    try {
      const remaining = getRemainingContacts(access, await refreshContactCount());
      result = await importContacts(items, remaining, (done, total) =>
        setPhase({ kind: "importing", done, total })
      );
    } catch (e: any) {
      setPhase({ kind: "ready" });
      Alert.alert(t("import.failedTitle"), e?.message ?? t("import.tryAgainText"));
      return;
    } finally {
      // Keep the plan's contact counter right, whatever happened
      refreshContactCount().catch(() => {});
    }

    const allGood =
      result.imported.length === items.length && !result.birthdayNotSaved.length;
    const title = allGood
      ? t("import.complete")
      : result.imported.length === 0
      ? t("import.nothing")
      : t("import.finished");

    // Everything went fine: a quick toast is enough. Otherwise explain what happened.
    if (allGood) {
      showToast(t("import.importedToast", { count: result.imported.length }));
      navigation.goBack();
      return;
    }

    Alert.alert(title, buildSummary(result), [
      {
        text: t("common:common.ok"),
        onPress: () => (result.imported.length > 0 ? navigation.goBack() : load()),
      },
    ]);
    if (result.imported.length === 0) setPhase({ kind: "ready" });
  }

  // ---------- non-list states ----------
  const muted = settings.textColor + "99";

  if (phase.kind !== "ready" && phase.kind !== "importing") {
    let icon: keyof typeof Ionicons.glyphMap = "people-outline";
    let title = "";
    let body = "";
    let action: { label: string; onPress: () => void } | null = null;

    if (phase.kind === "loading") {
      return (
        <Screen>
          <View style={styles.center}>
            <ActivityIndicator color={settings.primaryColor} />
            <Text style={[styles.centerBody, { color: muted }]}>{t("import.reading")}</Text>
          </View>
        </Screen>
      );
    }
    if (phase.kind === "denied") {
      icon = "lock-closed-outline";
      title = t("import.accessTitle");
      body = t("import.accessBody");
      action = phase.canAskAgain
        ? { label: t("import.allow"), onPress: load }
        : { label: t("import.openSettings"), onPress: () => Linking.openSettings() };
    } else if (phase.kind === "unavailable") {
      icon = "phone-portrait-outline";
      title = t("import.unavailableTitle");
      body = t("import.unavailableBody");
    } else if (phase.kind === "error") {
      icon = "alert-circle-outline";
      title = t("import.loadErrorTitle");
      body = phase.message;
      action = { label: t("common:common.tryAgain"), onPress: load };
    }

    return (
      <Screen>
        <View style={styles.center}>
          <Ionicons name={icon} size={48} color={settings.primaryColor} />
          <Text style={[styles.centerTitle, { color: settings.titleColor }]}>{title}</Text>
          <Text style={[styles.centerBody, { color: muted }]}>{body}</Text>
          {action && (
            <TouchableOpacity
              style={[styles.primaryButton, styles.centerButton, { backgroundColor: settings.buttonColor }]}
              onPress={action.onPress}
            >
              <Text style={[styles.primaryButtonText, { color: settings.buttonTextColor }]}>
                {action.label}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </Screen>
    );
  }

  // ---------- list ----------
  const progress = phase.kind === "importing" ? phase : null;
  const importing = progress !== null;
  const selectedCount = selectedCandidates.length;
  const canImport = selectedCount > 0 && invalidYearCount === 0 && !importing;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
    >
      <Screen>
        <View style={styles.container}>
          <Text style={[styles.intro, { color: muted }]}>
            {t("import.intro")}
          </Text>

          <TextInput
            style={[styles.search, { backgroundColor: settings.cardColor, color: settings.textColor }]}
            placeholder={t("import.search")}
            placeholderTextColor={muted}
            value={search}
            onChangeText={setSearch}
            editable={!importing}
          />

          <View style={styles.toolbar}>
            <View style={styles.chips}>
              {(["birthday", "all"] as Filter[]).map((f) => {
                const active = filter === f;
                return (
                  <TouchableOpacity
                    key={f}
                    disabled={importing}
                    onPress={() => setFilter(f)}
                    style={[
                      styles.chip,
                      { borderColor: settings.primaryColor },
                      active && { backgroundColor: settings.primaryColor },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? settings.buttonTextColor : settings.primaryColor },
                      ]}
                    >
                      {f === "birthday"
                        ? t("import.withBirthday", { count: counts.birthday })
                        : t("import.all", { count: counts.all })}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {selectableVisible.length > 0 && (
              <TouchableOpacity onPress={toggleAllVisible} disabled={importing}>
                <Text style={[styles.selectAll, { color: settings.primaryColor }]}>
                  {allVisibleSelected ? t("import.clear") : t("import.selectAll")}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={visible}
            keyExtractor={(c) => c.deviceId}
            extraData={{ selected, years, importing }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={visible.length === 0 ? styles.emptyList : { paddingBottom: 16 }}
            ListEmptyComponent={
              <Text style={[styles.centerBody, { color: muted }]}>
                {search
                  ? t("import.noMatch")
                  : filter === "birthday"
                  ? t("import.noBirthdays")
                  : t("import.noContacts")}
              </Text>
            }
            renderItem={({ item }) => (
              <CandidateRow
                item={item}
                checked={selected.has(item.deviceId)}
                yearText={years[item.deviceId] ?? ""}
                disabled={importing}
                onToggle={toggle}
                onYearChange={setYear}
                colors={{
                  card: settings.cardColor,
                  text: settings.textColor,
                  title: settings.titleColor,
                  primary: settings.primaryColor,
                }}
              />
            )}
          />

          <View style={styles.footer}>
            {invalidYearCount > 0 && (
              <Text style={[styles.errorText, styles.footerError]}>
                Fix {invalidYearCount} birth year{invalidYearCount === 1 ? "" : "s"} (or leave empty) to continue.
              </Text>
            )}
            <TouchableOpacity
              style={[
                styles.primaryButton,
                { backgroundColor: settings.buttonColor },
                !canImport && styles.disabled,
              ]}
              disabled={!canImport}
              onPress={onImport}
            >
              {importing ? (
                <View style={styles.row}>
                  <ActivityIndicator color={settings.buttonTextColor} />
                  <Text style={[styles.primaryButtonText, { color: settings.buttonTextColor, marginLeft: 8 }]}>
                    {t("import.importing", { done: progress?.done ?? 0, total: progress?.total ?? 0 })}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.primaryButtonText, { color: settings.buttonTextColor }]}>
                  {selectedCount === 0
                    ? t("import.selectToImport")
                    : t("import.importN", { count: selectedCount })}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

type RowProps = {
  item: ImportCandidate;
  checked: boolean;
  yearText: string;
  disabled: boolean;
  onToggle: (id: string) => void;
  onYearChange: (id: string, text: string) => void;
  colors: { card: string; text: string; title: string; primary: string };
};

const CandidateRow = React.memo(function CandidateRow({
  item,
  checked,
  yearText,
  disabled,
  onToggle,
  onYearChange,
  colors,
}: RowProps) {
  const { t } = useTranslation("people");
  const muted = colors.text + "99";
  const needsYear = !!item.birthday && item.birthday.year == null;
  const { invalidYear } = resolveBirthday(item, yearText);

  const sub = item.birthday ? `🎂 ${formatBirthdayParts(item.birthday)}` : t("import.noBirthdaySaved");

  return (
    <View style={[styles.rowCard, { backgroundColor: colors.card }]}>
      <TouchableOpacity
        style={styles.row}
        disabled={disabled}
        onPress={() => onToggle(item.deviceId)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled }}
      >
        <Ionicons name={checked ? "checkbox" : "square-outline"} size={24} color={colors.primary} />
        <View style={styles.rowText}>
          <Text style={[styles.rowName, { color: colors.title }]} numberOfLines={1}>
            {displayName(item)}
          </Text>
          <Text style={[styles.rowSub, { color: muted }]} numberOfLines={1}>
            {sub}
          </Text>
          {item.alreadyExists && (
            <Text style={styles.existsText} numberOfLines={2}>
              {checked ? t("import.duplicateChecked") : t("import.duplicate")}
            </Text>
          )}
        </View>
      </TouchableOpacity>

      {checked && needsYear && (
        <View style={styles.yearRow}>
          <Text style={[styles.yearLabel, { color: muted }]}>{t("import.birthYear")}</Text>
          <TextInput
            value={yearText}
            onChangeText={(text) => onYearChange(item.deviceId, text)}
            placeholder={t("import.yearPlaceholder")}
            placeholderTextColor={muted}
            keyboardType="number-pad"
            maxLength={4}
            editable={!disabled}
            style={[
              styles.yearInput,
              { color: colors.text, borderColor: invalidYear ? "#DC2626" : "#e0e0e0" },
            ]}
          />
        </View>
      )}
      {checked && needsYear && !yearText && (
        <Text style={[styles.yearHint, { color: muted }]}>
          {t("import.noYearHint")}
        </Text>
      )}
      {checked && invalidYear && <Text style={styles.errorText}>{t("import.badYear")}</Text>}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  intro: { fontSize: 13, marginBottom: 10 },
  search: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  chips: { flexDirection: "row", gap: 8, flexShrink: 1 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 12, fontWeight: "600" },
  selectAll: { fontSize: 14, fontWeight: "600", marginLeft: 8 },
  rowCard: { borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: "#eee" },
  row: { flexDirection: "row", alignItems: "center" },
  rowText: { flex: 1, marginLeft: 10 },
  rowName: { fontSize: 15, fontWeight: "600" },
  rowSub: { fontSize: 12, marginTop: 2 },
  yearRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    marginLeft: 34,
  },
  yearLabel: { fontSize: 12 },
  yearInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    width: 80,
    textAlign: "center",
    fontSize: 14,
  },
  existsText: { fontSize: 11, marginTop: 2, color: "#B45309" },
  yearHint: { fontSize: 11, marginTop: 4, marginLeft: 34 },
  errorText: { color: "#DC2626", fontSize: 12, marginTop: 4, marginLeft: 34 },
  footer: { paddingVertical: 12 },
  footerError: { marginLeft: 0, marginBottom: 6, textAlign: "center" },
  primaryButton: { borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  primaryButtonText: { fontSize: 15, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  emptyList: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  centerTitle: { fontSize: 18, fontWeight: "700", marginTop: 12, textAlign: "center" },
  centerBody: { fontSize: 14, marginTop: 8, textAlign: "center" },
  centerButton: { marginTop: 20, paddingHorizontal: 24 },
});
