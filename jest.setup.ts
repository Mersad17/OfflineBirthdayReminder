// Runs before every test file. Native phone modules don't exist on a
// computer, so they get the official stand-ins here.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
