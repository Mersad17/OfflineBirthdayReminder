// src/components/ui/Celebration.tsx
// A short confetti burst over the whole app, for small wins (logged a talk,
// wished someone, reached the weekly goal). Call `celebrate()` from anywhere.
// It never blocks touches, and shows nothing when the phone asks to reduce
// motion (the success vibration still plays).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Dimensions, Easing, StyleSheet, View } from "react-native";
import { haptics } from "./haptics";
import { useReducedMotion } from "./useReducedMotion";

const PIECES = 36;
const COLORS = ["#6651E5", "#EBA55B", "#16A34A", "#E5487A", "#38BDF8", "#FACC15"];
/** Ignore a second celebration while one is still on screen */
const COOLDOWN_MS = 1200;

let celebrateRef: (() => void) | null = null;

export function celebrate() {
  celebrateRef?.();
}

type Piece = {
  left: number;
  width: number;
  height: number;
  color: string;
  delay: number;
  duration: number;
  drift: number;
  turns: number;
  round: boolean;
};

function makePieces(screenWidth: number): Piece[] {
  return Array.from({ length: PIECES }, () => ({
    left: Math.random() * screenWidth,
    width: 6 + Math.random() * 5,
    height: 9 + Math.random() * 8,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    delay: Math.random() * 220,
    duration: 1500 + Math.random() * 700,
    drift: (Math.random() - 0.5) * 120,
    turns: 2 + Math.random() * 4,
    round: Math.random() < 0.3,
  }));
}

export function CelebrationProvider({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const [burstId, setBurstId] = useState(0);
  const lastAt = useRef(0);

  const start = useCallback(() => {
    haptics.success();
    if (reduced) return;

    const now = Date.now();
    if (now - lastAt.current < COOLDOWN_MS) return;
    lastAt.current = now;
    setBurstId((id) => id + 1);
  }, [reduced]);

  useEffect(() => {
    celebrateRef = start;
    return () => {
      celebrateRef = null;
    };
  }, [start]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {burstId > 0 ? (
        <Burst key={burstId} onDone={() => setBurstId(0)} />
      ) : null}
    </View>
  );
}

function Burst({ onDone }: { onDone: () => void }) {
  const { width, height } = Dimensions.get("window");
  const pieces = useMemo(() => makePieces(width), [width]);
  const values = useRef(pieces.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const animation = Animated.parallel(
      pieces.map((piece, index) =>
        Animated.timing(values[index], {
          toValue: 1,
          duration: piece.duration,
          delay: piece.delay,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        })
      )
    );
    animation.start(({ finished }) => finished && onDone());
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((piece, index) => {
        const progress = values[index];
        return (
          <Animated.View
            key={index}
            style={{
              position: "absolute",
              top: -20,
              left: piece.left,
              width: piece.width,
              height: piece.round ? piece.width : piece.height,
              borderRadius: piece.round ? piece.width / 2 : 2,
              backgroundColor: piece.color,
              opacity: progress.interpolate({
                inputRange: [0, 0.75, 1],
                outputRange: [1, 1, 0],
              }),
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, height * 0.8],
                  }),
                },
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [0, piece.drift, piece.drift * 0.4],
                  }),
                },
                {
                  rotate: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", `${piece.turns * 360}deg`],
                  }),
                },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
