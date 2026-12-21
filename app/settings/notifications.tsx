import { useState } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useTheme } from '@/theme/ThemeProvider';
import { useNotifications } from '@/hooks/useNotifications';
import { formatHour12 } from '@/services/finance/dates';
import type { NotificationSettings } from '@/services/notifications/plan';

function Toggle({
  label,
  description,
  value,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: !!disabled }}
      accessibilityLabel={label}
      testID={testID}
      style={{
        minHeight: theme.hitTarget.min,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <View style={{ flex: 1, paddingRight: theme.spacing.base }}>
        <AppText variant="body">{label}</AppText>
        {description ? (
          <AppText variant="caption" tone="secondary">{description}</AppText>
        ) : null}
      </View>
      <View
        style={{
          width: 48,
          height: 28,
          borderRadius: theme.radius.pill,
          padding: 3,
          backgroundColor: value ? theme.colors.brand : theme.colors.surfaceMuted,
          alignItems: value ? 'flex-end' : 'flex-start',
        }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.surface,
          }}
        />
      </View>
    </Pressable>
  );
}

export default function NotificationSettingsScreen() {
  const theme = useTheme();
  const {
    permission, settings, scheduledCount,
    save, requestPermission, openSystemSettings,
  } = useNotifications();

  const [busy, setBusy] = useState(false);

  async function update(patch: Partial<NotificationSettings>) {
    setBusy(true);
    await save({ ...settings, ...patch });
    setBusy(false);
  }

  async function enable() {
    setBusy(true);
    const state = await requestPermission();
    if (state === 'granted') await save({ ...settings, enabled: true });
    setBusy(false);
  }

  const granted = permission === 'granted';
  const subToggleDisabled = !granted || !settings.enabled || busy;

  return (
    <Screen scroll>
      {/*
        Permission is explained BEFORE it is requested. An unexplained prompt is
        the fastest route to a permanent refusal, and once blocked the system
        will not ask again.
      */}
      {!granted ? (
        <Card style={{ gap: theme.spacing.sm }}>
          <AppText variant="micro" tone="secondary">PERMISSION NEEDED</AppText>
          <AppText variant="body">
            Daily Mint can remind you about bills, tell you when a budget is
            running out, and nudge you about savings.
          </AppText>
          <AppText variant="caption" tone="secondary">
            Reminders are created on this device. Nothing is sent to a server,
            and an amount is never shown in a notification.
          </AppText>

          {permission === 'blocked' ? (
            <>
              <AppText variant="label" tone="error">
                Notifications are turned off for Daily Mint in your system
                settings, so we cannot ask again from here.
              </AppText>
              <Button
                label="Open system settings"
                block
                onPress={openSystemSettings}
                testID="open-system-settings"
              />
            </>
          ) : permission === 'unavailable' ? (
            <AppText variant="label" tone="secondary">
              This device cannot show notifications.
            </AppText>
          ) : (
            <Button
              label="Turn on notifications"
              block
              loading={busy}
              onPress={enable}
              testID="enable-notifications"
            />
          )}
        </Card>
      ) : (
        <>
          <SectionHeader title="Notifications" />
          <Card style={{ gap: theme.spacing.md }}>
          <Toggle
            label="Enable notifications"
            description={
              settings.enabled
                ? `${scheduledCount} reminder${scheduledCount === 1 ? '' : 's'} scheduled.`
                : 'Everything below is paused while this is off.'
            }
            value={settings.enabled}
            onChange={(v) => void update({ enabled: v })}
            disabled={busy}
            testID="toggle-enabled"
          />
          </Card>
        </>
      )}

      <SectionHeader title="What to tell me about" />
      <Card style={{ gap: theme.spacing.md }}>
        <Toggle
          label="Daily reminder"
          description={`Every day at ${formatHour12(settings.reminderHour)}, a nudge to record what you spent.`}
          value={settings.dailyReminder}
          onChange={(v) => void update({ dailyReminder: v })}
          disabled={subToggleDisabled}
          testID="toggle-daily"
        />
        <Toggle
          label="Budget alerts"
          description="When a budget passes one of your thresholds."
          value={settings.budgetAlerts}
          onChange={(v) => void update({ budgetAlerts: v })}
          disabled={subToggleDisabled}
          testID="toggle-budget"
        />
        <Toggle
          label="Bill reminders"
          description="The day before a recurring payment is due."
          value={settings.recurring}
          onChange={(v) => void update({ recurring: v })}
          disabled={subToggleDisabled}
          testID="toggle-recurring"
        />
        <Toggle
          label="Savings nudges"
          description="A monthly reminder about goals you are still working on."
          value={settings.savings}
          onChange={(v) => void update({ savings: v })}
          disabled={subToggleDisabled}
          testID="toggle-savings"
        />
        <Toggle
          label="Monthly summary"
          description="A recap once each financial month ends."
          value={settings.monthlySummary}
          onChange={(v) => void update({ monthlySummary: v })}
          disabled={subToggleDisabled}
          testID="toggle-summary"
        />
      </Card>

      <SectionHeader title="Budget thresholds" />
      <Card style={{ gap: theme.spacing.md }}>
        <AppText variant="caption" tone="secondary">
          Tell me when a budget reaches these points. Crossing several at once
          sends one notification, not several.
        </AppText>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
          {[25, 50, 75, 80, 90, 100].map((t) => {
            const active = settings.budgetThresholds.includes(t);
            return (
              <Pressable
                key={t}
                onPress={() =>
                  void update({
                    budgetThresholds: active
                      ? settings.budgetThresholds.filter((x) => x !== t)
                      : [...settings.budgetThresholds, t].sort((a, b) => a - b),
                  })
                }
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active, disabled: subToggleDisabled }}
                accessibilityLabel={`${t} percent`}
                testID={`threshold-${t}`}
                disabled={subToggleDisabled}
                style={{
                  minHeight: theme.hitTarget.min,
                  paddingHorizontal: theme.spacing.base,
                  justifyContent: 'center',
                  borderRadius: theme.radius.md,
                  borderWidth: theme.borderWidth.hairline,
                  borderColor: active ? theme.colors.brand : theme.colors.border,
                  backgroundColor: active ? theme.colors.brandSubtle : 'transparent',
                  opacity: subToggleDisabled ? 0.45 : 1,
                }}
              >
                <AppText variant="label" tone={active ? 'brand' : 'secondary'}>{t}%</AppText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <SectionHeader title="When" />
      <Card style={{ gap: theme.spacing.md }}>
        <AppText variant="caption" tone="secondary">
          Scheduled reminders arrive at this hour.
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            {[7, 8, 9, 12, 18, 20].map((h) => {
              const active = settings.reminderHour === h;
              return (
                <Pressable
                  key={h}
                  onPress={() => void update({ reminderHour: h })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active, disabled: subToggleDisabled }}
                  accessibilityLabel={formatHour12(h)}
                  testID={`hour-${h}`}
                  disabled={subToggleDisabled}
                  style={{
                    minHeight: theme.hitTarget.min,
                    paddingHorizontal: theme.spacing.base,
                    justifyContent: 'center',
                    borderRadius: theme.radius.md,
                    borderWidth: theme.borderWidth.hairline,
                    borderColor: active ? theme.colors.brand : theme.colors.border,
                    backgroundColor: active ? theme.colors.brandSubtle : 'transparent',
                    opacity: subToggleDisabled ? 0.45 : 1,
                  }}
                >
                  <AppText variant="label" tone={active ? 'brand' : 'secondary'}>
                    {formatHour12(h)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        <Toggle
          label={`Quiet hours (${formatHour12(22)} – ${formatHour12(7)})`}
          description="A reminder due in this window arrives afterwards instead. It is never moved earlier."
          value={settings.quietStart !== null}
          onChange={(v) =>
            void update(v ? { quietStart: 22, quietEnd: 7 } : { quietStart: null, quietEnd: null })
          }
          disabled={subToggleDisabled}
          testID="toggle-quiet"
        />
      </Card>

      <AppText variant="caption" tone="secondary">
        Reminders are scheduled on this device. Android may deliver them a
        little late to save battery, so treat the time as approximate.
      </AppText>
    </Screen>
  );
}
