import i18n from "../i18n";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { isInsideFolder } from "../lib/appFiles";

const DOCUMENT_DIRECTORY = FileSystem.documentDirectory;

if (!DOCUMENT_DIRECTORY) {
  throw new Error(String(i18n.t("shared:errors.storage")));
}

const ALBUMS_DIR = `${DOCUMENT_DIRECTORY}contact-albums/`;

function safeExtension(uri: string) {
  const clean = uri.split("?")[0];
  const ext = clean.split(".").pop()?.toLowerCase();

  if (!ext || ext.length > 5) return "jpg";

  return ext;
}

async function ensureAlbumsDirectory() {
  const info = await FileSystem.getInfoAsync(ALBUMS_DIR);

  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(ALBUMS_DIR, {
      intermediates: true,
    });
  }
}

export type PickedAlbumPhoto = {
  uri: string;
  width?: number | null;
  height?: number | null;
};

export async function pickAndCopyAlbumPhotos(args: {
  contactId: string;
  albumId: string;
}) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    throw new Error(String(i18n.t("shared:errors.photoPermission")));
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: true,
    quality: 0.9,
    selectionLimit: 20,
  });

  if (result.canceled) {
    return [];
  }

  await ensureAlbumsDirectory();

  const copiedPhotos: PickedAlbumPhoto[] = [];

  for (const [index, asset] of result.assets.entries()) {
    if (!asset.uri) continue;

    const ext = safeExtension(asset.uri);
    const filename = `${args.contactId}-${args.albumId}-${Date.now()}-${index}.${ext}`;
    const destinationUri = `${ALBUMS_DIR}${filename}`;

    await FileSystem.copyAsync({
      from: asset.uri,
      to: destinationUri,
    });

    copiedPhotos.push({
      uri: destinationUri,
      width: asset.width ?? null,
      height: asset.height ?? null,
    });
  }

  return copiedPhotos;
}

export async function deleteStoredPhoto(uri?: string | null) {
  // Only files this app stored in its albums folder (a restored backup must
  // never be able to point a photo at another file and get it deleted)
  if (!isInsideFolder(uri, ALBUMS_DIR)) return;

  try {
    await FileSystem.deleteAsync(uri, {
      idempotent: true,
    });
  } catch (error) {
    console.log("Delete stored photo failed:", error);
  }
}