import { showToast } from "../../components/ui";
import { useTranslation } from "react-i18next";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { TouchableOpacity, choiceA11y } from "../../components/ui";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

import {
  createContact,
  createContactGroup,
  createContactTag,
  fetchContactGroups,
  fetchContactTags,
} from "../../contacts/repository";
import { AppId, ContactGroup, ContactTag } from "../../contacts/types";
import { Screen } from "../../components/Screen";
import { useAppearance } from "../../appearance/AppearanceContext";
import {
  DEFAULT_GROUP_COLOR,
  DEFAULT_GROUP_ICON,
  DEFAULT_TAG_COLOR,
  GROUP_ICONS,
  LABEL_COLORS,
} from "../../lib/groupTagOptions";

type Props = {
  navigation: any;
};

type AddContactColors = {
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
  softText: string;
  danger: string;
  warning: string;
  shadow: string;
};

export default function AddContactScreen({ navigation }: Props) {
  const { t } = useTranslation("people");
  const { settings } = useAppearance();
  const colors = useMemo(() => makeAddContactColors(settings), [settings]);

  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [birthday, setBirthday] = useState("");
  const [birthdayDate, setBirthdayDate] = useState<Date | undefined>(undefined);
  const [showBirthdayPicker, setShowBirthdayPicker] = useState(false);

  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const [photoUri, setPhotoUri] = useState<string | null>(null);

  const [groups, setGroups] = useState<ContactGroup[]>([]);
  const [tags, setTags] = useState<ContactTag[]>([]);

  const [selectedGroupId, setSelectedGroupId] = useState<AppId | null>(null);
  const [groupSearch, setGroupSearch] = useState("");

  const [tagSearch, setTagSearch] = useState("");
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [tagColorsByName, setTagColorsByName] = useState<Record<string, string>>(
    {}
  );

  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showTagModal, setShowTagModal] = useState(false);

  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupColor, setNewGroupColor] = useState(DEFAULT_GROUP_COLOR);
  const [newGroupIcon, setNewGroupIcon] =
    useState<(typeof GROUP_ICONS)[number]>(DEFAULT_GROUP_ICON);

  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState(DEFAULT_TAG_COLOR);

  const [creatingGroup, setCreatingGroup] = useState(false);
  const [creatingTag, setCreatingTag] = useState(false);

  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    async function loadRelationshipData() {
      try {
        const [groupData, tagData] = await Promise.all([
          fetchContactGroups(),
          fetchContactTags(),
        ]);

        setGroups(groupData);
        setTags(tagData);

        setTagColorsByName(
          tagData.reduce((acc: Record<string, string>, tag: ContactTag) => {
            acc[tag.name.toLowerCase()] =
              tag.color || settings.primaryColor;

            return acc;
          }, {})
        );
      } catch (error) {
        console.log("Failed to load relationship data:", error);
      }
    }

    loadRelationshipData();
  }, [settings.primaryColor]);

  const selectedGroup = useMemo(() => {
    if (!selectedGroupId) return null;

    return groups.find((group) => group.id === selectedGroupId) || null;
  }, [groups, selectedGroupId]);

  const filteredGroups = useMemo(() => {
    const query = groupSearch.trim().toLowerCase();

    if (!query) return [];

    return groups.filter((group) => group.name.toLowerCase().includes(query));
  }, [groups, groupSearch]);

  const exactGroupExists = useMemo(() => {
    const query = groupSearch.trim().toLowerCase();

    if (!query) return true;

    return groups.some((group) => group.name.toLowerCase() === query);
  }, [groups, groupSearch]);

  const filteredTagSuggestions = useMemo(() => {
    const query = tagSearch.trim().toLowerCase();

    if (!query) return [];

    return tags
      .filter((tag) => tag.name.toLowerCase().includes(query))
      .filter(
        (tag) =>
          !tagNames.some(
            (selected) => selected.toLowerCase() === tag.name.toLowerCase()
          )
      )
      .slice(0, 8);
  }, [tags, tagSearch, tagNames]);

  const exactTagExists = useMemo(() => {
    const query = tagSearch.trim().toLowerCase();

    if (!query) return true;

    return tags.some((tag) => tag.name.toLowerCase() === query);
  }, [tags, tagSearch]);

  function formatDate(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function openBirthdayPicker() {
    setShowBirthdayPicker(true);
  }

  function onBirthdayChange(_: DateTimePickerEvent, date?: Date) {
    if (Platform.OS === "android") {
      setShowBirthdayPicker(false);
    }

    if (!date) return;

    setBirthdayDate(date);
    setBirthday(formatDate(date));
  }

  async function pickPhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        t("form.permissionTitle"),
        t("form.permissionPhoto")
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });

    if (!result.canceled && result.assets.length > 0) {
      setPhotoUri(result.assets[0].uri);
    }
  }

  function openCreateGroupModalFromSearch() {
    const cleanName = groupSearch.trim();

    if (cleanName) {
      setNewGroupName(cleanName);
    }

    setShowGroupModal(true);
  }

  function openCreateTagModalFromSearch() {
    const cleanName = tagSearch.trim();

    if (cleanName) {
      setNewTagName(cleanName);
    }

    setShowTagModal(true);
  }

  function addExistingTag(tag: ContactTag) {
    const alreadySelected = tagNames.some(
      (name) => name.toLowerCase() === tag.name.toLowerCase()
    );

    if (alreadySelected) {
      setTagSearch("");
      return;
    }

    setTagNames((prev) => [...prev, tag.name]);

    setTagColorsByName((prev) => ({
      ...prev,
      [tag.name.toLowerCase()]: tag.color || colors.primary,
    }));

    setTagSearch("");
  }

  function removeTag(tagToRemove: string) {
    setTagNames((prev) => prev.filter((tag) => tag !== tagToRemove));
  }

  async function handleCreateGroup() {
    const cleanName = newGroupName.trim();

    if (!cleanName) {
      Alert.alert(t("form.nameRequired"), t("form.groupNameRequired"));
      return;
    }

    setCreatingGroup(true);

    try {
      const group = await createContactGroup({
        name: cleanName,
        color: newGroupColor,
        icon: newGroupIcon,
      });

      const groupWithStyle = {
        ...group,
        color: group.color || newGroupColor,
        icon: group.icon || newGroupIcon,
      };

      setGroups((prev) => [...prev, groupWithStyle]);
      setSelectedGroupId(groupWithStyle.id);
      setGroupSearch("");

      setNewGroupName("");
      setNewGroupColor(DEFAULT_GROUP_COLOR);
      setNewGroupIcon(DEFAULT_GROUP_ICON);

      setShowGroupModal(false);
    } catch (error: any) {
      Alert.alert(
        t("form.createGroup"),
        error?.message || t("form.couldNotCreateGroup")
      );
    } finally {
      setCreatingGroup(false);
    }
  }

  async function handleCreateTag() {
    const cleanName = newTagName.trim();

    if (!cleanName) {
      Alert.alert(t("form.nameRequired"), t("form.tagNameRequired"));
      return;
    }

    const alreadySelected = tagNames.some(
      (tag) => tag.toLowerCase() === cleanName.toLowerCase()
    );

    setCreatingTag(true);

    try {
      const createdTag = await createContactTag({
        name: cleanName,
        color: newTagColor,
      });

      const finalTagName = createdTag.name || cleanName;
      const finalTagColor = createdTag.color || newTagColor;

      const tagWithStyle = {
        ...createdTag,
        name: finalTagName,
        color: finalTagColor,
      };

      setTags((prev) => {
        const exists = prev.some(
          (tag) => tag.name.toLowerCase() === finalTagName.toLowerCase()
        );

        if (exists) return prev;

        return [tagWithStyle, ...prev];
      });

      setTagColorsByName((prev) => ({
        ...prev,
        [finalTagName.toLowerCase()]: finalTagColor,
      }));

      if (!alreadySelected) {
        setTagNames((prev) => [...prev, finalTagName]);
      }

      setNewTagName("");
      setNewTagColor(DEFAULT_TAG_COLOR);
      setTagSearch("");
      setShowTagModal(false);
    } catch (error: any) {
      Alert.alert(
        t("form.createTag"),
        error?.message || t("form.couldNotCreateTag")
      );
    } finally {
      setCreatingTag(false);
    }
  }

  async function onSubmit() {
    if (!first.trim()) {
      Alert.alert(t("form.nameRequired"), t("form.firstNameRequired"));
      return;
    }

    setSaving(true);

    try {
      await createContact({
        first_name: first.trim(),
        last_name: last.trim() || null,
        birthday: birthday || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        short_description: shortDescription.trim() || undefined,
        photo_uri: photoUri || undefined,
        is_favorite: null,
        group: selectedGroupId,
        tag_names: tagNames,
      });

      showToast(t("form.created", { name: first.trim() }));
      navigation.goBack();
    } catch (error: unknown) {
      console.log("CREATE CONTACT ERROR FULL:", error);

      const message =
        error instanceof Error
          ? error.message
          : typeof error === "string"
          ? error
          : t("form.createFailed");

      Alert.alert(t("form.createFailedTitle"), message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.keyboardRoot, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
    >
      <Screen scroll>
        <View style={[styles.root, { backgroundColor: colors.background }]}>
          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <LinearGradient
              colors={
                [
                  colors.primary,
                  colors.button,
                ] as [string, string]
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroCard}
            >
              <View style={styles.heroGlowOne} />
              <View style={styles.heroGlowTwo} />



              <View style={styles.heroBody}>
               
                <Text style={styles.heroTitle}>{t("form.heroTitle")}</Text>

                <Text style={styles.heroSubtitle}>
                  {t("form.heroSubtitle")}
                </Text>
              </View>
            </LinearGradient>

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
                icon="image-outline"
                title={t("form.photo")}
                colors={colors}
              />

              <View style={styles.photoRow}>
                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={styles.photo} />
                ) : (
                  <View
                    style={[
                      styles.photoPlaceholder,
                      {
                        backgroundColor: colors.softCard,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name="person-outline"
                      size={24}
                      color={colors.text}
                    />
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.photoButton,
                    { backgroundColor: colors.softPrimary },
                  ]}
                  onPress={pickPhoto}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name="camera-outline"
                    size={17}
                    color={colors.primary}
                  />

                  <Text
                    style={[
                      styles.photoButtonText,
                      { color: colors.primary },
                    ]}
                  >
                    {photoUri ? t("form.changePhoto") : t("form.addPhoto")}
                  </Text>
                </TouchableOpacity>
              </View>

              <Divider colors={colors} />

              <SectionTitle
                icon="person-outline"
                title={t("form.basicInfo")}
                colors={colors}
              />

              <FieldGroup
                label={t("form.firstName")}
                colors={colors}
                required
              >
                <ThemedInput
                  value={first}
                  onChangeText={setFirst}
                  placeholder={t("form.firstNamePh")}
                  autoCapitalize="words"
                  returnKeyType="next"
                  colors={colors}
                />
              </FieldGroup>

              <FieldGroup label={t("form.lastName")} colors={colors}>
                <ThemedInput
                  value={last}
                  onChangeText={setLast}
                  placeholder={t("form.lastNamePh")}
                  autoCapitalize="words"
                  returnKeyType="next"
                  colors={colors}
                />
              </FieldGroup>

              <FieldGroup
                label={t("form.shortDescription")}
                hint={t("form.optional")}
                colors={colors}
              >
                <ThemedInput
                  value={shortDescription}
                  onChangeText={setShortDescription}
                  placeholder={t("form.descriptionPh")}
                  autoCapitalize="sentences"
                  multiline
                  textAlignVertical="top"
                  style={styles.notesInput}
                  colors={colors}
                  onFocus={() => {
                    setTimeout(() => {
                      scrollRef.current?.scrollToEnd({ animated: true });
                    }, 150);
                  }}
                />
              </FieldGroup>

              <Divider colors={colors} />

              <SectionTitle
                icon="people-outline"
                title={t("form.relationship")}
                colors={colors}
              />

              <FieldGroup label={t("form.group")} colors={colors}>
                <ThemedInput
                  value={groupSearch}
                  onChangeText={setGroupSearch}
                  placeholder={t("form.searchGroup")}
                  autoCapitalize="words"
                  colors={colors}
                />

                <View style={styles.tagWrap}>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          selectedGroupId === null
                            ? colors.primary
                            : colors.softCard,
                        borderColor:
                          selectedGroupId === null
                            ? colors.primary
                            : colors.border,
                      },
                    ]}
                    onPress={() => setSelectedGroupId(null)}
                    activeOpacity={0.85}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color:
                            selectedGroupId === null
                              ? colors.buttonText
                              : colors.text,
                        },
                      ]}
                    >
                      {t("form.none")}
                    </Text>
                  </TouchableOpacity>

                  {selectedGroup ? (
                    <TouchableOpacity
                      style={[
                        styles.chip,
                        {
                          backgroundColor:
                            selectedGroup.color || colors.primary,
                          borderColor:
                            selectedGroup.color || colors.primary,
                        },
                      ]}
                      onPress={() => setSelectedGroupId(null)}
                      activeOpacity={0.85}
                    >
                      <View style={styles.chipInner}>
                        <Ionicons
                          name={(selectedGroup.icon || "people") as any}
                          size={14}
                          color="#FFFFFF"
                        />

                        <Text style={[styles.chipText, { color: "#FFFFFF" }]}>
                          {selectedGroup.name} ×
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {groupSearch.trim() ? (
                  <View style={styles.suggestionBox}>
                    {filteredGroups.map((group) => {
                      const active = selectedGroupId === group.id;
                      const groupColor = group.color || colors.primary;
                      const groupIcon = group.icon || "people";

                      return (
                        <TouchableOpacity
                          key={String(group.id)}
                          style={[
                            styles.suggestionChip,
                            {
                              backgroundColor: active
                                ? groupColor
                                : withOpacity(groupColor, "18"),
                              borderColor: withOpacity(groupColor, "35"),
                            },
                          ]}
                          onPress={() => {
                            setSelectedGroupId(group.id);
                            setGroupSearch("");
                          }}
                          activeOpacity={0.85}
                        >
                          <View style={styles.chipInner}>
                            <Ionicons
                              name={groupIcon as any}
                              size={14}
                              color={active ? "#FFFFFF" : groupColor}
                            />

                            <Text
                              style={[
                                styles.suggestionChipText,
                                {
                                  color: active ? "#FFFFFF" : groupColor,
                                },
                              ]}
                            >
                              {group.name}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}

                    {!exactGroupExists ? (
                      <TouchableOpacity
                        style={[
                          styles.suggestionChip,
                          {
                            backgroundColor: colors.softPrimary,
                            borderColor: withOpacity(colors.primary, "35"),
                          },
                        ]}
                        onPress={openCreateGroupModalFromSearch}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[
                            styles.suggestionChipText,
                            { color: colors.primary },
                          ]}
                        >
                          + Create “{groupSearch.trim()}”
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
              </FieldGroup>

              <FieldGroup label={t("form.tags")} colors={colors}>
                <ThemedInput
                  value={tagSearch}
                  onChangeText={setTagSearch}
                  placeholder={t("form.searchTag")}
                  autoCapitalize="none"
                  colors={colors}
                />

                {tagSearch.trim() ? (
                  <View style={styles.suggestionBox}>
                    {filteredTagSuggestions.map((tag) => {
                      const tagColor = tag.color || colors.primary;

                      return (
                        <TouchableOpacity
                          key={String(tag.id)}
                          style={[
                            styles.suggestionChip,
                            {
                              backgroundColor: withOpacity(tagColor, "18"),
                              borderColor: withOpacity(tagColor, "35"),
                            },
                          ]}
                          onPress={() => addExistingTag(tag)}
                          activeOpacity={0.85}
                        >
                          <Text
                            style={[
                              styles.suggestionChipText,
                              { color: tagColor },
                            ]}
                          >
                            #{tag.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}

                    {!exactTagExists ? (
                      <TouchableOpacity
                        style={[
                          styles.suggestionChip,
                          {
                            backgroundColor: colors.softPrimary,
                            borderColor: withOpacity(colors.primary, "35"),
                          },
                        ]}
                        onPress={openCreateTagModalFromSearch}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[
                            styles.suggestionChipText,
                            { color: colors.primary },
                          ]}
                        >
                          + Create “{tagSearch.trim()}”
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}

                <View style={styles.tagWrap}>
                  {tagNames.length > 0 ? (
                    tagNames.map((tag) => {
                      const tagColor =
                        tagColorsByName[tag.toLowerCase()] || colors.primary;

                      return (
                        <TouchableOpacity
                          key={tag}
                          style={[
                            styles.tagChip,
                            {
                              backgroundColor: withOpacity(tagColor, "18"),
                              borderColor: withOpacity(tagColor, "35"),
                            },
                          ]}
                          onPress={() => removeTag(tag)}
                          activeOpacity={0.85}
                        >
                          <Text
                            style={[
                              styles.tagChipText,
                              { color: tagColor },
                            ]}
                          >
                            #{tag} ×
                          </Text>
                        </TouchableOpacity>
                      );
                    })
                  ) : (
                    <Text
                      style={[
                        styles.emptyTagsText,
                        { color: colors.text },
                      ]}
                    >
                      {t("form.noTags")}
                    </Text>
                  )}
                </View>
              </FieldGroup>

              <Divider colors={colors} />

              <SectionTitle
                icon="calendar-outline"
                title={t("form.details")}
                colors={colors}
              />

              <FieldGroup
                label={t("form.birthday")}
                hint={t("form.tapToPick")}
                colors={colors}
              >
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={openBirthdayPicker}
                  style={[
                    styles.input,
                    styles.dateInput,
                    {
                      backgroundColor: colors.softCard,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dateText,
                      { color: birthday ? colors.title : colors.muted },
                    ]}
                  >
                    {birthday || t("form.pickDate")}
                  </Text>

                  <Ionicons
                    name="calendar-outline"
                    size={18}
                    color={colors.primary}
                  />
                </TouchableOpacity>

                {showBirthdayPicker ? (
                  <DateTimePicker
                    value={birthdayDate || new Date(1990, 0, 1)}
                    mode="date"
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    onChange={onBirthdayChange}
                    maximumDate={new Date()}
                  />
                ) : null}
              </FieldGroup>

              <FieldGroup label={t("form.email")} hint={t("form.optional")} colors={colors}>
                <ThemedInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="name@example.com"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  colors={colors}
                />
              </FieldGroup>

              <FieldGroup label={t("form.phone")} hint={t("form.optional")} colors={colors}>
                <ThemedInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+33 6 12 34 56 78"
                  keyboardType="phone-pad"
                  colors={colors}
                />
              </FieldGroup>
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
                  style={[
                    styles.secondaryButtonText,
                    { color: colors.text },
                  ]}
                >
                  {t("common:common.cancel")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  { backgroundColor: colors.button },
                  saving && styles.primaryButtonDisabled,
                ]}
                onPress={onSubmit}
                disabled={saving}
                activeOpacity={0.88}
              >
                {saving ? (
                  <ActivityIndicator color={colors.buttonText} />
                ) : (
                  <Text
                    style={[
                      styles.primaryButtonText,
                      { color: colors.buttonText },
                    ]}
                  >
                    {t("form.saveContact")}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>

          <CreateGroupModal
            visible={showGroupModal}
            name={newGroupName}
            color={newGroupColor}
            icon={newGroupIcon}
            creating={creatingGroup}
            colors={colors}
            onChangeName={setNewGroupName}
            onChangeColor={setNewGroupColor}
            onChangeIcon={setNewGroupIcon}
            onCancel={() => setShowGroupModal(false)}
            onSave={handleCreateGroup}
          />

          <CreateTagModal
            visible={showTagModal}
            name={newTagName}
            color={newTagColor}
            creating={creatingTag}
            colors={colors}
            onChangeName={setNewTagName}
            onChangeColor={setNewTagColor}
            onCancel={() => setShowTagModal(false)}
            onSave={handleCreateTag}
          />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function SectionTitle({
  icon,
  title,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  colors: AddContactColors;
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

function FieldGroup({
  label,
  hint,
  required,
  colors,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  colors: AddContactColors;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("people");
  return (
    <View style={styles.fieldGroup}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.title }]}>
          {label}
        </Text>

        {required ? (
          <Text style={[styles.requiredTag, { color: colors.primary }]}>
            {t("form.required")}
          </Text>
        ) : hint ? (
          <Text style={[styles.optionalTag, { color: colors.muted }]}>
            {hint}
          </Text>
        ) : null}
      </View>

      {children}
    </View>
  );
}

function ThemedInput({
  colors,
  style,
  ...props
}: TextInput["props"] & {
  colors: AddContactColors;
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

function Divider({ colors }: { colors: AddContactColors }) {
  return (
    <View
      style={[
        styles.divider,
        { backgroundColor: colors.border },
      ]}
    />
  );
}

function CreateGroupModal({
  visible,
  name,
  color,
  icon,
  creating,
  colors,
  onChangeName,
  onChangeColor,
  onChangeIcon,
  onCancel,
  onSave,
}: {
  visible: boolean;
  name: string;
  color: string;
  icon: (typeof GROUP_ICONS)[number];
  creating: boolean;
  colors: AddContactColors;
  onChangeName: (value: string) => void;
  onChangeColor: (value: string) => void;
  onChangeIcon: (value: (typeof GROUP_ICONS)[number]) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation("people");
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.modalEyebrow, { color: colors.primary }]}>
            GROUP
          </Text>

          <Text style={[styles.modalTitle, { color: colors.title }]}>
            {t("form.createGroup")}
          </Text>

          <Text style={[styles.modalSubtitle, { color: colors.text }]}>
            {t("form.groupHelp")}
          </Text>

          <ThemedInput
            value={name}
            onChangeText={onChangeName}
            placeholder={t("form.groupNamePh")}
            autoCapitalize="words"
            colors={colors}
          />

          <Text style={[styles.modalLabel, { color: colors.title }]}>
            {t("form.icon")}
          </Text>

          <View style={styles.optionWrap}>
            {GROUP_ICONS.map((item, choiceIndex) => {
              const active = icon === item;

              return (
                <TouchableOpacity
                  key={item}
                  {...choiceA11y("icon", choiceIndex, active)}
                  style={[
                    styles.iconOption,
                    {
                      backgroundColor: active
                        ? color
                        : withOpacity(color, "18"),
                      borderColor: active ? color : withOpacity(color, "30"),
                    },
                  ]}
                  onPress={() => onChangeIcon(item)}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name={item as any}
                    size={20}
                    color={active ? "#FFFFFF" : color}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.modalLabel, { color: colors.title }]}>
            {t("form.color")}
          </Text>

          <View style={styles.optionWrap}>
            {LABEL_COLORS.map((item, choiceIndex) => {
              const active = color === item;

              return (
                <TouchableOpacity
                  key={item}
                  {...choiceA11y("color", choiceIndex, active)}
                  style={[
                    styles.colorOption,
                    {
                      backgroundColor: item,
                      borderColor: active ? colors.title : "transparent",
                    },
                  ]}
                  onPress={() => onChangeColor(item)}
                  activeOpacity={0.85}
                >
                  {active ? (
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          <ModalActions
            creating={creating}
            colors={colors}
            saveColor={color}
            saveLabel={t("form.create")}
            creatingLabel={t("form.creating")}
            onCancel={onCancel}
            onSave={onSave}
          />
        </View>
      </View>
    </Modal>
  );
}

function CreateTagModal({
  visible,
  name,
  color,
  creating,
  colors,
  onChangeName,
  onChangeColor,
  onCancel,
  onSave,
}: {
  visible: boolean;
  name: string;
  color: string;
  creating: boolean;
  colors: AddContactColors;
  onChangeName: (value: string) => void;
  onChangeColor: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation("people");
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.modalEyebrow, { color: colors.primary }]}>
            TAG
          </Text>

          <Text style={[styles.modalTitle, { color: colors.title }]}>
            {t("form.createTag")}
          </Text>

          <Text style={[styles.modalSubtitle, { color: colors.text }]}>
            {t("form.tagHelp")}
          </Text>

          <ThemedInput
            value={name}
            onChangeText={onChangeName}
            placeholder={t("form.tagNamePh")}
            autoCapitalize="none"
            colors={colors}
          />

          <Text style={[styles.modalLabel, { color: colors.title }]}>
            {t("form.color")}
          </Text>

          <View style={styles.optionWrap}>
            {LABEL_COLORS.map((item, choiceIndex) => {
              const active = color === item;

              return (
                <TouchableOpacity
                  key={item}
                  {...choiceA11y("color", choiceIndex, active)}
                  style={[
                    styles.colorOption,
                    {
                      backgroundColor: item,
                      borderColor: active ? colors.title : "transparent",
                    },
                  ]}
                  onPress={() => onChangeColor(item)}
                  activeOpacity={0.85}
                >
                  {active ? (
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.tagPreviewRow}>
            <View
              style={[
                styles.tagChip,
                {
                  backgroundColor: withOpacity(color, "18"),
                  borderColor: withOpacity(color, "35"),
                },
              ]}
            >
              <Text style={[styles.tagChipText, { color }]}>
                #{name || "tag"}
              </Text>
            </View>
          </View>

          <ModalActions
            creating={creating}
            colors={colors}
            saveColor={color}
            saveLabel={t("form.create")}
            creatingLabel={t("form.creating")}
            onCancel={onCancel}
            onSave={onSave}
          />
        </View>
      </View>
    </Modal>
  );
}

function ModalActions({
  creating,
  colors,
  saveColor,
  saveLabel,
  creatingLabel,
  onCancel,
  onSave,
}: {
  creating: boolean;
  colors: AddContactColors;
  saveColor: string;
  saveLabel: string;
  creatingLabel: string;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation("people");
  return (
    <View style={styles.modalActions}>
      <TouchableOpacity
        style={[
          styles.modalCancelButton,
          {
            backgroundColor: colors.softCard,
            borderColor: colors.border,
          },
        ]}
        onPress={onCancel}
        disabled={creating}
        activeOpacity={0.85}
      >
        <Text style={[styles.modalCancelText, { color: colors.text }]}>
          {t("common:common.cancel")}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          styles.modalSaveButton,
          { backgroundColor: saveColor },
          creating && { opacity: 0.6 },
        ]}
        onPress={onSave}
        disabled={creating}
        activeOpacity={0.88}
      >
        {creating ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.modalSaveText}>{saveLabel}</Text>
        )}

        {creating ? (
          <Text style={styles.modalSaveText}>{creatingLabel}</Text>
        ) : null}
      </TouchableOpacity>
    </View>
  );
}

/* helpers */

function makeAddContactColors(settings: any): AddContactColors {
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
    softText: withOpacity(settings.textColor, "12"),
    danger: "#EE6A5E",
    warning: "#EBA55B",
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
  keyboardRoot: {
    flex: 1,
  },

  root: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 90,
  },

  heroCard: {
    borderRadius: 32,
    padding: 16,
    marginBottom: 12,
    overflow: "hidden",
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },

  heroGlowOne: {
    position: "absolute",
    top: -54,
    right: -42,
    width: 155,
    height: 155,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.16)",
  },

  heroGlowTwo: {
    position: "absolute",
    bottom: -70,
    left: -52,
    width: 165,
    height: 165,
    borderRadius: 86,
    backgroundColor: "rgba(255,255,255,0.10)",
  },

  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  heroCircleButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },

  heroPill: {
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

  heroPillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },

  heroBody: {
    marginTop: 25,
  },

  heroIconBubble: {
    width: 50,
    height: 50,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },

  heroTitle: {
    color: "#FFFFFF",
    fontSize: 30,
    lineHeight: 35,
    fontWeight: "900",
    letterSpacing: -0.4,
  },

  heroSubtitle: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "700",
    marginTop: 7,
    maxWidth: 320,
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

  photoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    marginBottom: 2,
  },

  photo: {
    width: 74,
    height: 74,
    borderRadius: 28,
  },

  photoPlaceholder: {
    width: 74,
    height: 74,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  photoButton: {
    flex: 1,
    minHeight: 45,
    borderRadius: 18,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },

  photoButtonText: {
    fontSize: 13,
    fontWeight: "900",
  },

  divider: {
    height: 1,
    marginVertical: 18,
  },

  fieldGroup: {
    marginBottom: 14,
  },

  labelRow: {
    minHeight: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
    gap: 10,
  },

  label: {
    fontSize: 13,
    fontWeight: "900",
  },

  requiredTag: {
    fontSize: 11,
    fontWeight: "900",
  },

  optionalTag: {
    fontSize: 11,
    fontWeight: "800",
  },

  input: {
    minHeight: 50,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: "700",
  },

  notesInput: {
    minHeight: 94,
    paddingTop: 12,
    lineHeight: 20,
  },

  dateInput: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  dateText: {
    fontSize: 14,
    fontWeight: "800",
  },

  actionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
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

  primaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },

  primaryButtonDisabled: {
    opacity: 0.6,
  },

  primaryButtonText: {
    fontSize: 14,
    fontWeight: "900",
  },

  chipInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  chipText: {
    fontSize: 12,
    fontWeight: "900",
  },

  tagWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },

  tagChip: {
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  tagChipText: {
    fontSize: 12,
    fontWeight: "900",
  },

  emptyTagsText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
    opacity: 0.7,
  },

  suggestionBox: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 9,
  },

  suggestionChip: {
    minHeight: 34,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },

  suggestionChipText: {
    fontSize: 12,
    fontWeight: "900",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(20, 14, 10, 0.52)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 22,
  },

  modalCard: {
    width: "100%",
    maxWidth: 390,
    borderRadius: 30,
    borderWidth: 1,
    padding: 18,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },

  modalEyebrow: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
  },

  modalTitle: {
    fontSize: 23,
    lineHeight: 28,
    fontWeight: "900",
    marginTop: 6,
  },

  modalSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "700",
    opacity: 0.76,
    marginTop: 6,
    marginBottom: 14,
  },

  modalLabel: {
    fontSize: 13,
    fontWeight: "900",
    marginTop: 16,
    marginBottom: 9,
  },

  optionWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  iconOption: {
    width: 42,
    height: 42,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  colorOption: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },

  tagPreviewRow: {
    marginTop: 16,
    flexDirection: "row",
  },

  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
  },

  modalCancelButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  modalCancelText: {
    fontSize: 14,
    fontWeight: "900",
  },

  modalSaveButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  modalSaveText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
  },
});