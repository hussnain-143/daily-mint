import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { View } from 'react-native';
import type { SqlDriver } from './types';
import { openDatabase, DatabaseKeyMissingError } from './connection';
import { restoreWithoutKey } from './recovery';
import { pickBackupFile } from '@/services/backup/files';
import { preferencesRepo } from './repositories/preferences';
import { categoriesRepo } from './repositories/categories';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { AnimatedSplash } from '@/components/AnimatedSplash';
import { useTheme } from '@/theme/ThemeProvider';
import { usePreferencesStore } from '@/store/preferences';

type Status =
  | { kind: 'opening' }
  | { kind: 'ready'; db: SqlDriver; onboarded: boolean }
  | { kind: 'failed'; error: Error; recoverable: boolean };

const DatabaseContext = createContext<Status | null>(null);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>({ kind: 'opening' });
  /**
   * The branded animation runs alongside initialisation. The app appears when
   * both have finished — so the animation never pads startup, and never gets
   * cut off halfway either.
   */
  const [splashDone, setSplashDone] = useState(false);
  /** Bumped after a recovery, to run the same start-up again. */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const db = await openDatabase();
        // First launch: make sure a preferences row and usable categories exist
        // before any screen asks for them.
        const prefs = preferencesRepo.ensure(db);

        // The database is the source of truth for preferences; the store is a
        // render-time cache. Without this, a currency or financial-month chosen
        // during onboarding would be saved but silently ignored after restart.
        usePreferencesStore.getState().hydrate({
          currencyCode: prefs.currency_code,
          currencyMinorUnits: prefs.currency_minor_units,
          showDecimals: prefs.show_decimals === 1,
          financialMonthStartDay: prefs.financial_month_start_day,
          dateFormat: prefs.date_format,
          theme: prefs.theme,
        });

        // Idempotent, so it runs every launch: a default added in a new
        // version reaches existing users without needing a migration.
        categoriesRepo.seedDefaults(db);
        const onboarded = preferencesRepo.isOnboardingComplete(db);
        if (!cancelled) setStatus({ kind: 'ready', db, onboarded });
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        if (!cancelled) {
          setStatus({
            kind: 'failed',
            error: err,
            // A missing key is recoverable only by restoring a backup — never
            // by starting fresh, which would bury real records under an empty
            // database.
            recoverable: err instanceof DatabaseKeyMissingError,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  /*
   * Hide the native splash once its REPLACEMENT is on screen — either the
   * branded animation or the failure screen. Hiding it when the database
   * settles (as an earlier version did) left a blank frame while React drew
   * the next screen, which is exactly the flash this avoids.
   */
  const handOver = useCallback(() => {
    void SplashScreen.hideAsync();
  }, []);

  useEffect(() => {
    if (status.kind === 'failed') handOver();
  }, [status.kind, handOver]);

  // A failure is shown immediately: holding a brand animation over an error
  // the user needs to read would be theatre.
  if (status.kind === 'failed') {
    return <DatabaseFailure status={status} onRecovered={() => setAttempt((n) => n + 1)} />;
  }

  if (!splashDone) {
    return (
      <AnimatedSplash
        ready={status.kind === 'ready'}
        onShown={handOver}
        onComplete={() => setSplashDone(true)}
      />
    );
  }

  if (status.kind !== 'ready') return null;

  return <DatabaseContext.Provider value={status}>{children}</DatabaseContext.Provider>;
}

function DatabaseFailure({
  status,
  onRecovered,
}: {
  status: Extract<Status, { kind: 'failed' }>;
  onRecovered: () => void;
}) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string[] | null>(null);

  async function restore() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const picked = await pickBackupFile();
      if (!picked) return;
      let payload: unknown;
      try {
        payload = JSON.parse(picked.contents);
      } catch {
        setProblem(['That file is not valid JSON, so it was not opened.']);
        return;
      }
      const result = await restoreWithoutKey(payload);
      if (result.ok) onRecovered();
      else setProblem([result.reason, ...result.details.slice(0, 5)]);
    } catch (e) {
      setProblem([e instanceof Error ? e.message : String(e)]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        padding: theme.spacing.lg,
        justifyContent: 'center',
        gap: theme.spacing.md,
      }}
    >
      <AppText variant="title2">Daily Mint could not open your data</AppText>
      <AppText variant="body" tone="secondary">
        {status.error.message}
      </AppText>
      {status.recoverable ? (
        <>
          <AppText variant="caption" tone="secondary">
            Your records have not been deleted. They are encrypted and cannot be read
            without the key, so restoring a backup is the way forward. The unreadable
            file is kept on this device.
          </AppText>
          <Button
            label="Restore from a backup"
            block
            loading={busy}
            onPress={() => void restore()}
            testID="recover-from-backup"
          />
        </>
      ) : null}
      {problem?.map((line, i) => (
        <AppText key={i} variant="caption" tone="error" testID="recover-error">
          {line}
        </AppText>
      ))}
    </View>
  );
}

/** The shared connection. Repositories only — screens must not query directly. */
export function useDatabase(): SqlDriver {
  const ctx = useContext(DatabaseContext);
  if (!ctx || ctx.kind !== 'ready') {
    throw new Error('useDatabase must be used inside a ready <DatabaseProvider>.');
  }
  return ctx.db;
}

export function useOnboardingComplete(): boolean {
  const ctx = useContext(DatabaseContext);
  return ctx?.kind === 'ready' ? ctx.onboarded : false;
}
