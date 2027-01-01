import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ListCard, DetailRow } from '@/components/ui/ListCard';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { exportBackup, serializeBackup, backupFileName } from '@/services/backup/exporter';
import { restoreBackup, undoLastRestore, type RestoreResult } from '@/services/backup/restore';
import { APP_VERSION } from '@/services/appVersion';
import { restoreSnapshotRepo } from '@/database/repositories/restoreSnapshot';
import { formatDate, toIso } from '@/services/finance/dates';
import { transactionsToCsv, csvFileName } from '@/services/backup/csv';
import { writeExport, shareFile, pickBackupFile, removeOldExports, type PickedFile } from '@/services/backup/files';
import { usePreferencesStore } from '@/store/preferences';
import { categoriesRepo } from '@/database/repositories/categories';
import { preferencesRepo } from '@/database/repositories/preferences';

/** The local calendar day of a stored moment. */
function restoredOn(at: number): string {
  const d = new Date(at);
  return formatDate(toIso({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }));
}

export default function DataSettingsScreen() {
  const theme = useTheme();
  const confirm = useConfirm();
  const router = useRouter();
  const db = useDatabase();
  // Archived categories too: the CSV names them, and a backup includes them.
  const { accounts, allCategories: categories, transactions, budgets, loans, refresh } = useLedger();
  const { currencyCode, currencyMinorUnits, showDecimals } = usePreferencesStore();

  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string[] | null>(null);

  async function doExportBackup() {
    setBusy('backup');
    setError(null);
    setMessage(null);
    try {
      removeOldExports();
      const backup = exportBackup(db, APP_VERSION);
      const file = writeExport(backupFileName(), serializeBackup(backup));
      const shared = await shareFile(file.uri, 'application/json', 'Save your Daily Mint backup');
      setMessage(
        shared
          ? `Check that ${file.name} is where you sent it. If you closed the share sheet without choosing a place, no backup was saved.`
          : 'Sharing is not available on this device, so no backup was saved.'
      );
    } catch (e) {
      setError([e instanceof Error ? e.message : String(e)]);
    } finally {
      setBusy(null);
    }
  }

  async function doExportCsv() {
    setBusy('csv');
    setError(null);
    setMessage(null);
    try {
      removeOldExports();
      const csv = transactionsToCsv(transactions, {
        accountName: (id) => accounts.find((a) => a.id === id)?.name ?? '',
        categoryName: (id) => categories.find((c) => c.id === id)?.name ?? '',
        currency: { code: currencyCode, minorUnits: currencyMinorUnits, symbol: '', showDecimals },
      });
      const file = writeExport(csvFileName(), csv);
      const shared = await shareFile(file.uri, 'text/csv', 'Export transactions as CSV');
      setMessage(
        shared
          ? `Check that ${file.name} is where you sent it.`
          : 'Sharing is not available on this device, so nothing was exported.'
      );
    } catch (e) {
      setError([e instanceof Error ? e.message : String(e)]);
    } finally {
      setBusy(null);
    }
  }

  async function doRestore() {
    setError(null);
    setMessage(null);
    let picked: PickedFile | null;
    try {
      picked = await pickBackupFile();
    } catch (e) {
      setError(['That file could not be read. Nothing was changed.', e instanceof Error ? e.message : String(e)]);
      return;
    }
    if (!picked) return;

    let payload: unknown;
    try {
      payload = JSON.parse(picked.contents);
    } catch {
      setError(['That file is not valid JSON, so it was not opened.']);
      return;
    }

    // Confirmed explicitly, naming what will happen — a restore REPLACES
    // everything, and the user must understand that before it runs.
    const agreed = await confirm({
      title: 'Replace all your data?',
      message: `Restoring "${picked.name}" removes everything currently in Daily Mint and replaces it with the contents of that file. You can undo this from this screen for 30 days.`,
      confirmLabel: 'Replace',
      destructive: true,
    });
    if (!agreed) return;

    setBusy('restore');
    finishRestore(restoreBackup(db, payload));
  }

  async function doUndo() {
    setError(null);
    setMessage(null);
    const agreed = await confirm({
      title: 'Put your previous data back?',
      message: 'This replaces what is in Daily Mint now with what was here before the last restore. Anything you added since is set aside, and you can undo this the same way.',
      confirmLabel: 'Put it back',
      destructive: true,
    });
    if (!agreed) return;
    setBusy('undo');
    finishRestore(undoLastRestore(db));
  }

  /** The app around the database has to follow it: settings, store, screens. */
  function finishRestore(result: RestoreResult) {
    setBusy(null);
    if (result.ok) {
      // The backup carried its own preferences row; the store is a cache of
      // that row and must follow it, or every amount renders in the OLD
      // currency's precision until the app is relaunched.
      // An older backup lacks categories the app now files records under. They
      // are normally added at launch; without this, correcting a balance right
      // after a restore would fail.
      categoriesRepo.seedDefaults(db);
      const prefs = preferencesRepo.ensure(db);
      usePreferencesStore.getState().hydrate({
        currencyCode: prefs.currency_code,
        currencyMinorUnits: prefs.currency_minor_units,
        showDecimals: prefs.show_decimals === 1,
        financialMonthStartDay: prefs.financial_month_start_day,
        dateFormat: prefs.date_format,
        theme: prefs.theme,
      });
      refresh();
      setMessage(
        `Restored ${result.counts.transactions} transactions across ${result.counts.accounts} accounts.`
      );
    } else {
      setError([result.reason, ...result.details]);
    }
  }

  /**
   * What a backup would actually contain, counted from the live snapshot.
   *
   * The screen previously offered "Create a backup" without ever saying what
   * was in it, so a backup of an empty database looked identical to a backup of
   * a year's records.
   */
  const undoFrom = restoreSnapshotRepo.takenAt(db);
  // Restoring an empty file must not hide the way back.
  const nothingToBackUp = transactions.length === 0 && accounts.length === 0 && undoFrom === null;

  if (nothingToBackUp) {
    return (
      <Screen scroll>
        <EmptyState
          icon="database-arrow-down-outline"
          title="Nothing to back up yet"
          body="A backup is a copy of your own records. There are none on this device so far."
          hints={[
            'One file holds your accounts, transactions, budgets and goals.',
            'It never contains your encryption key, so keep it somewhere you trust.',
            'You can restore a backup from another device at any time.',
          ]}
          actionLabel="Restore from a backup"
          onAction={doRestore}
          secondaryActionLabel="Add a record instead"
          onSecondaryAction={() => router.push('/transaction/new')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <SectionHeader title="What a backup holds" />
      <ListCard>
        <DetailRow label="Transactions" value={String(transactions.length)} />
        <DetailRow label="Accounts" value={String(accounts.length)} />
        <DetailRow label="Categories" value={String(categories.length)} />
        <DetailRow label="Budgets" value={String(budgets.length)} />
        <DetailRow label="Loans" value={String(loans.length)} />
      </ListCard>

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">Backup</AppText>
        <AppText variant="caption" tone="secondary">
          A backup is a single file containing your accounts, transactions,
          budgets, goals and loans. It does NOT contain your encryption key, so keep the
          file somewhere you trust.
        </AppText>
        <Button
          label="Create a backup"
          block
          onPress={doExportBackup}
          loading={busy === 'backup'}
          testID="export-backup"
        />
        <Button
          label="Restore from a backup"
          intent="secondary"
          block
          onPress={doRestore}
          loading={busy === 'restore'}
          testID="restore-backup"
        />
      </Card>

      {undoFrom === null ? null : (
        <Card style={{ gap: theme.spacing.sm }}>
          <AppText variant="micro" tone="secondary">Undo the last restore</AppText>
          <AppText variant="caption" tone="secondary">
            What was here before you restored on {restoredOn(undoFrom)} is kept on
            this phone, encrypted, for 30 days.
          </AppText>
          <Button
            label="Put my previous data back"
            intent="secondary"
            block
            onPress={() => void doUndo()}
            loading={busy === 'undo'}
            testID="undo-restore"
          />
        </Card>
      )}

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">Export</AppText>
        <AppText variant="caption" tone="secondary">
          CSV opens in any spreadsheet. Amounts are plain numbers so the column
          adds up; a transfer is two lines, out and in. A CSV cannot be
          restored — use a backup for that.
        </AppText>
        <Button
          label="Export transactions as CSV"
          intent="secondary"
          block
          onPress={doExportCsv}
          loading={busy === 'csv'}
          testID="export-csv"
        />
      </Card>

      <Card style={{ gap: theme.spacing.xs }}>
        <AppText variant="micro" tone="secondary">What this does not do</AppText>
        <AppText variant="caption" tone="secondary">
          Daily Mint never uploads your records. A backup goes wherever you send
          it with the share sheet, and nowhere else. There is no automatic cloud
          copy, so if you lose this device without a backup, the data is gone.
        </AppText>
      </Card>

      {message ? (
        <AppText variant="label" tone="brand" testID="data-message">{message}</AppText>
      ) : null}

      {error ? (
        <Card style={{ gap: theme.spacing.xs, borderColor: theme.colors.error }}>
          <AppText variant="label" tone="error">Could not finish</AppText>
          {error.slice(0, 6).map((line, i) => (
            <AppText key={i} variant="caption" tone="secondary">{line}</AppText>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
