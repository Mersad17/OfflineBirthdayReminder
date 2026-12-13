import { useTranslation } from "react-i18next";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ContactsScreen from "../screens/Contacts/ContactsScreen";
import AddContactScreen from "../screens/Contacts/AddContactScreen";
import ContactDetailScreen from "../screens/Contacts/ContactDetailScreen";
import EventDetails from "../screens/Events/EventDetails";
import AddEventScreen from "../screens/Events/AddEventScreen";
import EditEventScreen from "../screens/Events/EditEventScreen";
import EditContactScreen from "../screens/Contacts/EditContactScreen";
import LogInteractionScreen from "../screens/Interactions/LogInteractionScreen";
import InteractionsHistoryScreen from "../screens/Interactions/InteractionsHistoryScreen";
import { Interaction } from "../interactions/types";
import { useAppearance } from "../appearance/AppearanceContext";
import { AppId } from "../contacts/types";
import AddSmartReminderScreen from "../screens/Reminders/AddSmartReminderScreen";
import QuickNoteScreen from "../screens/Contacts/QuickNotesScreen";
import AlbumDetailsScreen from "../screens/Albums/AlbumDetailsScreen";
import ImportContactsScreen from "../screens/Contacts/ImportContactsScreen";
export type ContactsStackParamList = {
  ContactsList: undefined;
  AddContact: undefined;
  ImportContacts: undefined;

  EditContact: { contactId: AppId };

 AddEvent:
  | {
      contactId?: AppId;
      contactName?: string;
      initialType?: 1 | 2 | 3 | 4 | 5 | 6;
      initialTitle?: string;
    }
  | undefined;
AddReminder: {
  contactId?: AppId;
  contactName?: string;
  note?: string;
  mode?: "reminder" | "ask_next_time";
  title?: string;
};
  ContactDetail: {
    contactId: AppId;
    contactName?: string;
  };

  EventDetails: {
    eventId: AppId;
    eventTitle?: string;
    from: string;
    contactId: AppId;
  };

  EditEvent: {
    eventId: AppId;
    eventTitle?: string;
    from: string;
    contactId: AppId;
  };

  LogInteraction: {
    contactId: AppId;
    interaction?: Interaction;
  };
QuickNote: {
  contactId: string | number;
  contactName?: string;
};
ContactAlbumDetails: {
  contactId: AppId;
  albumId: AppId;
  albumTitle?: string;
};
  InteractionsHistory: {
    contactId: AppId;
  };
 
};

const Stack = createNativeStackNavigator<ContactsStackParamList>();

export default function ContactsStack() {
  const { t } = useTranslation("nav");
  const { settings } = useAppearance();
  return (
    <Stack.Navigator
    screenOptions={{
      headerStyle: {
        backgroundColor: settings.cardColor, // 👈 HEADER BACKGROUND
      },
      headerTintColor: settings.titleColor,   // 👈 back button + title
      headerTitleStyle: {
        fontWeight: "700",
      },
      headerShadowVisible: false, // optional (iOS)
    }}
  >      
  <Stack.Screen name="ContactsList" component={ContactsScreen} options={{headerShown:false}} />
      <Stack.Screen name="AddContact" component={AddContactScreen} options={{ title: t("titles.addPerson") }} />
      <Stack.Screen name="ImportContacts" component={ImportContactsScreen} options={{ title: t("titles.importPhone") }} />
      <Stack.Screen name="AddEvent" component={AddEventScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ContactDetail" component={ContactDetailScreen} options={{ title: t("titles.person") }} />
      <Stack.Screen name="EditContact" component={EditContactScreen} options={{title: t("titles.editPerson")}}/>
      <Stack.Screen name="EventDetails" component={EventDetails} options={{ title: t("titles.eventDetails") }} />
      <Stack.Screen name="EditEvent" component={EditEventScreen} options={{ title: t("titles.editEvent") }} />
      <Stack.Screen name="AddReminder" component={AddSmartReminderScreen}  options={{ title: t("titles.smartReminder") }}/>
      <Stack.Screen name="QuickNote" component={QuickNoteScreen} options={{ title: t("titles.quickNote") }} />
      <Stack.Screen name="ContactAlbumDetails" component={AlbumDetailsScreen} options={{ title: t("titles.album") }} />
      <Stack.Screen name="LogInteraction" component={LogInteractionScreen} options={{ title: t("titles.logTalk") }} />

<Stack.Screen
  name="InteractionsHistory"
  component={InteractionsHistoryScreen}
  options={{ title: t("titles.talks") }}
/>

    </Stack.Navigator>
  );
}
