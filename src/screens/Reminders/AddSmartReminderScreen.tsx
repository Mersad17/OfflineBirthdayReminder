// src/screens/Reminders/AddSmartReminderScreen.tsx
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import React, { useMemo } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import { TouchableOpacity } from "../../components/ui";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import DateTimePicker from "@react-native-community/datetimepicker";

import { Screen } from "../../components/Screen";
import { useAppearance } from "../../appearance/AppearanceContext";
import { AppId, Contact } from "../../contacts/types";
import { fetchContactById, fetchContacts } from "../../contacts/repository";
import {
  createCustomDateSmartReminder,
  createRelativeSmartReminder,
} from "../../reminders/smartReminderRepository";
import { createContactMemory } from "../../memories/repository";

type Props = {
  navigation: any;
  route: {
    params?: {
      contactId?: AppId;
      contactName?: string;
      note?: string;
      mode?: "reminder" | "ask_next_time";
      title?: string;
    };
  };
};

type TimingMode = "relative" | "custom_date";

type SmartReminderColors = {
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
  shadow: string;
};

const QUICK_DAY_OPTIONS = [
  { get label() { return tr("tomorrow"); }, days: 1 },
  { get label() { return tr("days", { count: 3 }); }, days: 3 },
  { get label() { return tr("weeks", { count: 1 }); }, days: 7 },
  { get label() { return tr("weeks", { count: 2 }); }, days: 14 },
  { get label() { return tr("month"); }, days: 30 },
];

/** Translate a key from reminders → smart. */
function tr(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(`reminders:smart.${key}`, options));
}

