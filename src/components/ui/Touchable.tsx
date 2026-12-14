// src/components/ui/Touchable.tsx
// Drop-in replacement for React Native's TouchableOpacity, used by every
// screen (import { TouchableOpacity } from "../../components/ui/Touchable").
// Same props and look, plus:
// - a soft spring "press" (shrinks a little; skipped with reduced motion)
// - a vibration on long press
// - no double actions: while an async onPress (like a save) is running,
//   further taps are ignored, so a quick double tap can't save twice
// - screen readers: announced as a button; an icon-only button without an
//   accessibilityLabel gets a spoken name from its icon (see iconLabel.ts)
import React, { useCallback, useRef } from "react";
import {
  Animated,
  GestureResponderEvent,
  Pressable,
  StyleSheet,
  TouchableOpacityProps,
  ViewStyle,
} from "react-native";
import { haptics } from "./haptics";
import { labelFromChildren } from "./iconLabel";
import { useReducedMotion } from "./useReducedMotion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Longest time a button stays locked while its async action runs */
const BUSY_MAX_MS = 8000;

type Props = TouchableOpacityProps & {
  /** How much to shrink while pressed (1 = not at all) */
  scaleTo?: number;
};

export function TouchableOpacity({
  style,
  activeOpacity = 0.2,
  scaleTo = 0.97,
  onPress,
  onPressIn,
  onPressOut,
  onLongPress,
  disabled,
  children,
  ...rest
}: Props) {
  const reduced = useReducedMotion();
  const pressed = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);

  const animateTo = (toValue: number) => {
    Animated.spring(pressed, {
      toValue,
      useNativeDriver: true,
      speed: 50,
      bounciness: toValue === 0 ? 6 : 0,
    }).start();
  };

  const handlePress = useCallback(
    (event: GestureResponderEvent) => {
      if (!onPress || busy.current) return;
      const result: unknown = onPress(event);
      if (result && typeof (result as Promise<unknown>).finally === "function") {
        busy.current = true;
        // Never lock a button for good if a task hangs
        const unlock = setTimeout(() => {
          busy.current = false;
        }, BUSY_MAX_MS);
        (result as Promise<unknown>)
          .catch(() => {})
          .finally(() => {
            clearTimeout(unlock);
            busy.current = false;
          });
      }
    },
    [onPress]
  );

  const handleLongPress = useCallback(
    (event: GestureResponderEvent) => {
      haptics.press();
      onLongPress?.(event);
    },
    [onLongPress]
  );

  // Like TouchableOpacity: fade from the style's own opacity to activeOpacity
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
  const baseOpacity = typeof flat.opacity === "number" ? flat.opacity : 1;
  const baseTransform = Array.isArray(flat.transform) ? flat.transform : [];

  const animatedStyle = {
    opacity: pressed.interpolate({
      inputRange: [0, 1],
      outputRange: [baseOpacity, activeOpacity],
    }),
    transform: reduced
      ? baseTransform
      : [
          ...baseTransform,
          {
            scale: pressed.interpolate({
              inputRange: [0, 1],
              outputRange: [1, scaleTo],
            }),
          },
        ],
  };

  return (
    <AnimatedPressable
      {...rest}
      accessibilityRole={rest.accessibilityRole ?? "button"}
      accessibilityLabel={rest.accessibilityLabel ?? labelFromChildren(children) ?? undefined}
      disabled={disabled}
      accessibilityState={
        disabled ? { disabled: true, ...rest.accessibilityState } : rest.accessibilityState
      }
      onPressIn={(event) => {
        animateTo(1);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animateTo(0);
        onPressOut?.(event);
      }}
      onPress={handlePress}
      onLongPress={onLongPress ? handleLongPress : undefined}
      style={[style, animatedStyle as any]}
    >
      {children}
    </AnimatedPressable>
  );
}
