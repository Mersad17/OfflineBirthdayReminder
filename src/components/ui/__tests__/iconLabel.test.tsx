import React from "react";
import { Text, View } from "react-native";
import { choiceA11y, labelForIcon, labelFromChildren } from "../iconLabel";

jest.mock("../../../i18n", () => ({
  __esModule: true,
  default: {
    t: (key: string, options?: { number?: number }) =>
      options?.number !== undefined ? `${key}:${options.number}` : key,
  },
}));

// Built like @expo/vector-icons sets: a class with a static glyphMap.
// (The real icon package needs native fonts, which tests don't have.)
class Ionicons extends React.Component<{ name: string; size?: number }> {
  static glyphMap = { close: 1, add: 2, "search-outline": 3 };
  render() {
    return null;
  }
}

describe("labelForIcon", () => {
  it("names known icons", () => {
    expect(labelForIcon("trash-outline")).toBe("common:a11y.delete");
    expect(labelForIcon("chevron-back")).toBe("common:a11y.back");
  });

  it("returns null for icons it does not know", () => {
    expect(labelForIcon("planet-outline")).toBeNull();
  });
});

describe("labelFromChildren", () => {
  it("uses the icon of an icon-only button", () => {
    expect(labelFromChildren(<Ionicons name="close" size={20} />)).toBe("common:a11y.close");
  });

  it("finds an icon nested inside views", () => {
    expect(
      labelFromChildren(
        <View>
          <View>
            <Ionicons name="search-outline" size={20} />
          </View>
        </View>
      )
    ).toBe("common:a11y.search");
  });

  it("leaves buttons with visible text alone", () => {
    expect(
      labelFromChildren([
        <Ionicons key="i" name="add" size={20} />,
        <Text key="t">Add person</Text>,
      ])
    ).toBeNull();
    expect(labelFromChildren("Save")).toBeNull();
  });

  it("ignores things that only look like icons", () => {
    const Fake = (_: { name: string }) => null;
    expect(labelFromChildren(<Fake name="close" />)).toBeNull();
  });

  it("returns null when there is nothing to name", () => {
    expect(labelFromChildren(null)).toBeNull();
    expect(labelFromChildren(<View />)).toBeNull();
  });
});

describe("choiceA11y", () => {
  it("numbers choices from 1 and reports the selection", () => {
    expect(choiceA11y("color", 0, true)).toEqual({
      accessibilityLabel: "common:a11y.colorChoice:1",
      accessibilityState: { selected: true },
    });
    expect(choiceA11y("icon", 4, false).accessibilityLabel).toBe("common:a11y.iconChoice:5");
  });
});
