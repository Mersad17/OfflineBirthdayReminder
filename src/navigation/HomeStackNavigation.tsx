// navigation/HomeStack.tsx
import { useTranslation } from "react-i18next";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import HomeScreen from "../screens/Home/HomeScreen";
import ContactsScreen from "../screens/Contacts/ContactsScreen";
import AddContactScreen from "../screens/Contacts/AddContactScreen";
import ContactDetailScreen from "../screens/Contacts/ContactDetailScreen";
import EventDetails from "../screens/Events/EventDetails";
import AddEventScreen from "../screens/Events/AddEventScreen";
import EditEventScreen from "../screens/Events/EditEventScreen";
import EditContactScreen from "../screens/Contacts/EditContactScreen";
import LogInteractionScreen from "../screens/Interactions/LogInteractionScreen";
import InteractionsHistoryScreen from "../screens/Interactions/InteractionsHistoryScreen";
import AddSmartReminderScreen from "../screens/Reminders/AddSmartReminderScreen";
import QuickNoteScreen from "../screens/Contacts/QuickNotesScreen";
import PlanAccessScreen from "../screens/Settings/PlanAccessScreen";

import { useAppearance } from "../appearance/AppearanceContext";
import { AppId } from "../contacts/types";
import { Interaction } from "../interactions/types";

export type HomeStackParamList = {
  HomeScreen: undefined;

  ContactsList: undefined;
  AddContact: undefined;

  ContactDetail: {
    contactId: AppId;
    contactName?: string;
  };

  EditContact: {
    contactId: AppId;
  };

  AddEvent: {
    contactId: AppId;
    contactName: string;
  };

  EventDetails: {
    eventId: AppId;
    eventTitle?: string;
    from: string;
    contactId?: AppId;
  };

  EditEvent: {
    eventId: AppId;
    eventTitle?: string;
    from: string;
    contactId?: AppId;
  };

  AddReminder: {
    contactId?: AppId;
    contactName?: string;
    note?: string;
  };

  QuickNote: {
    contactId: AppId;
    contactName?: string;
  };

  LogInteraction: {
    contactId: AppId;
    interaction?: Interaction;
  };

  InteractionsHistory: {
    contactId: AppId;
  };

  PlanAccess: undefined;
};

const HomeStack = createNativeStackNavigator<HomeStackParamList>();

export default function HomeStackNavigator() {
  const { t } = useTranslation("nav");
  const { settings } = useAppearance();

  return (
    <HomeStack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: settings.cardColor,
        },
        headerTintColor: settings.titleColor,
        headerTitleStyle: {
          fontWeight: "700",
        },
        headerShadowVisible: false,
      }}
    >
      <HomeStack.Screen
        name="HomeScreen"
        component={HomeScreen}
        options={{ headerShown: false }}
      />

      <HomeStack.Screen
        name="ContactsList"
        component={ContactsScreen}
        options={{ headerShown: false }}
      />

      <HomeStack.Screen
        name="AddContact"
        component={AddContactScreen}
        options={{ title: t("titles.addPerson") }}
      />

      <HomeStack.Screen
        name="ContactDetail"
        component={ContactDetailScreen}
        options={{ title: t("titles.person") }}
      />

      <HomeStack.Screen
        name="EditContact"
        component={EditContactScreen}
        options={{ title: t("titles.editPerson") }}
      />

      <HomeStack.Screen
        name="AddEvent"
        component={AddEventScreen}
        options={{ title: t("titles.addEvent") }}
      />

      <HomeStack.Screen
        name="EventDetails"
        component={EventDetails}
        options={{ title: t("titles.eventDetails") }}
      />

      <HomeStack.Screen
        name="EditEvent"
        component={EditEventScreen}
        options={{ title: t("titles.editEvent") }}
      />

      <HomeStack.Screen
        name="AddReminder"
        component={AddSmartReminderScreen}
        options={{ title: t("titles.smartReminder") }}
      />

      <HomeStack.Screen
        name="QuickNote"
        component={QuickNoteScreen}
        options={{ title: t("titles.quickNote") }}
      />

      <HomeStack.Screen
        name="LogInteraction"
        component={LogInteractionScreen}
        options={{ title: t("titles.logTalk") }}
      />

      <HomeStack.Screen
        name="InteractionsHistory"
        component={InteractionsHistoryScreen}
        options={{ title: t("titles.talks") }}
      />

      <HomeStack.Screen
        name="PlanAccess"
        component={PlanAccessScreen}
        options={{ title: t("titles.plan") }}
      />
    </HomeStack.Navigator>
  );
}