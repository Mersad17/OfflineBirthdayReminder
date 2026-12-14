// src/navigation/RootNavigator.tsx
import { useTranslation } from "react-i18next";
import React, { useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import AppTabs from "./AppTabs";
import AddContactScreen from "../screens/Contacts/AddContactScreen";
import AddEventScreen from "../screens/Events/AddEventScreen";
import AddSmartReminderScreen from "../screens/Reminders/AddSmartReminderScreen";
import ImportContactsScreen from "../screens/Contacts/ImportContactsScreen";
import WelcomeScreen from "../screens/Welcome/WelcomeScreen";
import { needsOnboarding } from "../settings/onboarding";

import { AppearanceProvider } from "../appearance/AppearanceContext";
import { useNavigationAppearance } from "../appearance/useNavigationAppearance";
import { AppId } from "../contacts/types";
import { AccessProvider } from "../access/AccessContext";


import { useNotificationTapNavigation } from "../notifications/notificationNavigation";
import { useReminderSync } from "../reminders/useReminderSync";
import { flushPendingNotificationNavigation, navigationRef } from "../notifications/navigationRef";
import { keepCachedContactPhotos } from "../contacts/repository";

export type RootStackParamList = {
  MainTabs: undefined;

  /** First-run welcome flow (also reachable from Settings) */
  Welcome: undefined;
  WelcomeImport: undefined;

  GlobalAddContact: undefined;

  GlobalAddReminder:
    | {
        contactId?: AppId;
        contactName?: string;
        note?: string;
        mode?: "reminder" | "ask_next_time";
        title?: string;
      }
    | undefined;

  GlobalAddEvent:
    | {
        contactId?: AppId;
        contactName?: string;
        initialType?: 1 | 2 | 3 | 4 | 5 | 6;
        initialTitle?: string;
      }
    | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  return (
    <AppearanceProvider>
      <AccessProvider>
        <NavigationWithAppearance />
      </AccessProvider>
    </AppearanceProvider>
  );
}

function NavigationWithAppearance() {
  const { t } = useTranslation("nav");
  const { navTheme } = useNavigationAppearance();

  useNotificationTapNavigation();
  useReminderSync();

  // Older versions kept picked photos in the cache: move them to safety
  useEffect(() => {
    keepCachedContactPhotos().catch((error) =>
      console.log("Keep cached contact photos failed:", error)
    );
  }, []);

  // Decide once on start: first-time users begin with the welcome flow
  const [startRoute, setStartRoute] = useState<"MainTabs" | "Welcome" | null>(null);

  useEffect(() => {
    let cancelled = false;
    void needsOnboarding().then((needed) => {
      if (!cancelled) setStartRoute(needed ? "Welcome" : "MainTabs");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!startRoute) return null;

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      onReady={flushPendingNotificationNavigation}
    >
      <Stack.Navigator initialRouteName={startRoute}>
        <Stack.Screen
          name="MainTabs"
          component={AppTabs}
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="Welcome"
          component={WelcomeScreen}
          options={{ headerShown: false, gestureEnabled: false }}
        />

        <Stack.Screen
          name="WelcomeImport"
          component={ImportContactsScreen as any}
          options={{ title: t("titles.importPhone") }}
        />

        <Stack.Screen
          name="GlobalAddContact"
          component={AddContactScreen}
          options={{
            title: t("titles.addPerson"),
            presentation: "modal",
          }}
        />

        <Stack.Screen
          name="GlobalAddReminder"
          component={AddSmartReminderScreen as any}
          options={{
            headerShown: false,
            presentation: "modal",
          }}
        />

        <Stack.Screen
          name="GlobalAddEvent"
          component={AddEventScreen as any}
          options={{
            headerShown: false,
            presentation: "modal",
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}