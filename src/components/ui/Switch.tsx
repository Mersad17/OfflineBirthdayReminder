// src/components/ui/Switch.tsx
// Drop-in replacement for React Native's Switch with a light vibration when
// it is flipped by the user.
import React from "react";
import { Switch as NativeSwitch, SwitchProps } from "react-native";
import { haptics } from "./haptics";

export function Switch({ onValueChange, ...rest }: SwitchProps) {
  return (
    <NativeSwitch
      {...rest}
      onValueChange={
        onValueChange
          ? (value) => {
              haptics.select();
              return onValueChange(value);
            }
          : undefined
      }
    />
  );
}
