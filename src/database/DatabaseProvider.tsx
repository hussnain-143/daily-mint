import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import type { SqlDriver } from './types';
import { openDatabase } from './connection';
import { removeOldExports } from '@/services/backup/files';
import { preferencesRepo } from './repositories/preferences';
import { categoriesRepo } from './repositories/categories';
import { restoreSnapshotRepo } from './repositories/restoreSnapshot';
import { DatabaseFailure } from '@/components/DatabaseFailure';
import { AnimatedSplash } from '@/components/AnimatedSplash';
import { usePreferencesStore } from '@/store/preferences';
import { useLaunchStore } from '@/store/launch';

type Status =
  | { kind: 'opening' }
  | { kind: 'ready'; db: SqlDriver; onboarded: boolean }
  | { kind: 'failed'; error: Error };

const DatabaseContext = createContext<Status | null>(null);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>({ kind: 'opening' });
  /**
   * The branded animation runs alongside initialisation. The app appears when
   * both have finished — so the animation never pads startup, and never gets
   * cut off halfway either.
   */
  const [splashDone, setSplashDone] = useState(false);
  /** The splash stays over the app until it has faded, so there is no cut. */
  const [splashGone, setSplashGone] = useState(false);
  const drawn = useLaunchStore((s) => s.drawn);
  /** Bumped after a recovery or a "Try again", to run the same start-up again. */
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
        restoreSnapshotRepo.prune(db);
        const onboarded = preferencesRepo.isOnboardingComplete(db);
        if (!cancelled) setStatus({ kind: 'ready', db, onboarded });
        // Yesterday's backups and CSVs are plain text; do not leave them around.
        removeOldExports();
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        if (!cancelled) {
          setStatus({ kind: 'failed', error: err });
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

  const finishSplash = useCallback(() => setSplashDone(true), []);
  const clearSplash = useCallback(() => setSplashGone(true), []);

  useEffect(() => {
    if (status.kind === 'failed') handOver();
  }, [status.kind, handOver]);

  // A failure is shown immediately: holding a brand animation over an error
  // the user needs to read would be theatre.
  if (status.kind === 'failed') {
    return (
      <DatabaseFailure
        error={status.error}
        onRetry={() => {
          setStatus({ kind: 'opening' });
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  return (
    <>
      {splashDone && status.kind === 'ready' ? (
        <DatabaseContext.Provider value={status}>{children}</DatabaseContext.Provider>
      ) : null}
      {splashGone ? null : (
        <AnimatedSplash
          ready={status.kind === 'ready'}
          toHome={status.kind === 'ready' && status.onboarded}
          leaving={splashDone && drawn}
          onShown={handOver}
          onComplete={finishSplash}
          onGone={clearSplash}
        />
      )}
    </>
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
