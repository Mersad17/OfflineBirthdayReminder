// src/settings/onboarding.ts
// The welcome flow is shown once, the first time the app opens with nobody
// saved. People who already use the app never see it unless they open it from
// Settings.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { fetchContacts } from "../contacts/repository";

const STORAGE_KEY = "onboarding_done";

export async function markOnboardingDone() {
  await AsyncStorage.setItem(STORAGE_KEY, "true");
}

/** True when the welcome flow should open on app start. */
export async function needsOnboarding(): Promise<boolean> {
  try {
    if ((await AsyncStorage.getItem(STORAGE_KEY)) === "true") return false;

    // Existing users (people already saved) skip it for good
    const response: any = await fetchContacts({ page: 1 });
    if ((response?.results ?? []).length > 0) {
      await markOnboardingDone();
      return false;
    }

    return true;
  } catch (error) {
    console.log("Onboarding check failed:", error);
    return false;
  }
}
