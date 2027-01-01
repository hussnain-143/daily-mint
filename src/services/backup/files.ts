import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';

/**
 * File handling for export and restore.
 *
 * Every write is to the app's own sandbox, and nothing leaves the device unless
 * the user explicitly picks a destination in the system share sheet. There is
 * no automatic upload anywhere.
 *
 * NOT YET VERIFIED ON A DEVICE — see README. The logic these functions wrap
 * (format, validation, restore) is tested; this layer is not.
 */
export interface WrittenFile {
  uri: string;
  name: string;
  bytes: number;
}

export function writeExport(fileName: string, contents: string): WrittenFile {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(contents);
  return { uri: file.uri, name: fileName, bytes: contents.length };
}

/**
 * Hand the file to the system share sheet.
 *
 * Deliberately user-driven: the app never chooses a destination, so an export
 * cannot silently end up in cloud storage the user did not pick.
 */
/*
 * Resolves when the sheet closes. Android does not say whether anything was
 * picked, so `true` means "the sheet was shown", NOT "the file was saved".
 */
export async function shareFile(uri: string, mimeType: string, title: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: title, UTI: 'public.json' });
  return true;
}

export interface PickedFile {
  uri: string;
  name: string;
  /** Raw text, for the caller to parse and VALIDATE. Never trusted. */
  contents: string;
}

export async function pickBackupFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets[0]) return null;

  const asset = result.assets[0];
  const file = new File(asset.uri);
  return { uri: asset.uri, name: asset.name, contents: file.textSync() };
}

/** Long enough for any app the file was sent to, to have finished reading it. */
const EXPORT_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** Every name `backupFileName` and `csvFileName` produce, and nothing else. */
const EXPORT_NAME = /^daily-mint-.*\.(json|csv)$/;

/**
 * Delete exports from previous days. Runs at launch and before an export.
 *
 * NEVER right after sharing. The share sheet closes the moment an app is
 * picked, and hands that app a link to this very file: Drive or Gmail may read
 * it a minute later. Deleting it then left the user with an empty backup, or
 * none, and a message saying it was ready.
 */
export function removeOldExports(now = Date.now()): void {
  try {
    for (const entry of new Directory(Paths.cache).list()) {
      if (!(entry instanceof File) || !EXPORT_NAME.test(entry.name)) continue;
      const age = now - (entry.modificationTime ?? now);
      if (age > EXPORT_LIFETIME_MS) entry.delete();
    }
  } catch {
    // A leftover file in the app's own cache is harmless; the OS reclaims it.
  }
}
