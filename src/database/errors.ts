/**
 * Why a database would not open. Kept apart from the connection so the failure
 * screen can tell them apart without being able to query anything.
 */
export class DatabaseUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'DatabaseUnavailableError';
  }
}

/** The file opened, but SQLite says its contents are damaged. */
export class DatabaseDamagedError extends DatabaseUnavailableError {
  constructor(details: string, options?: { cause?: unknown }) {
    super(`The database on this device is damaged (${details}).`, options);
    this.name = 'DatabaseDamagedError';
  }
}

/**
 * Raised when a database file exists but its key does not.
 *
 * This is the one failure that must never be "recovered" by generating a new
 * key: doing so would create an empty database on top of real financial records
 * the user can no longer read. The UI must offer restore-from-backup instead.
 */
export class DatabaseKeyMissingError extends Error {
  constructor() {
    super(
      'A Daily Mint database exists on this device but its encryption key is missing, so the data cannot be decrypted. Restore from a backup to continue.'
    );
    this.name = 'DatabaseKeyMissingError';
  }
}
