import { File, Paths } from 'expo-file-system';
import { DATABASE_NAME, closeDatabase, openDatabase } from './connection';
import { preferencesRepo } from './repositories/preferences';
import { destroyDatabaseKey, hasDatabaseKey } from '@/services/security/databaseKey';
import { validateBackup } from '@/services/backup/format';
import { restoreBackup, type RestoreResult } from '@/services/backup/restore';

/** The database and the files SQLite may keep beside it. */
const SUFFIXES = ['', '-wal', '-shm', '-journal'];

const fileFor = (name: string) => new File(Paths.document, 'SQLite', name);

/**
 * Restore a backup when the database exists but its key is gone.
 *
 * The normal restore needs an open database, which is exactly what is missing
 * here, so the error screen told the user to restore and gave them no way to.
 *
 * The unreadable file is RENAMED, never deleted: it is the user's only copy of
 * anything newer than the backup. If any step fails, the new database and its
 * key are removed and the original file is put back, so a wrong file picked
 * here leaves everything exactly as it was.
 */
export async function restoreWithoutKey(payload: unknown, now = Date.now()): Promise<RestoreResult> {
  // Before touching any file: an invalid backup must change nothing.
  const validation = validateBackup(payload);
  if (!validation.ok) {
    return { ok: false, reason: validation.reason, details: validation.details };
  }
  if (await hasDatabaseKey()) {
    return {
      ok: false,
      reason: 'The encryption key is available again. Close and reopen Daily Mint.',
      details: [],
    };
  }

  const aside = `dailymint-locked-${now}.db`;
  const moved: string[] = [];
  let allMoved = false;

  const putBack = async () => {
    closeDatabase();
    // Deleted only once every original was renamed, so whatever now carries
    // the database's name can only be a file this attempt created.
    if (allMoved) {
      for (const suffix of SUFFIXES) {
        const created = fileFor(`${DATABASE_NAME}${suffix}`);
        if (created.exists) created.delete();
      }
    }
    for (const suffix of moved) fileFor(`${aside}${suffix}`).rename(`${DATABASE_NAME}${suffix}`);
    // No key existed when this began, so this can only be the new one.
    await destroyDatabaseKey();
  };

  let result: RestoreResult;
  try {
    for (const suffix of SUFFIXES) {
      const file = fileFor(`${DATABASE_NAME}${suffix}`);
      if (!file.exists) continue;
      file.rename(`${aside}${suffix}`);
      moved.push(suffix);
    }
    allMoved = true;
    const db = await openDatabase();
    preferencesRepo.ensure(db);
    result = restoreBackup(db, payload);
  } catch (error) {
    result = {
      ok: false,
      reason: 'The backup could not be restored. Your original file was left in place.',
      details: [error instanceof Error ? error.message : String(error)],
    };
  }

  if (!result.ok) await putBack();
  return result;
}
