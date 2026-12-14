import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { haptics, TouchableOpacity, useReducedMotion } from "../components/ui";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import ContactsStack from "./ContactsStack";
import EventsStack from "./EventsStack";
import SettingsStack from "./SettingsStack";
import HomeStackNavigator from "./HomeStackNavigation";
import { useAppearance } from "../appearance/AppearanceContext";
import { useAccess } from "../access/AccessContext";
import { fetchContacts } from "../contacts/repository";
import { Contact } from "../contacts/types";
import { useAdvancedMode } from "../settings/advancedMode";

const Tab = createBottomTabNavigator();

type AddMenuColors = {
  card: string;
  title: string;
  text: string;
  primary: string;
  buttonText: string;
  border: string;
  softPrimary: string;
  softCard: string;
};

function EmptyAddScreen() {
  return null;
}

function withAlpha(color: string, alpha: string) {
  if (/^#[0-9A-Fa-f]{6}$/.test(color)) {
    return `${color}${alpha}`;
  }

  return color;
}

function makeAddMenuColors(settings: any): AddMenuColors {
  return {
    card: settings.cardColor,
    title: settings.titleColor,
    text: settings.textColor,
    primary: settings.primaryColor,
    buttonText: settings.buttonTextColor || "#FFFFFF",
    border: withAlpha(settings.textColor, "16"),
    softPrimary: withAlpha(settings.primaryColor, "14"),
    softCard: withAlpha(settings.textColor, "08"),
  };
}

export default function AppTabs() {
  const { settings } = useAppearance();
  const { checkCanCreateContact } = useAccess();
  const advancedMode = useAdvancedMode();
  const { t } = useTranslation("nav");

  const [addMenuVisible, setAddMenuVisible] = React.useState(false);
  const addTabNavigationRef = React.useRef<any>(null);

  const addMenuColors = React.useMemo(
    () => makeAddMenuColors(settings),
    [settings]
  );

  function openAddMenu(navigation: any) {
    addTabNavigationRef.current = navigation;
    setAddMenuVisible(true);
  }

  function closeAddMenu() {
    setAddMenuVisible(false);
  }

  function getTabNavigation() {
    return addTabNavigationRef.current;
  }

function getRootNavigation() {
  return (
    addTabNavigationRef.current?.getParent?.() ??
    addTabNavigationRef.current
  );
}
  async function goToAddContact() {
    closeAddMenu();

    const result = await checkCanCreateContact();

    if (!result.allowed) {
      Alert.alert(
        t("limit.title"),
        result.maxContacts === "unlimited"
          ? t("limit.unlimited")
          : t("limit.full", {
              count: result.activeContactCount,
              max: result.maxContacts,
            }),
        [{ text: t("common:common.ok"), style: "default" }]
      );

      return;
    }

    requestAnimationFrame(() => {
      const rootNavigation = getRootNavigation();
      rootNavigation?.navigate?.("GlobalAddContact");
    });
  }

function goToSmartReminder() {
  closeAddMenu();

  requestAnimationFrame(() => {
    const rootNavigation = getRootNavigation();

    rootNavigation?.navigate?.("GlobalAddReminder");
  });
}

function goToAskNextTime() {
  closeAddMenu();

  requestAnimationFrame(() => {
    const rootNavigation = getRootNavigation();

    rootNavigation?.navigate?.("GlobalAddReminder", {
      mode: "ask_next_time",
      title: t("addMenu.askNext"),
    });
  });
}

function goToAddEvent() {
  closeAddMenu();

  requestAnimationFrame(() => {
    const rootNavigation = getRootNavigation();

    rootNavigation?.navigate?.("GlobalAddEvent");
  });
}

function goToLogTalk(contactId: string) {
  closeAddMenu();

  requestAnimationFrame(() => {
    const tabNavigation = getTabNavigation();

    tabNavigation?.navigate?.("Home", {
      screen: "LogInteraction",
      params: { contactId },
      // Keep Home underneath so "back" returns to it.
      initial: false,
    });
  });
}

  return (
    <>
      <Tab.Navigator
        screenOptions={({ route }) => ({
           headerShown: false,
        lazy: true,
        freezeOnBlur: true,
          tabBarActiveTintColor: settings.primaryColor,
          tabBarInactiveTintColor: withAlpha(settings.textColor, "80"),
          tabBarStyle: {
            backgroundColor: settings.cardColor,
            borderTopColor: withAlpha(settings.textColor, "14"),
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: "700",
          },
          tabBarIcon: ({ color, size, focused }) => {
            let iconName: keyof typeof Ionicons.glyphMap;

            if (route.name === "Home") {
              iconName = focused ? "home" : "home-outline";
            } else if (route.name === "Contacts") {
              iconName = focused ? "people" : "people-outline";
            } else if (route.name === "Add") {
              return (
                <AddTabIcon open={addMenuVisible} color={settings.primaryColor} />
              );
            } else if (route.name === "Events") {
              iconName = focused ? "calendar" : "calendar-outline";
            } else {
              iconName = focused ? "settings" : "settings-outline";
            }

            return (
              <BouncyTabIcon focused={focused}>
                <Ionicons name={iconName} size={size} color={color} />
              </BouncyTabIcon>
            );
          },
        })}
        screenListeners={({ route }) => ({
          tabPress: () => {
            if (route.name === "Add") haptics.press();
            else haptics.select();
          },
        })}
      >
        <Tab.Screen
          name="Home"
          component={HomeStackNavigator}
          options={{ tabBarLabel: t("tabs.home") }}
        />

        <Tab.Screen
          name="Contacts"
          component={ContactsStack}
          options={{
            headerShown: false,
            tabBarLabel: t("tabs.people"),
          }}
        />

        <Tab.Screen
          name="Add"
          component={EmptyAddScreen}
          options={{
            tabBarLabel: "",
          }}
          listeners={({ navigation }) => ({
            tabPress: (event) => {
              event.preventDefault();
              openAddMenu(navigation);
            },
          })}
        />

        <Tab.Screen
          name="Events"
          component={EventsStack}
          options={{
            headerShown: false,
            tabBarLabel: t("tabs.calendar"),
          }}
        />

        <Tab.Screen
          name="Settings"
          component={SettingsStack}
          options={({ route }) => {
            const routeName = getFocusedRouteNameFromRoute(route) ?? "Settings";

            const hideOnScreens = [
              "Profile",
              "Appearance",
              "Notifications",
              "AppInfo",
            ];

            return {
              headerShown: false,
              tabBarLabel: t("tabs.settings"),
              tabBarStyle: hideOnScreens.includes(routeName)
                ? { display: "none" }
                : {
                    backgroundColor: settings.cardColor,
                    borderTopColor: withAlpha(settings.textColor, "14"),
                  },
            };
          }}
        />
      </Tab.Navigator>

      <CreateMenuModal
        visible={addMenuVisible}
        onClose={closeAddMenu}
        advancedMode={advancedMode}
        onAddContact={goToAddContact}
        onLogTalk={goToLogTalk}
        onAddEvent={goToAddEvent}
        onSmartReminder={goToSmartReminder}
        onAskNextTime={goToAskNextTime}
        colors={addMenuColors}
      />
    </>
  );
}

