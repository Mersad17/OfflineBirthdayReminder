// Password-protected backups: lock and unlock, and refuse anything wrong.
jest.mock("expo-crypto", () => ({
  getRandomBytesAsync: async (length: number) =>
    new Uint8Array(require("crypto").randomBytes(length)),
}));

import { base64 } from "@scure/base";

import { decryptBackupJson, encryptBackupJson } from "../backupCrypto";

const PASSWORD = "correct horse battery";
const DATA = JSON.stringify({ contacts: [{ firstName: "Ana", birthday: "1990-12-20" }] });

// Encrypting uses 310,000 rounds on purpose (slow to guess passwords),
// so share one encrypted backup between tests.
let encrypted: Awaited<ReturnType<typeof encryptBackupJson>>;

beforeAll(async () => {
  encrypted = await encryptBackupJson(DATA, PASSWORD);
}, 60_000);

function copy() {
  return JSON.parse(JSON.stringify(encrypted));
}

describe("encryptBackupJson", () => {
  it("does not contain the original data", () => {
    const text = JSON.stringify(encrypted);
    expect(text).not.toContain("Ana");
    expect(text).not.toContain("1990-12-20");
  });

  it("describes how it was encrypted", () => {
    expect(encrypted.format).toBe("birthdayly.encrypted.backup");
    expect(encrypted.encryption).toMatchObject({
      algorithm: "AES-256-GCM",
      kdf: "PBKDF2-HMAC-SHA256",
      iterations: 310_000,
    });
  });

  it("refuses passwords shorter than 8 characters", async () => {
    await expect(encryptBackupJson(DATA, "short")).rejects.toThrow(
      "Backup password must be at least 8 characters."
    );
    await expect(encryptBackupJson(DATA, undefined)).rejects.toThrow();
  });
});

describe("decryptBackupJson", () => {
  it("gives back the original data with the right password", async () => {
    await expect(decryptBackupJson(encrypted, PASSWORD)).resolves.toBe(DATA);
  }, 60_000);

  it("refuses a wrong password", async () => {
    await expect(decryptBackupJson(encrypted, "wrong password!")).rejects.toThrow(
      "Could not decrypt backup. Check the password."
    );
  }, 60_000);

  it("refuses a file that was changed after encryption", async () => {
    const tampered = copy();
    const bytes = base64.decode(tampered.ciphertext);
    bytes[0] ^= 0xff;
    tampered.ciphertext = base64.encode(bytes);

    await expect(decryptBackupJson(tampered, PASSWORD)).rejects.toThrow(
      "Could not decrypt backup. Check the password."
    );
  }, 60_000);

  it("refuses a file asking for too many rounds (would freeze the app)", async () => {
    const tampered = copy();
    tampered.encryption.iterations = 2_000_000_000;

    await expect(decryptBackupJson(tampered, PASSWORD)).rejects.toThrow(
      "Invalid backup encryption strength."
    );
  });

  it("refuses a file asking for too few rounds (weak protection)", async () => {
    const tampered = copy();
    tampered.encryption.iterations = 1_000;

    await expect(decryptBackupJson(tampered, PASSWORD)).rejects.toThrow(
      "Invalid backup encryption strength."
    );
  });

  it("refuses files that are not encrypted backups", async () => {
    await expect(decryptBackupJson(null, PASSWORD)).rejects.toThrow("Invalid encrypted backup file.");
    await expect(decryptBackupJson({ format: "something else" }, PASSWORD)).rejects.toThrow(
      "This is not an encrypted Birthdayly backup."
    );

    const noCiphertext = copy();
    delete noCiphertext.ciphertext;
    await expect(decryptBackupJson(noCiphertext, PASSWORD)).rejects.toThrow(
      "Invalid encrypted backup: missing ciphertext."
    );
  });

  it("refuses an unknown encryption method", async () => {
    const tampered = copy();
    tampered.encryption.algorithm = "AES-128-CBC";

    await expect(decryptBackupJson(tampered, PASSWORD)).rejects.toThrow(
      "Unsupported backup encryption algorithm."
    );
  });
});
