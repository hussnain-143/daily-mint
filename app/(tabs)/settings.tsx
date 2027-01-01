import { View, Pressable } from 'react-native';
import { useState } from 'react';
import { StartDayPicker } from '@/components/ui/StartDayPicker';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { Button } from '@/components/ui/Button';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ListCard, ICON_ROW_INSET } from '@/components/ui/ListCard';
import { APP_VERSION } from '@/services/appVersion';
import { useTheme, useThemePreference } from '@/theme/ThemeProvider';
import { usePreferencesStore } from '@/store/preferences';
import type { ThemePreference } from '@/store/preferences';
import { useDatabase } from '@/database/DatabaseProvider';
import { preferencesRepo } from '@/database/repositories/preferences';
import { HeroSurface } from '@/components/ui/HeroSurface';
import { BrandMark } from '@/components/ui/BrandMark';
import { resolveTile, type CategoryColorKey } from '@/domain/categoryIcons';

const OPTIONS: { value: ThemePreference; label: string; icon: 'white-balance-sunny' | 'weather-night' | 'cellphone-cog' }[] = [
  { value: 'light', label: 'Light', icon: 'white-balance-sunny' },
  { value: 'dark', label: 'Dark', icon: 'weather-night' },
  { value: 'system', label: 'System', icon: 'cellphone-cog' },
];

/**
 * A tappable navigation row. Module scope, so it is not recreated per render.
 *
 * Replaces three stacked full-width secondary buttons, which read as an
 * unfinished form rather than a settings list.
 */
