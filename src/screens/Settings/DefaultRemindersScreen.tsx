// src/screens/Settings/DefaultRemindersScreen.tsx
// Settings → Birthday reminders: when birthdays remind you by default.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
} from "react-native";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";

import { Screen } from "../../components/Screen";
import { haptics, showToast } from "../../components/ui";
import { useAppearance } from "../../appearance/AppearanceContext";
import {
  DAYS_BEFORE_CHOICES,
  DefaultReminderSettings,
  applyDefaultRemindersToExisting,
  getDefaultReminderSettings,
  saveDefaultReminderSettings,
} from "../../reminders/defaultReminders";

const MAX_DEFAULTS = 5; // same limit as normalizeDefaultReminderSettings

function labelFor(days: number) {
  if (days === 0) return "On the day";
  if (days === 1) return "1 day before";
  if (days === 7) return "1 week before";
  if (days === 14) return "2 weeks before";
  if (days === 30) return "1 month before";
  return `${days} days before`;
}

function parseHHMM(value: string): Date {
  const [h, m] = value.split(":").map(Number);
  const date = new Date();
  date.setHours(Number.isFinite(h) ? h : 9, Number.isFinite(m) ? m : 0, 0, 0);
  return date;
}

function toHHMM(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function formatTime(date: Date) {
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export default function DefaultRemindersScreen() {
  const { settings } = useAppearance();

  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState<DefaultReminderSettings | null>(null);
  const [days, setDays] = useState<Set<number>>(new Set());
  const [time, setTime] = useState<Date>(parseHHMM("09:00"));
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);

  const hydrate = useCallback((value: DefaultReminderSettings) => {
    setSaved(value);
    setDays(new Set(value.daysBefore));
    setTime(parseHHMM(value.timeOfDay));
  }, []);

  useEffect(() => {
    getDefaultReminderSettings()
      .then(hydrate)
      .finally(() => setLoading(false));
  }, [hydrate]);

  const sortedDays = useMemo(() => [...days].sort((a, b) => a - b), [days]);
  const timeStr = toHHMM(time);
  const dirty =
    !!saved && (timeStr !== saved.timeOfDay || sortedDays.join(",") !== saved.daysBefore.join(","));
  const busy = saving || applying;

  // Keep any saved value that is not in the standard list visible
  const options = useMemo(() => {
    const extra = (saved?.daysBefore ?? []).filter((d) => !DAYS_BEFORE_CHOICES.includes(d));
    return [...DAYS_BEFORE_CHOICES, ...extra].sort((a, b) => a - b);
  }, [saved]);

  function toggle(value: number) {
    haptics.select();
    setDays((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else if (next.size < MAX_DEFAULTS) next.add(value);
      return next;
    });
  }

  function onTimeChange(event: DateTimePickerEvent, date?: Date) {
    if (Platform.OS === "android") setShowPicker(false);
    if (event.type === "set" && date) setTime(date);
  }

  async function onSave() {
    setSaving(true);
    try {
      hydrate(await saveDefaultReminderSettings({ daysBefore: sortedDays, timeOfDay: timeStr }));
      setShowPicker(false);
      showToast(
        sortedDays.length
          ? "Saved. New birthdays will get these reminders"
          : "Automatic birthday reminders turned off"
      );
    } catch (error: any) {
      Alert.alert("Could not save", error?.message ?? "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function onApplyExisting() {
    Alert.alert(
      "Apply to existing contacts?",
      "Contacts with a birthday get a birthday event, and birthday events without any reminder get your defaults. " +
        "Birthdays where you already set reminders won't be changed.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Apply", onPress: () => void applyExisting() },
      ]
    );
  }

  async function applyExisting() {
    setApplying(true);
    try {
      const { eventsCreated, eventsUpdated } = await applyDefaultRemindersToExisting();
      const total = eventsCreated + eventsUpdated;
      showToast(
        total === 0
          ? "All birthdays already have reminders"
          : `Reminders added to ${total} birthday${total === 1 ? "" : "s"}`,
        total === 0 ? "info" : "success"
      );
    } catch (error: any) {
      Alert.alert("Could not apply", error?.message ?? "Please try again.");
    } finally {
      setApplying(false);
    }
  }

  const muted = settings.textColor + "99";

  if (loading || !saved) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator color={settings.primaryColor} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.intro, { color: muted }]}>
          When you add a birthday to a contact (or import contacts from your phone), it gets these
          reminders automatically. You can still change the reminders of any birthday.
        </Text>

        <View style={[styles.card, { backgroundColor: settings.cardColor }]}>
          <Text style={[styles.cardTitle, { color: settings.titleColor }]}>Remind me</Text>
          {options.map((value) => {
            const checked = days.has(value);
            const blocked = !checked && days.size >= MAX_DEFAULTS;
            return (
              <TouchableOpacity
                key={value}
                style={[styles.optionRow, blocked && styles.dimmed]}
                onPress={() => toggle(value)}
                disabled={busy || blocked}
                accessibilityRole="checkbox"
                accessibilityState={{ checked, disabled: busy || blocked }}
              >
                <Ionicons
                  name={checked ? "checkbox" : "square-outline"}
                  size={22}
                  color={settings.primaryColor}
                />
                <Text style={[styles.optionText, { color: settings.textColor }]}>
                  {labelFor(value)}
                </Text>
              </TouchableOpacity>
            );
          })}
          {days.size >= MAX_DEFAULTS && (
            <Text style={[styles.note, { color: muted }]}>You can pick up to {MAX_DEFAULTS}.</Text>
          )}
          {sortedDays.length === 0 && (
            <Text style={[styles.note, { color: muted }]}>
              Nothing selected: new birthdays won't get reminders automatically.
            </Text>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: settings.cardColor }]}>
          <Text style={[styles.cardTitle, { color: settings.titleColor }]}>At</Text>
          <TouchableOpacity
            style={styles.timeRow}
            onPress={() => setShowPicker((visible) => !visible)}
            disabled={busy}
          >
            <Ionicons name="time-outline" size={20} color={settings.primaryColor} />
            <Text style={[styles.optionText, { color: settings.textColor }]}>{formatTime(time)}</Text>
            <Ionicons
              name={showPicker ? "chevron-up" : "chevron-down"}
              size={18}
              color={muted}
              style={{ marginLeft: "auto" }}
            />
          </TouchableOpacity>
          {showPicker && (
            <DateTimePicker
              value={time}
              mode="time"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onChange={onTimeChange}
            />
          )}
        </View>

        <TouchableOpacity
          style={[styles.button, { backgroundColor: settings.buttonColor }, (!dirty || busy) && styles.dimmed]}
          onPress={onSave}
          disabled={!dirty || busy}
        >
          {saving ? (
            <ActivityIndicator color={settings.buttonTextColor} />
          ) : (
            <Text style={[styles.buttonText, { color: settings.buttonTextColor }]}>
              {dirty ? "Save" : "Saved"}
            </Text>
          )}
        </TouchableOpacity>

        <View style={[styles.card, { backgroundColor: settings.cardColor, marginTop: 24 }]}>
          <Text style={[styles.cardTitle, { color: settings.titleColor }]}>Existing contacts</Text>
          <Text style={[styles.note, { color: muted, marginTop: 0 }]}>
            Add your saved defaults to the birthdays you already have.
          </Text>
          <TouchableOpacity
            style={[
              styles.outlineButton,
              { borderColor: settings.buttonColor },
              (dirty || busy || saved.daysBefore.length === 0) && styles.dimmed,
            ]}
            onPress={onApplyExisting}
            disabled={dirty || busy || saved.daysBefore.length === 0}
          >
            {applying ? (
              <ActivityIndicator color={settings.buttonColor} />
            ) : (
              <Text style={[styles.buttonText, { color: settings.buttonColor }]}>
                Apply to existing contacts
              </Text>
            )}
          </TouchableOpacity>
          {dirty && <Text style={[styles.note, { color: muted }]}>Save your changes first.</Text>}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  intro: { fontSize: 13, marginBottom: 16 },
  card: { borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: "#00000010" },
  cardTitle: { fontSize: 15, fontWeight: "700", marginBottom: 8 },
  optionRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8 },
  optionText: { fontSize: 15, marginLeft: 10 },
  timeRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8 },
  note: { fontSize: 12, marginTop: 6 },
  button: { borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  outlineButton: {
    borderRadius: 20,
    paddingVertical: 11,
    alignItems: "center",
    borderWidth: 1,
    marginTop: 12,
  },
  buttonText: { fontSize: 15, fontWeight: "600" },
  dimmed: { opacity: 0.5 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
});
