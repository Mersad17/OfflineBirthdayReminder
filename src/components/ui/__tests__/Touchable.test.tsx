// The shared button: a quick double tap must not run a save twice.
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
}));

import React from "react";
import { Text } from "react-native";
import TestRenderer, { act } from "react-test-renderer";
import { TouchableOpacity } from "../Touchable";

function press(renderer: TestRenderer.ReactTestRenderer) {
  // The first element inside our component (not the component itself)
  const pressable = renderer.root.findAll(
    (node) => typeof node.props.onPress === "function" && node.type !== TouchableOpacity
  )[0];
  pressable.props.onPress({});
}

function render(onPress: () => unknown) {
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      <TouchableOpacity onPress={onPress}>
        <Text>Save</Text>
      </TouchableOpacity>
    );
  });
  return renderer;
}

class CloseIcon extends React.Component<{ name: string }> {
  static glyphMap = { close: 1 };
  render() {
    return null;
  }
}

describe("TouchableOpacity screen-reader name", () => {
  function inner(element: React.ReactElement) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(element);
    });
    return renderer.root.findAll(
      (node) => typeof node.props.onPress === "function" && node.type !== TouchableOpacity
    )[0].props;
  }

  it("is announced as a button named after its icon", () => {
    const props = inner(
      <TouchableOpacity onPress={() => {}}>
        <CloseIcon name="close" />
      </TouchableOpacity>
    );
    expect(props.accessibilityRole).toBe("button");
    expect(props.accessibilityLabel).toBe("Close");
  });

  it("keeps a name given by the screen", () => {
    const props = inner(
      <TouchableOpacity onPress={() => {}} accessibilityLabel="Next month">
        <CloseIcon name="close" />
      </TouchableOpacity>
    );
    expect(props.accessibilityLabel).toBe("Next month");
  });

  it("adds no name when the button shows text", () => {
    const props = inner(
      <TouchableOpacity onPress={() => {}}>
        <Text>Save</Text>
      </TouchableOpacity>
    );
    expect(props.accessibilityLabel).toBeUndefined();
  });
});

describe("TouchableOpacity", () => {
  it("ignores taps while an async action is still running", async () => {
    let finish!: () => void;
    const save = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const renderer = render(save);

    press(renderer);
    press(renderer);
    press(renderer);
    expect(save).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    press(renderer);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("unlocks after an action fails", async () => {
    const save = jest.fn(() => Promise.reject(new Error("disk full")));
    const renderer = render(save);

    press(renderer);
    await act(async () => {});
    press(renderer);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("never blocks quick taps on normal buttons", () => {
    const step = jest.fn();
    const renderer = render(step);

    press(renderer);
    press(renderer);
    press(renderer);
    expect(step).toHaveBeenCalledTimes(3);
  });
});