/** Pops a little when its tab becomes the selected one. */
function BouncyTabIcon({ focused, children }: { focused: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const wasFocused = useRef(focused);

  useEffect(() => {
    if (focused && !wasFocused.current && !reduced) {
      scale.setValue(0.82);
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 14,
        bounciness: 12,
      }).start();
    }
    wasFocused.current = focused;
  }, [focused, reduced, scale]);

  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

/** The round "+" button: turns into an "x" while the add menu is open. */
function AddTabIcon({ open, color }: { open: boolean; color: string }) {
  const reduced = useReducedMotion();
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      turn.setValue(open ? 1 : 0);
      return;
    }
    Animated.spring(turn, {
      toValue: open ? 1 : 0,
      useNativeDriver: true,
      speed: 16,
      bounciness: 8,
    }).start();
  }, [open, reduced, turn]);

  return (
    <Animated.View
      style={[
        styles.addTabIcon,
        {
          backgroundColor: color,
          shadowColor: color,
          transform: [
            {
              rotate: turn.interpolate({
                inputRange: [0, 1],
                outputRange: ["0deg", "45deg"],
              }),
            },
            {
              scale: turn.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [1, 1.12, 1],
              }),
            },
          ],
        },
      ]}
    >
      <Ionicons name="add" size={28} color="#FFFFFF" />
    </Animated.View>
  );
}

