// src/components/ui/PressableScale.tsx
// A Pressable that gently shrinks while pressed (springy, native-driven).
// It is a single element, so layout styles (flex, margins) behave exactly like
// on a TouchableOpacity.
import React, { useRef } from "react";
import { Animated, Pressable, PressableProps, StyleProp, ViewStyle } from "react-native";
import { haptics } from "./haptics";
import { labelFromChildren } from "./iconLabel";
import { useReducedMotion } from "./useReducedMotion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  /** How much to shrink (0.96 = 4%) */
  scaleTo?: number;
  /** Vibrate lightly on press */
  haptic?: boolean;
  children?: React.ReactNode;
};

export function PressableScale({
  style,
  scaleTo = 0.96,
  haptic = false,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  children,
  ...rest
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotion();

  const animateTo = (toValue: number) => {
    if (reduced) return;
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 40,
      bounciness: toValue === 1 ? 8 : 0,
    }).start();
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      accessibilityRole={rest.accessibilityRole ?? "button"}
      accessibilityLabel={rest.accessibilityLabel ?? labelFromChildren(children) ?? undefined}
      accessibilityState={{ disabled: !!disabled, ...rest.accessibilityState }}
      onPressIn={(e) => {
        animateTo(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        animateTo(1);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) haptics.tap();
        onPress?.(e);
      }}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}
