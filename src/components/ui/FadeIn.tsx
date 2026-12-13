// src/components/ui/FadeIn.tsx
// Fades and slides its children up a little when first shown. Use `delay` to
// stagger a list of cards. Skipped when the phone asks to reduce motion.
import React, { useEffect, useRef } from "react";
import { Animated, StyleProp, ViewStyle } from "react-native";
import { useReducedMotion } from "./useReducedMotion";

type Props = {
  children: React.ReactNode;
  /** Milliseconds to wait before starting */
  delay?: number;
  /** How far it slides up, in points */
  distance?: number;
  style?: StyleProp<ViewStyle>;
};

export function FadeIn({ children, delay = 0, distance = 14, style }: Props) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 380,
      delay,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
    // Runs once: later re-renders must not replay the entrance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The reduce-motion setting is read asynchronously: if it arrives after the
  // start, jump to the end instead of finishing the animation
  useEffect(() => {
    if (reduced) {
      progress.stopAnimation();
      progress.setValue(1);
    }
  }, [reduced, progress]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [distance, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
