import { useState } from 'react';
import { ScrollView } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { DatabaseDamagedError, DatabaseKeyMissingError } from '@/database/errors';
import { restoreOverDamaged, restoreWithoutKey } from '@/database/recovery';
import { pickBackupFile } from '@/services/backup/files';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Shown when the database will not open.
 *
 * It always offers a way forward. "Try again" covers anything that may pass:
 * secure storage not ready, a full disk since cleared. Restoring is offered
 * only when THIS file cannot be read, because it sets that file aside; for any
 * other failure the records may be perfectly good.
 */
export function DatabaseFailure({
  error,
  onRetry,
}: {
  error: Error;
  /** Runs start-up again: after a restore, or just to try once more. */
  onRetry: () => void;
}) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string[] | null>(null);

  const keyMissing = error instanceof DatabaseKeyMissingError;
  const damaged = error instanceof DatabaseDamagedError;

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
      const result = await (keyMissing ? restoreWithoutKey(payload) : restoreOverDamaged(payload));
      if (result.ok) onRetry();
      else setProblem([result.reason, ...result.details.slice(0, 5)]);
    } catch (e) {
      setProblem([e instanceof Error ? e.message : String(e)]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        flexGrow: 1,
        padding: theme.spacing.lg,
        justifyContent: 'center',
        gap: theme.spacing.md,
      }}
    >
      <AppText variant="title2" accessibilityRole="header">Daily Mint could not open your data</AppText>
      <AppText variant="body" tone="secondary">{error.message}</AppText>
      <AppText variant="caption" tone="secondary">
        {keyMissing
          ? 'Your records have not been deleted. They are encrypted and cannot be read without the key, so restoring a backup is the way forward. The unreadable file is kept on this device.'
          : damaged
            ? 'Try again first. If it keeps happening, restore a backup. The damaged file is kept on this device, not deleted.'
            : 'Your records have not been deleted. Try again, or restart your phone and open Daily Mint once more. Do not uninstall the app or clear its data: that erases your records.'}
      </AppText>
      {keyMissing ? null : (
        <Button label="Try again" block disabled={busy} onPress={onRetry} testID="retry-open" />
      )}
      {keyMissing || damaged ? (
        <Button
          label="Restore from a backup"
          intent={keyMissing ? 'primary' : 'secondary'}
          block
          loading={busy}
          onPress={() => void restore()}
          testID="recover-from-backup"
        />
      ) : null}
      {keyMissing ? (
        <Button label="Try again" intent="ghost" block disabled={busy} onPress={onRetry} testID="retry-open" />
      ) : null}
      {problem?.map((line, i) => (
        <AppText key={i} variant="caption" tone="error" accessibilityLiveRegion="polite" testID="recover-error">
          {line}
        </AppText>
      ))}
    </ScrollView>
  );
}