export default function AddSmartReminderScreen({ route, navigation }: Props) {
  // Re-render when the language changes.
  useTranslation("reminders");
  const { settings } = useAppearance();
  const colors = useMemo(() => makeSmartReminderColors(settings), [settings]);

  const initialContactId = route.params?.contactId;
  const initialContactName = route.params?.contactName;
  const initialNote = route.params?.note;
  const initialMode =
    route.params?.mode === "ask_next_time" ? "ask_next_time" : "reminder";

  const screenTitle =
    route.params?.title ||
    (initialMode === "ask_next_time" ? tr("askTitle") : tr("title"));

  const isAskNextMode = initialMode === "ask_next_time";

  const [contacts, setContacts] = React.useState<Contact[]>([]);
  const [selectedContact, setSelectedContact] =
    React.useState<Contact | null>(null);

  const [selectedContactId, setSelectedContactId] = React.useState<
    AppId | undefined
  >(initialContactId);

  const [selectedContactNameText, setSelectedContactNameText] =
    React.useState(initialContactName ?? "");

  const [showContactPicker, setShowContactPicker] = React.useState(
    !initialContactId
  );

  const [contactSearch, setContactSearch] = React.useState("");
  const [message, setMessage] = React.useState(initialNote ?? "");

  const [timingMode, setTimingMode] = React.useState<TimingMode>("relative");
  const [selectedDays, setSelectedDays] = React.useState(14);

  const [customDate, setCustomDate] = React.useState<Date>(todayStart());
  const [timeDate, setTimeDate] = React.useState<Date>(defaultTimeDate());

  const [showDatePicker, setShowDatePicker] = React.useState(false);
  const [showTimePicker, setShowTimePicker] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [successVisible, setSuccessVisible] = React.useState(false);
const [notificationScheduled, setNotificationScheduled] =
  React.useState<boolean | null>(null);
  React.useEffect(() => {
    navigation.setOptions?.({
      headerShown: false,
    });
  }, [navigation]);

  React.useEffect(() => {
    load();
  }, []);

  React.useEffect(() => {
    if (initialNote) {
      setMessage(initialNote);
    }
  }, [initialNote]);

  const filteredContacts = useMemo(() => {
    const query = contactSearch.trim().toLowerCase();

    if (!query) {
      return contacts.slice(0, 8);
    }

    return contacts
      .filter((contact) => {
        const name = fullName(contact).toLowerCase();
        const phone = contact.phone?.toLowerCase() ?? "";
        const email = contact.email?.toLowerCase() ?? "";
        const group = contact.group_detail?.name?.toLowerCase() ?? "";

        return (
          name.includes(query) ||
          phone.includes(query) ||
          email.includes(query) ||
          group.includes(query)
        );
      })
      .slice(0, 12);
  }, [contacts, contactSearch]);

  async function load() {
    try {
      setLoading(true);

      if (initialContactId) {
        setSelectedContactId(initialContactId);

        if (initialContactName) {
          setSelectedContactNameText(initialContactName);
        }

        try {
          const contact = await fetchContactById(initialContactId);

          setSelectedContact(contact);
          setSelectedContactNameText(
            fullName(contact) || initialContactName || ""
          );
          setContacts([contact]);
        } catch (error) {
          console.log("Load selected contact failed", error);
        }

        return;
      }

      const response = await fetchContacts({ page: 1 });
      const loadedContacts = normalizeContactsResponse(response);

      setContacts(loadedContacts);
    } catch (error) {
      console.log("Load smart reminder data failed", error);
      Alert.alert(tr("title"), tr("loadFailed"));
    } finally {
      setLoading(false);
    }
  }

  function selectedContactName() {
    return (
      fullName(selectedContact) ||
      selectedContactNameText ||
      initialContactName ||
      tr("choosePerson")
    );
  }

  function selectContact(contact: Contact) {
    const name = fullName(contact);

    setSelectedContact(contact);
    setSelectedContactId(contact.id);
    setSelectedContactNameText(name);

    setContactSearch("");
    setShowContactPicker(false);
    Keyboard.dismiss();
  }

  function previewText() {
    const person = selectedContactName();
    const time = formatTimeForUser(timeDate);
    if (isAskNextMode) {
      return tr("previewAsk", { person });
    }
    if (timingMode === "custom_date") {
      return tr("previewDate", { person, date: formatDateForUser(customDate), time });
    }

    if (selectedDays === 1) {
      return tr("previewTomorrow", { person, time });
    }

    return tr("previewDays", { person, count: selectedDays, time });
  }

  function handleDateValueChange(_event: any, selectedDate?: Date) {
    if (Platform.OS === "android") {
      setShowDatePicker(false);
    }

    if (!selectedDate) return;

    setCustomDate(startOfDay(selectedDate));
  }

  function handleTimeValueChange(_event: any, selectedTime?: Date) {
    if (Platform.OS === "android") {
      setShowTimePicker(false);
    }

    if (!selectedTime) return;

    setTimeDate(selectedTime);
  }

async function onSave() {
  if (saving) return;

  if (!selectedContactId) {
    Alert.alert(tr("title"), tr("pickPerson"));
    return;
  }

  const text = message.trim();

  if (!text) {
    Alert.alert(tr("title"), tr("writeWhat"));
    return;
  }

  try {
    setSaving(true);

    if (isAskNextMode) {
      await createContactMemory(selectedContactId as any, {
        text,
        memory_type: "ask_next_time",
        date: null,
        is_pinned: true,
      } as any);

      setNotificationScheduled(null);
      setSuccessVisible(true);
      return;
    }

    if (timingMode === "custom_date" && customDate < todayStart()) {
      Alert.alert(tr("title"), tr("futureDate"));
      return;
    }

   const createdReminder =
      timingMode === "relative"
        ? await createRelativeSmartReminder({
            contactId: selectedContactId,
            text,
            daysFromNow: selectedDays,
            timeOfDay: toTimeOfDay(timeDate),
          })
        : await createCustomDateSmartReminder({
            contactId: selectedContactId,
            text,
            date: toYMD(customDate),
            timeOfDay: toTimeOfDay(timeDate),
          });

    setNotificationScheduled(Boolean(createdReminder.notification_id));
    setSuccessVisible(true);
  } catch (error: any) {
    console.log("Create smart reminder failed", error);
    Alert.alert(
      tr("title"),
      error?.message || tr("createFailed")
    );
  } finally {
    setSaving(false);
  }
}

  if (loading) {
    return (
      <Screen>
        <View style={[styles.center, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.primary} />

          <Text style={[styles.loadingText, { color: colors.text }]}>
            {tr("loading")}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.keyboardRoot, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
    >
      <Screen>
        <View style={[styles.root, { backgroundColor: colors.background }]}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <CompactHeader
              colors={colors}
              title={screenTitle}
              badge={isAskNextMode ? tr("badgeAsk") : tr("badge")}
              icon={
                isAskNextMode
                  ? "chatbubble-ellipses-outline"
                  : "notifications-outline"
              }
              contactName={selectedContactName()}
              preview={previewText()}
              onBack={() => navigation.goBack()}
            />

            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  shadowColor: colors.shadow,
                },
              ]}
            >
              <SectionTitle
                icon="person-outline"
                title={tr("person")}
                colors={colors}
              />

              {initialContactId ? (
                <SelectedContactBox
                  contact={selectedContact}
                  fallbackName={selectedContactName()}
                  colors={colors}
                  locked
                />
              ) : (
                <>
                  {selectedContactId ? (
                    <TouchableOpacity
                      activeOpacity={0.86}
                      onPress={() =>
                        setShowContactPicker((current) => !current)
                      }
                    >
                      <SelectedContactBox
                        contact={selectedContact}
                        fallbackName={selectedContactName()}
                        colors={colors}
                        locked={false}
                        showPicker={showContactPicker}
                      />
                    </TouchableOpacity>
                  ) : null}

                  {!selectedContactId || showContactPicker ? (
                    <>
                      <SearchBox
                        value={contactSearch}
                        colors={colors}
                        onChangeText={setContactSearch}
                      />

                      <View style={styles.contactResults}>
                        {filteredContacts.length === 0 ? (
                          <EmptyContactResult colors={colors} />
                        ) : (
                          filteredContacts.map((contact) => (
                            <ContactRow
                              key={String(contact.id)}
                              contact={contact}
                              selected={selectedContact?.id === contact.id}
                              colors={colors}
                              onPress={() => selectContact(contact)}
                            />
                          ))
                        )}
                      </View>
                    </>
                  ) : null}
                </>
              )}

              <Divider colors={colors} />

              <SectionTitle
                icon={
                  isAskNextMode
                    ? "help-circle-outline"
                    : "chatbubble-ellipses-outline"
                }
                title={
                  isAskNextMode ? tr("questionLabel") : tr("remindLabel")
                }
                colors={colors}
              />

              <ThemedInput
                value={message}
                onChangeText={setMessage}
                placeholder={
                  isAskNextMode
                    ? tr("phAsk")
                    : tr("phRemind")
                }
                multiline
                textAlignVertical="top"
                style={styles.textArea}
                colors={colors}
              />

              <Divider colors={colors} />

              <SectionTitle
                icon="calendar-outline"
                title={tr("dateTitle")}
                colors={colors}
              />

              <View
                style={[styles.segment, { backgroundColor: colors.softCard }]}
              >
                <SegmentButton
                  label={tr("fewDays")}
                  selected={timingMode === "relative"}
                  colors={colors}
                  onPress={() => setTimingMode("relative")}
                />

                <SegmentButton
                  label={tr("customDate")}
                  selected={timingMode === "custom_date"}
                  colors={colors}
                  onPress={() => setTimingMode("custom_date")}
                />
              </View>

              {timingMode === "relative" ? (
                <View style={styles.optionRow}>
                  {QUICK_DAY_OPTIONS.map((option) => (
                    <OptionPill
                      key={option.days}
                      label={option.label}
                      active={selectedDays === option.days}
                      colors={colors}
                      onPress={() => setSelectedDays(option.days)}
                    />
                  ))}
                </View>
              ) : (
                <View style={styles.customDateBox}>
                  <FieldLabel label={tr("date")} colors={colors} />

                  <PickerButton
                    icon="calendar-outline"
                    label={tr("selectedDate")}
                    value={formatDateForUser(customDate)}
                    colors={colors}
                    onPress={() => {
                      setShowTimePicker(false);
                      setShowDatePicker(true);
                    }}
                  />

                  {showDatePicker ? (
                    <View style={styles.pickerWrap}>
                      <DateTimePicker
                        value={customDate}
                        mode="date"
                        minimumDate={todayStart()}
                        display={Platform.OS === "ios" ? "inline" : "default"}
                        onValueChange={handleDateValueChange}
                        onDismiss={() => setShowDatePicker(false)}
                        onNeutralButtonPress={() => setShowDatePicker(false)}
                      />

                      {Platform.OS === "ios" ? (
                        <PickerDoneButton
                          colors={colors}
                          onPress={() => setShowDatePicker(false)}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              )}

              <View style={styles.timeSection}>
                <FieldLabel label={tr("time")} colors={colors} />

                <PickerButton
                  icon="time-outline"
                  label={tr("reminderTime")}
                  value={formatTimeForUser(timeDate)}
                  colors={colors}
                  onPress={() => {
                    setShowDatePicker(false);
                    setShowTimePicker(true);
                  }}
                />

                {showTimePicker ? (
                  <View style={styles.pickerWrap}>
                    <DateTimePicker
                      value={timeDate}
                      mode="time"
                      display={Platform.OS === "ios" ? "spinner" : "default"}
                      onValueChange={handleTimeValueChange}
                      onDismiss={() => setShowTimePicker(false)}
                      onNeutralButtonPress={() => setShowTimePicker(false)}
                    />

                    {Platform.OS === "ios" ? (
                      <PickerDoneButton
                        colors={colors}
                        onPress={() => setShowTimePicker(false)}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>

            <View
              style={[
                styles.previewCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  shadowColor: colors.shadow,
                },
              ]}
            >
              <View
                style={[
                  styles.previewIcon,
                  { backgroundColor: colors.softPrimary },
                ]}
              >
                <Ionicons name="eye-outline" size={18} color={colors.primary} />
              </View>

              <View style={styles.previewTextWrap}>
                <Text style={[styles.previewLabel, { color: colors.text }]}>
                  {tr("preview")}
                </Text>

                <Text
                  style={[styles.previewText, { color: colors.title }]}
                  numberOfLines={2}
                >
                  {previewText()}
                </Text>
              </View>
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[
                  styles.secondaryButton,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => navigation.goBack()}
                disabled={saving}
                activeOpacity={0.85}
              >
                <Text
                  style={[styles.secondaryButtonText, { color: colors.text }]}
                >
                  {tr("cancel")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  { backgroundColor: colors.button },
                  saving && styles.saveButtonDisabled,
                ]}
                disabled={saving}
                onPress={onSave}
                activeOpacity={0.88}
              >
                {saving ? (
                  <ActivityIndicator color={colors.buttonText} />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={colors.buttonText}
                    />

                    <Text
                      style={[
                        styles.saveButtonText,
                        { color: colors.buttonText },
                      ]}
                    >
                      {isAskNextMode
                        ? tr("saveQuestion")
                        : tr("create")}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>

          <SuccessSheet
            visible={successVisible}
              colors={colors}
              title={
                isAskNextMode
                  ? tr("questionSaved")
                  : notificationScheduled
                  ? tr("created")
                  : tr("savedInApp")
              }
              message={
                isAskNextMode
                  ? message.trim()
                  : notificationScheduled
                  ? message.trim()
                  : tr("noNotif")
              }
              preview={previewText()}
            onDone={() => {
              setSuccessVisible(false);
              navigation.goBack();
            }}
           onAddAnother={() => {
            setSuccessVisible(false);
            setNotificationScheduled(null);
            setMessage("");
            setTimingMode("relative");
            setSelectedDays(14);
            setShowDatePicker(false);
            setShowTimePicker(false);
          }}
          />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function SuccessSheet({
  visible,
  colors,
  title,
  message,
  preview,
  onDone,
  onAddAnother,
}: {
  visible: boolean;
  colors: SmartReminderColors;
  title: string;
  message: string;
  preview: string;
  onDone: () => void;
  onAddAnother: () => void;
}) {
  // Re-render when the language changes.
  useTranslation("reminders");
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDone}
    >
      <View style={styles.successOverlay}>
        <View
          style={[
            styles.successSheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <View
            style={[
              styles.successIcon,
              { backgroundColor: colors.softPrimary },
            ]}
          >
            <Ionicons
              name="checkmark-circle"
              size={30}
              color={colors.primary}
            />
          </View>

          <Text style={[styles.successTitle, { color: colors.title }]}>
            {title}
          </Text>

          <Text
            style={[styles.successMessage, { color: colors.text }]}
            numberOfLines={2}
          >
            {message}
          </Text>

          <View
            style={[
              styles.successPreview,
              {
                backgroundColor: colors.softCard,
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons name="time-outline" size={17} color={colors.primary} />

            <Text
              style={[styles.successPreviewText, { color: colors.title }]}
              numberOfLines={2}
            >
              {preview}
            </Text>
          </View>

          <View style={styles.successActions}>
            <TouchableOpacity
              style={[
                styles.successSecondaryButton,
                {
                  backgroundColor: colors.softCard,
                  borderColor: colors.border,
                },
              ]}
              onPress={onAddAnother}
              activeOpacity={0.85}
            >
              <Text
                style={[styles.successSecondaryText, { color: colors.text }]}
              >
                {tr("addAnother")}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.successPrimaryButton,
                { backgroundColor: colors.button },
              ]}
              onPress={onDone}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.successPrimaryText,
                  { color: colors.buttonText },
                ]}
              >
                {tr("done")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function CompactHeader({
  colors,
  title,
  badge,
  icon,
  contactName,
  preview,
  onBack,
}: {
  colors: SmartReminderColors;
  title: string;
  badge: string;
  icon: keyof typeof Ionicons.glyphMap;
  contactName: string;
  preview: string;
  onBack: () => void;
}) {
  // Re-render when the language changes.
  useTranslation("reminders");
  return (
    <LinearGradient
      colors={[colors.primary, colors.button] as [string, string]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.compactHeader}
    >
      <View style={styles.headerGlowOne} />
      <View style={styles.headerGlowTwo} />

      <View style={styles.headerTopRow}>
        <TouchableOpacity
          style={styles.headerCircleButton}
          onPress={onBack}
          activeOpacity={0.85}
        >
          <Ionicons name="chevron-back" size={23} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.headerPill}>
          <Ionicons name={icon} size={14} color="#FFFFFF" />
          <Text style={styles.headerPillText}>{badge}</Text>
        </View>
      </View>

      <View style={styles.headerMainRow}>
        <View style={styles.headerIconBubble}>
          <Ionicons name="sparkles-outline" size={24} color="#FFFFFF" />
        </View>

        <View style={styles.headerTextWrap}>
          <Text style={styles.headerEyebrow}>{title.toUpperCase()}</Text>

          <Text style={styles.headerTitle} numberOfLines={1}>
            {contactName}
          </Text>

          <Text style={styles.headerSubtitle} numberOfLines={2}>
            {preview}
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
}

function SectionTitle({
  icon,
  title,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  colors: SmartReminderColors;
}) {
  return (
    <View style={styles.sectionTitleRow}>
      <View
        style={[
          styles.sectionIconBubble,
          { backgroundColor: colors.softPrimary },
        ]}
      >
        <Ionicons name={icon} size={15} color={colors.primary} />
      </View>

      <Text style={[styles.sectionTitle, { color: colors.title }]}>
        {title}
      </Text>
    </View>
  );
}

function SearchBox({
  value,
  colors,
  onChangeText,
}: {
  value: string;
  colors: SmartReminderColors;
  onChangeText: (value: string) => void;
}) {
  // Re-render when the language changes.
  useTranslation("reminders");
  return (
    <View
      style={[
        styles.contactSearchBox,
        {
          borderColor: colors.border,
          backgroundColor: colors.softCard,
        },
      ]}
    >
      <Ionicons name="search-outline" size={18} color={colors.text} />

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={tr("search")}
        placeholderTextColor={colors.muted}
        style={[styles.contactSearchInput, { color: colors.title }]}
        autoCapitalize="none"
        autoCorrect={false}
      />

      {value.length > 0 ? (
        <TouchableOpacity onPress={() => onChangeText("")} activeOpacity={0.8}>
          <Ionicons name="close-circle" size={18} color={colors.muted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function SelectedContactBox({
  contact,
  fallbackName,
  colors,
  locked = false,
  showPicker = false,
}: {
  contact: Contact | null;
  fallbackName: string;
  colors: SmartReminderColors;
  locked?: boolean;
  showPicker?: boolean;
}) {
  // Re-render when the language changes.
  useTranslation("reminders");
  const name = fallbackName || fullName(contact) || tr("selected");

  return (
    <View
      style={[
        styles.selectedContactBox,
        {
          backgroundColor: colors.softCard,
          borderColor: colors.border,
        },
      ]}
    >
      {contact?.photo ? (
        <Image source={{ uri: contact.photo }} style={styles.selectedPhoto} />
      ) : (
        <View
          style={[
            styles.contactAvatar,
            { backgroundColor: colors.softPrimary },
          ]}
        >
          <Text style={[styles.contactAvatarText, { color: colors.primary }]}>
            {getInitials(name)}
          </Text>
        </View>
      )}

      <View style={styles.contactResultTextWrap}>
        <Text
          style={[styles.contactResultName, { color: colors.title }]}
          numberOfLines={1}
        >
          {name}
        </Text>

        <Text
          style={[styles.contactResultMeta, { color: colors.text }]}
          numberOfLines={1}
        >
          {locked ? tr("selectedPerson") : tr("tapToChange")}
        </Text>
      </View>

      {!locked ? (
        <View
          style={[
            styles.changeContactButton,
            { backgroundColor: colors.softPrimary },
          ]}
        >
          <Text style={[styles.changeContactText, { color: colors.primary }]}>
            {showPicker ? tr("close") : tr("change")}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function ContactRow({
  contact,
  selected,
  colors,
  onPress,
}: {
  contact: Contact;
  selected: boolean;
  colors: SmartReminderColors;
  onPress: () => void;
}) {
  // Re-render when the language changes.
  useTranslation("reminders");
  const name = fullName(contact) || i18n.t("common:common.unnamed");
  const groupName = contact.group_detail?.name;

  return (
    <TouchableOpacity
      style={[
        styles.contactResultRow,
        {
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.softPrimary : colors.softCard,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      {contact.photo ? (
        <Image source={{ uri: contact.photo }} style={styles.contactPhoto} />
      ) : (
        <View
          style={[
            styles.contactAvatar,
            {
              backgroundColor: selected ? colors.primary : colors.softPrimary,
            },
          ]}
        >
          <Text
            style={[
              styles.contactAvatarText,
              {
                color: selected ? colors.buttonText : colors.primary,
              },
            ]}
          >
            {getInitials(name)}
          </Text>
        </View>
      )}

      <View style={styles.contactResultTextWrap}>
        <Text
          style={[styles.contactResultName, { color: colors.title }]}
          numberOfLines={1}
        >
          {name}
        </Text>

        <Text
          style={[styles.contactResultMeta, { color: colors.text }]}
          numberOfLines={1}
        >
          {groupName || contact.phone || contact.email || tr("noDetails")}
        </Text>
      </View>

      {selected ? (
        <View
          style={[styles.selectedCheck, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="checkmark" size={14} color={colors.buttonText} />
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={17} color={colors.muted} />
      )}
    </TouchableOpacity>
  );
}

function EmptyContactResult({ colors }: { colors: SmartReminderColors }) {
  // Re-render when the language changes.
  useTranslation("reminders");
  return (
    <View
      style={[
        styles.emptyContactResult,
        {
          backgroundColor: colors.softCard,
          borderColor: colors.border,
        },
      ]}
    >
      <Ionicons name="people-outline" size={20} color={colors.muted} />

      <Text style={[styles.emptyContactText, { color: colors.text }]}>
        {tr("noContacts")}
      </Text>
    </View>
  );
}

function SegmentButton({
  label,
  selected,
  colors,
  onPress,
}: {
  label: string;
  selected: boolean;
  colors: SmartReminderColors;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.segmentButton,
        { backgroundColor: selected ? colors.primary : "transparent" },
      ]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Text
        style={[
          styles.segmentText,
          { color: selected ? colors.buttonText : colors.text },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function OptionPill({
  label,
  active,
  colors,
  onPress,
}: {
  label: string;
  active: boolean;
  colors: SmartReminderColors;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.optionPill,
        {
          borderColor: active ? colors.primary : colors.border,
          backgroundColor: active ? colors.softPrimary : colors.softCard,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Text
        style={[
          styles.optionPillText,
          { color: active ? colors.primary : colors.text },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function FieldLabel({
  label,
  colors,
}: {
  label: string;
  colors: SmartReminderColors;
}) {
  return <Text style={[styles.smallLabel, { color: colors.text }]}>{label}</Text>;
}

function PickerButton({
  icon,
  label,
  value,
  colors,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  colors: SmartReminderColors;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.pickerButton,
        {
          borderColor: colors.border,
          backgroundColor: colors.softCard,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <View style={styles.pickerButtonLeft}>
        <View style={[styles.pickerIcon, { backgroundColor: colors.softPrimary }]}>
          <Ionicons name={icon} size={18} color={colors.primary} />
        </View>

        <View style={styles.pickerTextWrap}>
          <Text style={[styles.pickerButtonLabel, { color: colors.text }]}>
            {label}
          </Text>

          <Text
            style={[styles.pickerButtonValue, { color: colors.title }]}
            numberOfLines={1}
          >
            {value}
          </Text>
        </View>
      </View>

      <Ionicons name="chevron-down" size={18} color={colors.muted} />
    </TouchableOpacity>
  );
}

function PickerDoneButton({
  colors,
  onPress,
}: {
  colors: SmartReminderColors;
  onPress: () => void;
}) {
  // Re-render when the language changes.
  useTranslation("reminders");
  return (
    <TouchableOpacity
      style={[styles.donePickerButton, { backgroundColor: colors.button }]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Text style={[styles.donePickerButtonText, { color: colors.buttonText }]}>
        {tr("done")}
      </Text>
    </TouchableOpacity>
  );
}

function ThemedInput({
  colors,
  style,
  ...props
}: TextInputProps & {
  colors: SmartReminderColors;
}) {
  return (
    <TextInput
      {...props}
      placeholderTextColor={colors.muted}
      style={[
        styles.input,
        {
          backgroundColor: colors.softCard,
          borderColor: colors.border,
          color: colors.title,
        },
        style,
      ]}
    />
  );
}

function Divider({ colors }: { colors: SmartReminderColors }) {
  return <View style={[styles.divider, { backgroundColor: colors.border }]} />;
}

/* helpers */

function makeSmartReminderColors(settings: any): SmartReminderColors {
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
    shadow: settings.themeMode === "dark" ? "#000000" : "#6F3D2E",
  };
}

function normalizeContactsResponse(data: any): Contact[] {
  if (Array.isArray(data)) return data;

  return data?.results ?? [];
}

function fullName(contact?: Contact | null) {
  if (!contact) return "";

  return `${contact.first_name || ""} ${contact.last_name || ""}`.trim();
}

function getInitials(name?: string | null) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();

  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function todayStart() {
  const date = new Date();

  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function defaultTimeDate() {
  const date = new Date();

  date.setHours(9, 0, 0, 0);

  return date;
}

function toYMD(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function toTimeOfDay(date: Date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}

function formatDateForUser(date: Date) {
  return date.toLocaleDateString(i18n.language, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTimeForUser(date: Date) {
  return date.toLocaleTimeString(i18n.language, {
    hour: "2-digit",
    minute: "2-digit",
  });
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
  keyboardRoot: {
    flex: 1,
  },

  root: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 90,
    gap: 12,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingText: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: "800",
  },

  compactHeader: {
    minHeight: 154,
    borderRadius: 28,
    padding: 16,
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

  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  headerCircleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },

  headerPill: {
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  headerPillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },

  headerMainRow: {
    marginTop: 18,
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
    fontSize: 26,
    lineHeight: 31,
    fontWeight: "900",
    marginTop: 3,
  },

  headerSubtitle: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
    marginTop: 2,
  },

  card: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 15,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  sectionTitleRow: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },

  sectionIconBubble: {
    width: 30,
    height: 30,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: -0.1,
  },

  contactSearchBox: {
    minHeight: 50,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
  },

  contactSearchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: "700",
    paddingVertical: Platform.OS === "ios" ? 12 : 8,
  },

  contactResults: {
    marginTop: 10,
    gap: 8,
  },

  selectedContactBox: {
    minHeight: 66,
    borderRadius: 22,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  selectedPhoto: {
    width: 42,
    height: 42,
    borderRadius: 17,
  },

  changeContactButton: {
    minHeight: 32,
    borderRadius: 999,
    paddingHorizontal: 11,
    alignItems: "center",
    justifyContent: "center",
  },

  changeContactText: {
    fontSize: 12,
    fontWeight: "900",
  },

  contactResultRow: {
    minHeight: 66,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  contactPhoto: {
    width: 40,
    height: 40,
    borderRadius: 17,
  },

  contactAvatar: {
    width: 42,
    height: 42,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },

  contactAvatarText: {
    fontSize: 13,
    fontWeight: "900",
  },

  contactResultTextWrap: {
    flex: 1,
    minWidth: 0,
  },

  contactResultName: {
    fontSize: 14,
    fontWeight: "900",
  },

  contactResultMeta: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    opacity: 0.72,
    marginTop: 2,
  },

  selectedCheck: {
    width: 26,
    height: 26,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyContactResult: {
    minHeight: 68,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },

  emptyContactText: {
    fontSize: 12,
    fontWeight: "800",
    opacity: 0.72,
  },

  input: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: "700",
  },

  textArea: {
    minHeight: 98,
    paddingTop: 12,
    lineHeight: 21,
  },

  divider: {
    height: 1,
    marginVertical: 18,
  },

  segment: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 999,
    marginBottom: 12,
  },

  segmentButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },

  segmentText: {
    fontSize: 12,
    fontWeight: "900",
  },

  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  optionPill: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  optionPillText: {
    fontSize: 12,
    fontWeight: "900",
  },

  customDateBox: {
    marginTop: 2,
  },

  smallLabel: {
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 7,
    opacity: 0.76,
  },

  timeSection: {
    marginTop: 14,
  },

  pickerButton: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  pickerButtonLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  pickerIcon: {
    width: 36,
    height: 36,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },

  pickerTextWrap: {
    flex: 1,
    minWidth: 0,
  },

  pickerButtonLabel: {
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
    opacity: 0.68,
  },

  pickerButtonValue: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "900",
    marginTop: 1,
  },

  pickerWrap: {
    marginTop: 12,
  },

  donePickerButton: {
    minHeight: 42,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },

  donePickerButtonText: {
    fontSize: 14,
    fontWeight: "900",
  },

  previewCard: {
    minHeight: 74,
    borderRadius: 24,
    borderWidth: 1,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  previewIcon: {
    width: 42,
    height: 42,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },

  previewTextWrap: {
    flex: 1,
    minWidth: 0,
  },

  previewLabel: {
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
    opacity: 0.68,
  },

  previewText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "900",
    marginTop: 1,
  },

  actionsRow: {
    flexDirection: "row",
    gap: 10,
  },

  secondaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  secondaryButtonText: {
    fontSize: 14,
    fontWeight: "900",
  },

  saveButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },

  saveButtonDisabled: {
    opacity: 0.6,
  },

  saveButtonText: {
    fontSize: 14,
    fontWeight: "900",
  },

  successOverlay: {
    flex: 1,
    backgroundColor: "rgba(20, 14, 10, 0.42)",
    justifyContent: "flex-end",
  },

  successSheet: {
    marginHorizontal: 12,
    marginBottom: Platform.OS === "ios" ? 28 : 26,
    borderRadius: 30,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: Platform.OS === "android" ? 24 : 18,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },

  successIcon: {
    width: 62,
    height: 62,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },

  successTitle: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: "900",
    textAlign: "center",
  },

  successMessage: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "700",
    textAlign: "center",
    opacity: 0.76,
    marginTop: 6,
  },

  successPreview: {
    width: "100%",
    minHeight: 56,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginTop: 16,
  },

  successPreviewText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "800",
  },

  successActions: {
    width: "100%",
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
    marginBottom: Platform.OS === "android" ? 8 : 0,
  },

  successSecondaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  successSecondaryText: {
    fontSize: 14,
    fontWeight: "900",
  },

  successPrimaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  successPrimaryText: {
    fontSize: 14,
    fontWeight: "900",
  },
});