function NavRow({
  icon,
  color,
  label,
  detail,
  onPress,
  testID,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  color: CategoryColorKey;
  label: string;
  detail: string;
  onPress: () => void;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${detail}`}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        minHeight: theme.control.rowMinHeight,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.sm,
        backgroundColor: pressed ? theme.colors.surfacePressed : 'transparent',
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: resolveTile(color),
        }}
      >
        <MaterialCommunityIcons name={icon} size={theme.iconSize.lg} color={theme.colors.onTile} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>{label}</AppText>
        <AppText variant="caption" tone="secondary" numberOfLines={2}>{detail}</AppText>
      </View>
      <MaterialCommunityIcons
        name="chevron-right"
        size={theme.iconSize.lg}
        color={theme.colors.textSecondary}
      />
    </Pressable>
  );
}

function ThemeOption({
  option,
  active,
  onPress,
}: {
  option: (typeof OPTIONS)[number];
  active: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${option.label} theme`}
      testID={`theme-${option.value}`}
      style={{
        flex: 1,
        minHeight: 72,
        gap: theme.spacing.xs,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: theme.radius.md,
        borderWidth: active ? theme.borderWidth.thick : theme.borderWidth.hairline,
        borderColor: active ? theme.colors.brand : theme.colors.border,
        backgroundColor: active ? theme.colors.brandSubtle : 'transparent',
      }}
    >
      <MaterialCommunityIcons
        name={option.icon}
        size={theme.iconSize.lg}
        color={active ? theme.colors.brand : theme.colors.textSecondary}
      />
      <AppText variant="label" tone={active ? 'brand' : 'secondary'}>
        {option.label}
      </AppText>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const db = useDatabase();
  const { preference, setPreference } = useThemePreference();
  const showDecimals = usePreferencesStore((s) => s.showDecimals);
  const setShowDecimals = usePreferencesStore((s) => s.setShowDecimals);
  const currencyCode = usePreferencesStore((s) => s.currencyCode);

  // Write through to the database as well as the store. The store is a
  // render-time cache; without persisting, every choice here would be lost on
  // the next launch.
  function chooseTheme(value: ThemePreference) {
    setPreference(value);
    preferencesRepo.update(db, { theme: value });
  }

  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);
  const [pickingDay, setPickingDay] = useState(false);
  function chooseStartDay(day: number) {
    usePreferencesStore.getState().hydrate({ financialMonthStartDay: day });
    preferencesRepo.update(db, { financial_month_start_day: day });
    setPickingDay(false);
  }

  function toggleDecimals(next: boolean) {
    setShowDecimals(next);
    preferencesRepo.update(db, { show_decimals: next ? 1 : 0 });
  }

  return (
    <Screen scroll>
      {/*
        The app's own card, in the splash's language: the mark, the version,
        and the single promise the whole product rests on. It replaces the
        "About" card at the bottom, which nobody scrolled to, and the date
        format picker, which offered four ways to write a date that the rest
        of the app never asked for.
      */}
      <HeroSurface testID="settings-hero">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.base }}>
          <BrandMark size={58} color={theme.colors.heroMark} leafColor={theme.colors.heroLeaf} ground={theme.colors.hero} accessibilityHidden />
          <View style={{ flex: 1 }}>
            <AppText variant="title2" style={{ color: theme.colors.onHero }}>Daily Mint</AppText>
            <AppText variant="caption" style={{ color: theme.colors.onHeroMuted }}>
              Version {APP_VERSION} · {currencyCode}
            </AppText>
          </View>
        </View>
        <AppText variant="label" style={{ color: theme.colors.onHero }}>
          Everything stays on this phone. No account, nothing uploaded.
        </AppText>
      </HeroSurface>

      <SectionHeader title="Your data" />
      <ListCard inset={ICON_ROW_INSET}>
        <NavRow
          icon="wallet-outline"
          color="mint"
          label="Accounts"
          detail="Add, archive or restore where you keep money"
          onPress={() => router.push('/accounts')}
          testID="open-accounts"
        />
        <NavRow
          icon="hand-coin-outline"
          color="yellow"
          label="Loans"
          detail="Money you lent or borrowed, and what is still owed"
          onPress={() => router.push('/loans')}
          testID="open-loans"
        />
        <NavRow
          icon="flag-outline"
          color="blue"
          label="Savings goals"
          detail="Set money aside for something, and see how close you are"
          onPress={() => router.push('/goals')}
          testID="open-goals"
        />
        <NavRow
          icon="shape-outline"
          color="purple"
          label="Categories"
          detail="Rename, recolour or retire your categories"
          onPress={() => router.push('/categories')}
          testID="open-categories"
        />
        <NavRow
          icon="bell-outline"
          color="coral"
          label="Notifications"
          detail="Budget alerts, reminders and quiet hours"
          onPress={() => router.push('/settings/notifications')}
          testID="open-notifications"
        />
        <NavRow
          icon="database-arrow-down-outline"
          color="teal"
          label="Backup and restore"
          detail="Save a copy of everything, or bring it back"
          onPress={() => router.push('/settings/data')}
          testID="open-data-settings"
        />
      </ListCard>

      <SectionHeader title="Appearance" />
      <Card style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          {OPTIONS.map((o) => (
            <ThemeOption
              key={o.value}
              option={o}
              active={preference === o.value}
              onPress={() => chooseTheme(o.value)}
            />
          ))}
        </View>
        <AppText variant="caption" tone="secondary">
          System follows your phone&rsquo;s light and dark setting.
        </AppText>
      </Card>

      <SectionHeader title={`Currency · ${currencyCode}`} />
      <Card>
        <SwitchRow
          label="Show decimals"
          description="Paisa are not in practical circulation, so this is off by default."
          value={showDecimals}
          onChange={toggleDecimals}
          testID="toggle-decimals"
        />
      </Card>

      <SectionHeader title="Your month" />
      <Card style={{ gap: theme.spacing.md }}>
        <AppText variant="body">Starts on day {startDay}</AppText>
        <AppText variant="caption" tone="secondary">
          Set it to your pay day, and budgets and reports run from one pay day to
          the next. Changing it regroups past months too; no record changes.
        </AppText>
        {pickingDay ? (
          <StartDayPicker value={startDay} onChange={chooseStartDay} />
        ) : (
          <Button label="Change the day" intent="secondary" block onPress={() => setPickingDay(true)} testID="change-start-day" />
        )}
      </Card>
    </Screen>
  );
}
