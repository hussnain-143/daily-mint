import { useState } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AmountField } from '@/components/ui/AmountField';
import { EmptyState } from '@/components/ui/EmptyState';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger, useActiveAccounts } from '@/hooks/useLedger';
import { useFormGuard } from '@/hooks/useUnsavedChanges';
import { FormError } from '@/components/ui/FormError';
import { goalsRepo } from '@/database/repositories/goals';
import { parseAmount, toInputString } from '@/services/finance/money';
import { todayIso, addMonths, isValidIso, formatDate } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

type Model = 'earmark' | 'linked';

/**
 * Create or edit a goal, chosen by the `id` param.
 *
 * How a goal is tracked is fixed once it exists, so that card is left out of
 * an edit.
 */
export default function NewGoalScreen() {
  const theme = useTheme();
  const toast = useToast();
  const router = useRouter();
  const db = useDatabase();
  const { goals, refresh } = useLedger();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = id ? goals.find((g) => g.id === id) : undefined;
  const accounts = useActiveAccounts();
  const { currencyCode, currencyMinorUnits } = usePreferencesStore();

  const [name, setName] = useState(() => existing?.name ?? '');
  const [target, setTarget] = useState(() =>
    existing ? toInputString(existing.target_amount, currencyMinorUnits) : ''
  );
  const [model, setModel] = useState<Model>('earmark');
  const [linkedAccountId, setLinkedAccountId] = useState('');
  const [targetDate, setTargetDate] = useState<string | null>(() =>
    existing ? existing.target_date : addMonths(todayIso(), 6)
  );
  const [error, setErrorText] = useState<string | null>(null);
  /** The field the message is about, so the right box turns red. */
  const [errorField, setErrorField] = useState<'name' | 'target' | null>(null);
  const setError = (message: string | null, field: 'name' | 'target' | null = null) => {
    setErrorText(message);
    setErrorField(field);
  };
  const { release } = useFormGuard([name, target, model, linkedAccountId, targetDate]);

  const money = { code: currencyCode, minorUnits: currencyMinorUnits, symbol: '', showDecimals: true };

  const [saving, setSaving] = useState(false);

  function save() {
    if (saving) return;
    if (!name.trim()) {
      setError('Give the goal a name.', 'name');
      return;
    }
    const amount = parseAmount(target, money);
    if (amount === null || amount <= 0) {
      setError('Enter a target amount greater than zero.', 'target');
      return;
    }
    if (!existing && model === 'linked' && !linkedAccountId) {
      setError('Choose the account this goal tracks.');
      return;
    }
    if (targetDate && !isValidIso(targetDate)) {
      setError('That target date is not a real date.');
      return;
    }

    /*
     * The write was unguarded. The database's own triggers enforce that a
     * goal is either earmarked or linked and never both, so a refusal is
     * reachable from here — and it would have thrown straight through the
     * screen rather than telling the user anything.
     */
    setSaving(true);
    try {
      if (existing) {
        goalsRepo.update(db, existing.id, {
          name: name.trim(),
          targetAmount: amount,
          targetDate,
        });
      } else {
        goalsRepo.create(db, {
          name: name.trim(),
          targetAmount: amount,
          targetDate,
          linkedAccountId: model === 'linked' ? linkedAccountId : null,
        });
      }
    } catch (e) {
      // The form keeps everything that was typed.
      setSaving(false);
      setError(e instanceof Error ? e.message : 'Could not save the goal.');
      return;
    }

    refresh();
    toast(existing ? 'Goal updated' : 'Goal created');
    release();
    router.back();
  }

  // An id that matches nothing must not fall through to creating a goal.
  if (id && !existing) {
    return (
      <Screen>
        <EmptyState
          icon="target"
          tone="attention"
          title="Goal not found"
          body="It may have been deleted."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      {existing ? <Stack.Screen options={{ title: 'Edit goal' }} /> : null}
      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          Goal
        </AppText>
        <TextInput
          value={name}
          onChangeText={(v) => { setName(v); setError(null); }}
          placeholder="New laptop"
          placeholderTextColor={theme.colors.textSecondary}
          accessibilityLabel="Goal name"
          testID="goal-name"
          style={[inputStyle(theme), errorField === 'name' ? { borderColor: theme.colors.error } : null]}
        />
        <AmountField
          label="Target amount"
          value={target}
          onChange={(v) => { setTarget(v); setError(null); }}
          error={errorField === 'target'}
          testID="goal-target"
        />
      </Card>

      {existing ? null : (
      <Card style={{ gap: theme.spacing.md }}>
        <AppText variant="micro" tone="secondary">
          How to track it
        </AppText>
        {/*
          The two models are mutually exclusive and explained in plain words,
          because choosing wrongly is the one thing that makes a goal's number
          confusing later. The database refuses to let them mix.
        */}
        <ModelOption
          active={model === 'earmark'}
          onPress={() => { setModel('earmark'); setError(null); }}
          title="Set aside from what I have"
          body="The amount leaves the account you choose and is held for this goal until you withdraw it."
          testID="model-earmark"
        />
        <ModelOption
          active={model === 'linked'}
          onPress={() => { setModel('linked'); setError(null); }}
          title="Track a savings account"
          body="Progress is that account's balance. Transfer money in to make progress."
          testID="model-linked"
        />

        {model === 'linked' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
              {accounts.map((a) => {
                const active = a.id === linkedAccountId;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => { setLinkedAccountId(a.id); setError(null); }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    testID={`link-${a.id}`}
                    style={{
                      minHeight: theme.hitTarget.min,
                      paddingHorizontal: theme.spacing.base,
                      justifyContent: 'center',
                      borderRadius: theme.radius.pill,
                      borderWidth: theme.borderWidth.hairline,
                      borderColor: active ? theme.colors.brand : theme.colors.border,
                      backgroundColor: active ? theme.colors.brandSubtle : theme.colors.surface,
                    }}
                  >
                    <AppText variant="label" tone={active ? 'brand' : 'secondary'}>
                      {a.name}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : null}
      </Card>
      )}

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          Target date
        </AppText>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center' }}>
          <Button label="−1 mo" intent="secondary" onPress={() => setTargetDate((d) => addMonths(d ?? todayIso(), -1))} />
          <AppText variant="label" tone="secondary" style={{ flex: 1, textAlign: 'center' }}>
            {targetDate ? formatDate(targetDate) : 'No date'}
          </AppText>
          <Button label="+1 mo" intent="secondary" onPress={() => setTargetDate((d) => (d ? addMonths(d, 1) : addMonths(todayIso(), 1)))} />
        </View>
        <Button
          label={targetDate ? 'Remove date' : 'Add a date'}
          intent="ghost"
          onPress={() => setTargetDate((d) => (d ? null : addMonths(todayIso(), 6)))}
          testID="toggle-date"
        />
      </Card>

      <FormError message={error} testID="goal-error" />

      <Button label={existing ? 'Save changes' : 'Create goal'} block onPress={save} loading={saving} testID="save-goal" />
    </Screen>
  );
}

function inputStyle(theme: ReturnType<typeof useTheme>) {
  return {
    height: theme.control.inputHeight,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: theme.borderWidth.thick,
    borderColor: theme.colors.borderStrong,
    color: theme.colors.textPrimary,
    ...theme.text.body,
  };
}

function ModelOption({
  active, onPress, title, body, testID,
}: {
  active: boolean; onPress: () => void; title: string; body: string; testID: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      testID={testID}
      style={{
        padding: theme.spacing.md,
        gap: 2,
        borderRadius: theme.radius.md,
        borderWidth: theme.borderWidth.hairline,
        borderColor: active ? theme.colors.brand : theme.colors.border,
        backgroundColor: active ? theme.colors.brandSubtle : 'transparent',
      }}
    >
      <AppText variant="bodyStrong" tone={active ? 'brand' : 'primary'}>
        {title}
      </AppText>
      <AppText variant="caption" tone="secondary">
        {body}
      </AppText>
    </Pressable>
  );
}
