import { useTranslation } from "react-i18next";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SettingsScreen from "../screens/Settings/SettingsScreen";
import NotificationsScreen from "../screens/Settings/NotificationsScreen";
import AppInfoScreen from "../screens/Settings/AppInfoScreen";
import AppearanceScreen from "../screens/Settings/AppearanceScreen";
import ReportBugScreen from "../screens/Settings/ReportBugScreen";
import FeedbackScreen from "../screens/Settings/FeedBackScreen";
import { useAppearance } from "../appearance/AppearanceContext";
import LanguageScreen from "../screens/Settings/LanguageScreen";
import ManageGroupsTagsScreen from "../screens/Settings/ManageGroupsTagsScreen";
import BackupScreen from "../screens/Settings/BackupScreen";
import LocalFirstScreen from "../screens/Settings/LocalFirstScreen";
import PlanAccessScreen from "../screens/Settings/PlanAccessScreen";
import DefaultRemindersScreen from "../screens/Settings/DefaultRemindersScreen";
import ImportContactsScreen from "../screens/Contacts/ImportContactsScreen";
export type SettingsStackParamsList ={
    SettingsHome: undefined;
    Profile:undefined;
    PasswordAndSecurity:undefined;
    Appearance: undefined;
    Notifications: undefined;
    AppInfo: undefined;
    ReportBug: undefined;
    Language: undefined;
    Feedback: undefined;
    ManageGroupsTags: undefined;
    Backup: undefined;
    LocalFirst: undefined;
      PlanAccess: undefined;
    DefaultReminders: undefined;
    ImportContacts: undefined;
}

const Stack = createNativeStackNavigator<SettingsStackParamsList>()
export default function SettingsStack(){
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
            <Stack.Screen name="SettingsHome" component={SettingsScreen} options={{headerShown:false}}/>
            <Stack.Screen name="Appearance" component={AppearanceScreen} options={{ title: t("titles.appearance") }}/>
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: t("titles.notifications") }}/>
            <Stack.Screen name="ReportBug" component={ReportBugScreen} options={{ title: t("titles.reportBug") }}/> 
            <Stack.Screen name="Feedback" component={FeedbackScreen} options={{ title: t("titles.feedback") }}/> 
            <Stack.Screen name="AppInfo" component={AppInfoScreen} options={{ title: t("titles.about") }}/> 
            <Stack.Screen name="Backup" component={BackupScreen} options={{ title: t("titles.backup") }}/>
            <Stack.Screen name="LocalFirst" component={LocalFirstScreen} options={{ title: t("titles.privacy") }}/>
            <Stack.Screen name="Language" component={LanguageScreen} options={{ title: t("titles.language") }}/> 
            <Stack.Screen name="PlanAccess" component={PlanAccessScreen} options={{ title: t("titles.plan") }}/>
            <Stack.Screen name="ManageGroupsTags" component={ManageGroupsTagsScreen} options={{ title: t("titles.groupsTags") }}/> 
            <Stack.Screen name="DefaultReminders" component={DefaultRemindersScreen} options={{ title: t("titles.birthdayReminders") }}/>
            <Stack.Screen name="ImportContacts" component={ImportContactsScreen} options={{ title: t("titles.importPhone") }}/>
        </Stack.Navigator>
    )
}