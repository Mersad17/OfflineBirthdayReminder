// src/settings/advancedMode.ts
// "Advanced features" switch. Off by default: the app shows the simple screens.
// On: extra sections come back (albums, life circle, custom info, layout editor).
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "advanced_features_enabled";

let current = false;
let loaded = false;
const listeners = new Set<(value: boolean) => void>();

async function load() {
  if (loaded) return current;

  try {
    current = (await AsyncStorage.getItem(STORAGE_KEY)) === "true";
  } catch {
    current = false;
  }

  loaded = true;
  listeners.forEach((listener) => listener(current));
  return current;
}

export async function setAdvancedMode(value: boolean) {
  current = value;
  loaded = true;
  listeners.forEach((listener) => listener(value));
  await AsyncStorage.setItem(STORAGE_KEY, value ? "true" : "false");
}

/** Current value; re-renders when it changes anywhere in the app. */
export function useAdvancedMode() {
  const [value, setValue] = useState(current);

  useEffect(() => {
    listeners.add(setValue);
    void load().then(setValue);

    return () => {
      listeners.delete(setValue);
    };
  }, []);

  return value;
}