function CreateMenuModal({
  visible,
  advancedMode,
  onClose,
  onAddContact,
  onLogTalk,
  onAddEvent,
  onSmartReminder,
  onAskNextTime,
  colors,
}: {
  visible: boolean;
  advancedMode: boolean;
  onClose: () => void;
  onAddContact: () => void;
  onLogTalk: (contactId: string) => void;
  onAddEvent: () => void;
  onSmartReminder: () => void;
  onAskNextTime: () => void;
  colors: AddMenuColors;
}) {
  const { t } = useTranslation("nav");
  // "menu" shows the choices; "pickPerson" asks who you talked to.
  const [step, setStep] = React.useState<"menu" | "pickPerson">("menu");

  React.useEffect(() => {
    if (visible) setStep("menu");
  }, [visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={step === "pickPerson" ? () => setStep("menu") : onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.card }]}
          onPress={(event) => event.stopPropagation()}
        >
          <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />

          {step === "menu" ? (
            <>
              <Text style={[styles.sheetTitle, { color: colors.title }]}>
                {t("addMenu.title")}
              </Text>

              <View style={styles.actionList}>
                <CreateAction
                  icon="person-add-outline"
                  title={t("addMenu.newPerson")}
                  subtitle={t("addMenu.newPersonSub")}
                  onPress={onAddContact}
                  colors={colors}
                />

                <CreateAction
                  icon="chatbubbles-outline"
                  title={t("addMenu.talked")}
                  subtitle={t("addMenu.talkedSub")}
                  onPress={() => setStep("pickPerson")}
                  colors={colors}
                />

                <CreateAction
                  icon="gift-outline"
                  title={t("addMenu.date")}
                  subtitle={t("addMenu.dateSub")}
                  onPress={onAddEvent}
                  colors={colors}
                />

                {advancedMode ? (
                  <View style={styles.twoColumnRow}>
                    <SmallCreateAction
                      icon="notifications-outline"
                      title={t("addMenu.smartReminder")}
                      subtitle={t("addMenu.smartReminderSub")}
                      onPress={onSmartReminder}
                      colors={colors}
                    />

                    <SmallCreateAction
                      icon="chatbubble-ellipses-outline"
                      title={t("addMenu.askNext")}
                      subtitle={t("addMenu.askNextSub")}
                      onPress={onAskNextTime}
                      colors={colors}
                    />
                  </View>
                ) : null}
              </View>
            </>
          ) : (
            <PersonPicker
              colors={colors}
              onBack={() => setStep("menu")}
              onPick={(contact) => onLogTalk(String(contact.id))}
            />
          )}

          <TouchableOpacity
            style={[styles.cancelButton, { backgroundColor: colors.softCard }]}
            onPress={onClose}
            activeOpacity={0.85}
          >
            <Text style={[styles.cancelText, { color: colors.text }]}>
              {t("common:common.cancel")}
            </Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function PersonPicker({
  colors,
  onBack,
  onPick,
}: {
  colors: AddMenuColors;
  onBack: () => void;
  onPick: (contact: Contact) => void;
}) {
  const { t } = useTranslation("nav");
  const [search, setSearch] = React.useState("");
  const [people, setPeople] = React.useState<Contact[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const response: any = await fetchContacts({
          page: 1,
          search: search.trim() || undefined,
        });
        if (!cancelled) setPeople(response?.results ?? []);
      } catch (error) {
        console.log("Person picker load error", error);
        if (!cancelled) setPeople([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  return (
    <View>
      <View style={styles.pickerHeader}>
        <TouchableOpacity
          onPress={onBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t("common:common.back")}
        >
          <Ionicons name="chevron-back" size={24} color={colors.title} />
        </TouchableOpacity>
        <Text style={[styles.sheetTitle, styles.pickerTitle, { color: colors.title }]}>
          {t("addMenu.whoTalked")}
        </Text>
      </View>

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder={t("addMenu.searchName")}
        placeholderTextColor={withAlpha(colors.text, "88")}
        autoFocus
        style={[
          styles.searchInput,
          { color: colors.title, backgroundColor: colors.softCard, borderColor: colors.border },
        ]}
      />

      <View style={styles.pickerList}>
        {loading && people.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={styles.pickerLoading} />
        ) : people.length === 0 ? (
          <Text style={[styles.pickerEmpty, { color: colors.text }]}>
            {t("addMenu.noOneFound")}
          </Text>
        ) : (
          <FlatList
            data={people}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const name = [item.first_name, item.last_name].filter(Boolean).join(" ");

              return (
                <TouchableOpacity
                  style={[styles.personRow, { borderColor: colors.border }]}
                  onPress={() => onPick(item)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.personAvatar, { backgroundColor: colors.softPrimary }]}>
                    <Text style={[styles.personInitials, { color: colors.primary }]}>
                      {initialsOf(name)}
                    </Text>
                  </View>
                  <Text
                    style={[styles.personName, { color: colors.title }]}
                    numberOfLines={1}
                  >
                    {name || t("common:common.unnamed")}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.text} />
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>
    </View>
  );
}

function initialsOf(name: string) {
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

function CreateAction({
  icon,
  title,
  subtitle,
  onPress,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
  colors: AddMenuColors;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.actionRow,
        {
          backgroundColor: colors.softPrimary,
          borderColor: withAlpha(colors.primary, "26"),
        },
      ]}
      onPress={onPress}
      activeOpacity={0.86}
    >
      <View
        style={[
          styles.actionIcon,
          { backgroundColor: withAlpha(colors.primary, "18") },
        ]}
      >
        <Ionicons name={icon} size={23} color={colors.primary} />
      </View>

      <View style={styles.actionTextWrap}>
        <Text style={[styles.actionTitle, { color: colors.title }]}>
          {title}
        </Text>

        <Text style={[styles.actionSubtitle, { color: colors.text }]}>
          {subtitle}
        </Text>
      </View>

      <View
        style={[
          styles.actionArrow,
          { backgroundColor: withAlpha(colors.primary, "12") },
        ]}
      >
        <Ionicons name="chevron-forward" size={18} color={colors.primary} />
      </View>
    </TouchableOpacity>
  );
}

function SmallCreateAction({
  icon,
  title,
  subtitle,
  onPress,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
  colors: AddMenuColors;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.smallAction,
        {
          backgroundColor: colors.softCard,
          borderColor: colors.border,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.86}
    >
      <View
        style={[
          styles.smallActionIcon,
          { backgroundColor: colors.softPrimary },
        ]}
      >
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>

      <Text
        style={[styles.smallActionTitle, { color: colors.title }]}
        numberOfLines={1}
      >
        {title}
      </Text>

      <Text
        style={[styles.smallActionSubtitle, { color: colors.text }]}
        numberOfLines={1}
      >
        {subtitle}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  addTabIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    marginTop: Platform.OS === "android" ? 2 : 0,
    shadowOpacity: 0.32,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },

  overlay: {
    flex: 1,
    backgroundColor: "rgba(20, 14, 10, 0.48)",
    justifyContent: "flex-end",
  },

  sheet: {
    marginHorizontal: 12,
    marginBottom: Platform.OS === "ios" ? 28 : 18,
    borderRadius: 30,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },

  sheetHandle: {
    alignSelf: "center",
    width: 44,
    height: 5,
    borderRadius: 999,
    marginBottom: 16,
  },





  sheetTitle: {
    fontSize: 23,
    lineHeight: 28,
    fontWeight: "900",
  },


  actionList: {
    gap: 10,
    marginTop: 14,
  },

  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },

  pickerTitle: {
    flex: 1,
  },

  searchInput: {
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: "600",
  },

  pickerList: {
    height: 300,
    marginTop: 10,
  },

  pickerLoading: {
    marginTop: 24,
  },

  pickerEmpty: {
    textAlign: "center",
    marginTop: 24,
    fontSize: 14,
    fontWeight: "600",
  },

  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    borderBottomWidth: 1,
  },

  personAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  personInitials: {
    fontSize: 13,
    fontWeight: "900",
  },

  personName: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
  },

  actionRow: {
    minHeight: 76,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 12,
    gap: 12,
  },

  actionIcon: {
    width: 46,
    height: 46,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  actionTextWrap: {
    flex: 1,
    minWidth: 0,
  },

  actionTitle: {
    fontSize: 16,
    fontWeight: "900",
  },

  actionSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "600",
    marginTop: 3,
    opacity: 0.78,
  },

  actionArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },

  twoColumnRow: {
    flexDirection: "row",
    gap: 10,
  },

  smallAction: {
    flex: 1,
    minHeight: 104,
    borderRadius: 22,
    borderWidth: 1,
    padding: 12,
  },

  smallActionIcon: {
    width: 38,
    height: 38,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },

  smallActionTitle: {
    fontSize: 14,
    fontWeight: "900",
  },

  smallActionSubtitle: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    marginTop: 3,
    opacity: 0.72,
  },

  cancelButton: {
    height: 48,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },

  cancelText: {
    fontSize: 14,
    fontWeight: "900",
  },
});