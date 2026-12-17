import { View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ListCard, ICON_ROW_INSET } from '@/components/ui/ListCard';
import { useTheme, useThemePreference } from '@/theme/ThemeProvider';
import { usePreferencesStore } from '@/store/preferences';
import type { ThemePreference } from '@/store/preferences';
import { useDatabase } from '@/database/DatabaseProvider';
import { preferencesRepo } from '@/database/repositories/preferences';
import { DATE_FORMATS, formatDate, todayIso } from '@/services/finance/dates';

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
  label,
  detail,
  onPress,
  testID,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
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
          width: 40,
          height: 40,
          borderRadius: theme.radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.brandSubtle,
        }}
      >
        <MaterialCommunityIcons name={icon} size={theme.iconSize.md} color={theme.colors.brand} />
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
  const dateFormat = usePreferencesStore((s) => s.dateFormat);
  const setDateFormat = usePreferencesStore((s) => s.setDateFormat);

  // Write through to the database as well as the store. The store is a
  // render-time cache; without persisting, every choice here would be lost on
  // the next launch.
  function chooseTheme(value: ThemePreference) {
    setPreference(value);
    preferencesRepo.update(db, { theme: value });
  }

  function toggleDecimals(next: boolean) {
    setShowDecimals(next);
    preferencesRepo.update(db, { show_decimals: next ? 1 : 0 });
  }

  return (
    <Screen scroll>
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
        <Pressable
          onPress={() => toggleDecimals(!showDecimals)}
          accessibilityRole="switch"
          accessibilityState={{ checked: showDecimals }}
          accessibilityLabel="Show decimals"
          testID="toggle-decimals"
          style={{
            minHeight: theme.hitTarget.min,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flex: 1, paddingRight: theme.spacing.base }}>
            <AppText variant="body">Show decimals</AppText>
            <AppText variant="caption" tone="secondary">
              Paisa are not in practical circulation, so this is off by default.
            </AppText>
          </View>
          <View
            style={{
              width: 48,
              height: 28,
              borderRadius: theme.radius.pill,
              padding: 3,
              backgroundColor: showDecimals ? theme.colors.brand : theme.colors.surfaceMuted,
              alignItems: showDecimals ? 'flex-end' : 'flex-start',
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
      </Card>

      <SectionHeader title="Date format" />
      <Card style={{ gap: theme.spacing.xs }}>
        {DATE_FORMATS.map((pattern) => {
          const selected = pattern === dateFormat;
          return (
            <Pressable
              key={pattern}
              onPress={() => {
                preferencesRepo.update(db, { date_format: pattern });
                setDateFormat(pattern);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Date format: ${formatDate(todayIso(), pattern)}`}
              testID={`date-format-${pattern}`}
              style={{
                minHeight: theme.hitTarget.min,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: theme.spacing.sm,
              }}
            >
              {/* Shown as today's date, not as a pattern: "dd/MM/yyyy" asks
                  the reader to parse a format string. */}
              <AppText variant="body" tone={selected ? 'brand' : 'primary'}>
                {formatDate(todayIso(), pattern)}
              </AppText>
              {selected ? (
                <AppText variant="label" tone="brand">
                  Selected
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </Card>

      <SectionHeader title="Your data" />
      <ListCard inset={ICON_ROW_INSET}>
        <NavRow
          icon="wallet-outline"
          label="Accounts"
          detail="Add, archive or restore where you keep money"
          onPress={() => router.push('/accounts')}
          testID="open-accounts"
        />
        <NavRow
          icon="shape-outline"
          label="Categories"
          detail="Rename, recolour or retire your categories"
          onPress={() => router.push('/categories')}
          testID="open-categories"
        />
        <NavRow
          icon="bell-outline"
          label="Notifications"
          detail="Budget alerts, reminders and quiet hours"
          onPress={() => router.push('/settings/notifications')}
          testID="open-notifications"
        />
        <NavRow
          icon="lock-outline"
          label="Security"
          detail="App lock, PIN and biometric unlock"
          onPress={() => router.push('/settings/security')}
          testID="open-security"
        />
        <NavRow
          icon="database-arrow-down-outline"
          label="Backup and restore"
          detail="Save a copy of everything, or bring it back"
          onPress={() => router.push('/settings/data')}
          testID="open-data-settings"
        />
      </ListCard>

      <SectionHeader title="About" />
      <Card style={{ gap: theme.spacing.xs }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="body">Daily Mint</AppText>
          <AppText variant="body" tone="secondary">0.1.0</AppText>
        </View>
        <AppText variant="caption" tone="secondary">
          Your financial records are stored on this device only. There is no
          account to create and nothing is uploaded. Cloud backup is opt-in and
          not yet available.
        </AppText>
      </Card>
    </Screen>
  );
}
