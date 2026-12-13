import { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "birthdayly-mobile",
  slug: "birthdayly-mobile",
  scheme: "birthdayly",
  icon: "./assets/icon.png",

  plugins: [
    "expo-sqlite",
    "@react-native-community/datetimepicker",
    "expo-localization",
    "expo-sharing",
    "expo-status-bar",
    [
      "expo-splash-screen",
      {
        image: "./assets/splash.png",
        resizeMode: "contain",
        backgroundColor: "#ffffff",
        imageWidth: 200
      }
    ],
    [
      "expo-contacts",
      {
        contactsPermission:
          "Birthdayly reads your contacts so you can choose people to import with their birthdays. They stay on this phone."
      }
    ]
  ],

  android: {
    package: "com.mersadura.birthdayly",
    // Contacts are only read, never written
    blockedPermissions: ["android.permission.WRITE_CONTACTS"],
    adaptiveIcon: {
      foregroundImage: "./assets/icon.png",
      backgroundColor: "#FFFFFF"
    }
  },

  ios: {
    bundleIdentifier: "com.mersadura.birthdayly",
    icon: "./assets/icon.png"
  },

  extra: {
    // Fill these in (https only) to turn on Feedback, Report a problem and the
    // legal links in Settings. Left empty, those options are hidden.
    feedbackUrl: "",
    bugReportUrl: "",
    privacyUrl: "",
    termsUrl: "",
    eas: {
      projectId: "96199366-28f3-491d-9e30-f08b3f1cd9b8"
    }
  }
};

export default config;