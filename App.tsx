import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import RootNavigator from "./src/navigation/RootNavigator";
import "./src/notifications/notification";
import "./src/i18n";
import { LanguageProvider } from "./src/i18n/LanguageContext";
import { MigrationProvider } from "./src/db/MigrationsProvider";
import { CelebrationProvider, ToastProvider } from "./src/components/ui";


export default function App() {
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <CelebrationProvider>
          <LanguageProvider>
            <MigrationProvider>
              <RootNavigator />
            </MigrationProvider>
          </LanguageProvider>
        </CelebrationProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
