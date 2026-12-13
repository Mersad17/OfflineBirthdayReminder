// src/components/ui/Toast.tsx
// Small, non-blocking messages that slide in from the top and disappear by
// themselves ("Contact added", "Saved"). Use for success; keep Alert for
// errors or choices the user must answer.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { haptics } from "./haptics";
import { useReducedMotion } from "./useReducedMotion";

type ToastKind = "success" | "info" | "error";
type ToastMessage = { id: number; text: string; kind: ToastKind };

const KIND_STYLE: Record<ToastKind, { icon: keyof typeof Ionicons.glyphMap; bg: string }> = {
  success: { icon: "checkmark-circle", bg: "#16A34A" },
  info: { icon: "information-circle", bg: "#334155" },
  error: { icon: "alert-circle", bg: "#DC2626" },
};

const VISIBLE_MS = 2600;

// Imperative access so non-React code (e.g. notification handlers) can toast
let showRef: ((text: string, kind?: ToastKind) => void) | null = null;

export function showToast(text: string, kind: ToastKind = "success") {
  showRef?.(text, kind);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);

  const hide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    Animated.timing(anim, { toValue: 0, duration: reduced ? 0 : 200, useNativeDriver: true }).start(
      ({ finished }) => finished && setToast(null)
    );
  }, [reduced]);

  const show = useCallback(
    (text: string, kind: ToastKind = "success") => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      setToast({ id: nextId.current++, text, kind });
      if (kind === "success") haptics.success();
      else if (kind === "error") haptics.warning();
      anim.setValue(0);
      Animated.spring(anim, {
        toValue: 1,
        useNativeDriver: true,
        speed: reduced ? 1000 : 14,
        bounciness: reduced ? 0 : 6,
      }).start();
      hideTimer.current = setTimeout(hide, VISIBLE_MS);
    },
    [hide, reduced]
  );

  useEffect(() => {
    showRef = show;
    return () => {
      showRef = null;
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [show]);

  const kind = toast ? KIND_STYLE[toast.kind] : null;

  return (
    <View style={{ flex: 1 }}>
      {children}
      {toast && kind && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.container,
            {
              top: insets.top + 8,
              opacity: anim,
              transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }],
            },
          ]}
        >
          <Pressable
            onPress={hide}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.toast, { backgroundColor: kind.bg }]}
          >
            <Ionicons name={kind.icon} size={20} color="#fff" />
            <Text style={styles.text} numberOfLines={3}>
              {toast.text}
            </Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: "absolute", left: 16, right: 16, alignItems: "center", zIndex: 1000, elevation: 1000 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    maxWidth: 520,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { color: "#fff", fontSize: 14, fontWeight: "600", flexShrink: 1 },
});
