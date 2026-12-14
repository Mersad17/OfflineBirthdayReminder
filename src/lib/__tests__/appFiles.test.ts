// Which photo paths the app trusts (see src/lib/appFiles.ts).
jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///data/user/0/app/files/",
}));

import { isAppFileUri, isInsideFolder, trustedPhotoUri } from "../appFiles";

const DOCS = "file:///data/user/0/app/files/";

describe("isAppFileUri", () => {
  it("accepts files inside the app's documents folder", () => {
    expect(isAppFileUri(`${DOCS}contact-photos/a.jpg`)).toBe(true);
    expect(isAppFileUri(`${DOCS}birthdayly-backup-photos/contact-1.png`)).toBe(true);
  });

  it("refuses anything outside it", () => {
    expect(isAppFileUri("file:///data/user/0/app/cache/ImagePicker/a.jpg")).toBe(false);
    expect(isAppFileUri("file:///sdcard/Download/a.jpg")).toBe(false);
    expect(isAppFileUri("https://example.com/pixel.png")).toBe(false);
    expect(isAppFileUri("content://media/external/images/1")).toBe(false);
    expect(isAppFileUri("")).toBe(false);
    expect(isAppFileUri(null)).toBe(false);
  });

  it("refuses paths that climb out with ../", () => {
    expect(isAppFileUri(`${DOCS}../databases/app.db`)).toBe(false);
    expect(isAppFileUri(`${DOCS}photos/../../databases/app.db`)).toBe(false);
    expect(isAppFileUri(`${DOCS}%2e%2e/databases/app.db`)).toBe(false);
    expect(isAppFileUri(`${DOCS}%E0%A4%A`)).toBe(false); // broken encoding
  });
});

describe("isInsideFolder", () => {
  it("only accepts files in that folder", () => {
    const albums = `${DOCS}contact-albums/`;
    expect(isInsideFolder(`${albums}photo.jpg`, albums)).toBe(true);
    expect(isInsideFolder(`${DOCS}SQLite/app.db`, albums)).toBe(false);
    expect(isInsideFolder(`${albums}../SQLite/app.db`, albums)).toBe(false);
    expect(isInsideFolder(undefined, albums)).toBe(false);
  });
});

describe("trustedPhotoUri", () => {
  it("keeps the app's own files and drops everything else", () => {
    expect(trustedPhotoUri(`${DOCS}contact-photos/a.jpg`)).toBe(`${DOCS}contact-photos/a.jpg`);
    expect(trustedPhotoUri("https://tracker.example/p.png")).toBeNull();
    expect(trustedPhotoUri(42)).toBeNull();
    expect(trustedPhotoUri(undefined)).toBeNull();
  });
});
