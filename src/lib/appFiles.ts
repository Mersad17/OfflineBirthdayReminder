// src/lib/appFiles.ts
// Rules for the photo files the app keeps.
//
// - Files the app owns live in its documents folder. The cache folder is not
//   safe: the phone empties it when space runs low.
// - A path that comes from outside (a backup file) is only trusted when it
//   points inside the documents folder. Anything else could make the app load
//   an image from the internet, or act on one of its own private files.
import * as FileSystem from "expo-file-system/legacy";

const DOCUMENTS = FileSystem.documentDirectory ?? "";
const CONTACT_PHOTOS_DIR = `${DOCUMENTS}contact-photos/`;

/** True for a file inside the app's documents folder (no "../" tricks). */
export function isAppFileUri(uri?: string | null): boolean {
  if (!uri || !DOCUMENTS || !uri.startsWith(DOCUMENTS)) return false;
  const rest = decodeSafely(uri.slice(DOCUMENTS.length));
  return rest !== null && !rest.split("/").includes("..");
}

/** True for a file inside `folder` (a sub-folder of the documents folder). */
export function isInsideFolder(uri: string | null | undefined, folder: string): uri is string {
  return !!uri && isAppFileUri(uri) && uri.startsWith(folder);
}

/** A photo path from a backup: kept only if it is one of the app's own files. */
export function trustedPhotoUri(uri: unknown): string | null {
  return typeof uri === "string" && isAppFileUri(uri) ? uri : null;
}

/**
 * Makes a contact photo permanent: a picked photo (in the cache) is copied
 * into the documents folder. Returns the path to save, or null when the photo
 * can't be kept. Already-permanent paths are returned unchanged.
 */
export async function keepContactPhoto(
  uri: string | null | undefined,
  contactId: string
): Promise<string | null> {
  if (!uri) return null;
  if (isAppFileUri(uri)) return uri;
  if (!uri.startsWith("file://")) return null; // never keep web or other addresses

  try {
    const info = await FileSystem.getInfoAsync(CONTACT_PHOTOS_DIR);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(CONTACT_PHOTOS_DIR, { intermediates: true });
    }

    const safeId = contactId.replace(/[^a-zA-Z0-9-]/g, "");
    const destination = `${CONTACT_PHOTOS_DIR}${safeId}-${Date.now()}.${photoExtension(uri)}`;
    await FileSystem.copyAsync({ from: uri, to: destination });
    return destination;
  } catch (error) {
    console.log("Keep contact photo failed:", error);
    // The picked file still works for now; better than losing the photo
    return uri;
  }
}

/** Deletes an old contact photo, only if it is one the app made. */
export async function deleteContactPhotoFile(uri?: string | null) {
  if (!isInsideFolder(uri, CONTACT_PHOTOS_DIR)) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch (error) {
    console.log("Delete contact photo failed:", error);
  }
}

function photoExtension(uri: string) {
  const ext = uri.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  return /^[a-z0-9]{2,5}$/.test(ext) ? ext : "jpg";
}

function decodeSafely(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
