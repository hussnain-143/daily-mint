import { Pressable, View, useWindowDimensions } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { CategoryIcon } from './CategoryIcon';
import { Money } from './Money';

/** One answer on the form, as a pill that opens its list. */
export function Choice({
  icon, text, label, onPress, muted = false, testID,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  text: string;
  label: string;
  onPress: () => void;
  muted?: boolean;
  testID: string;
}) {
  const theme = useTheme();
  // Two to a row once text is enlarged; three would leave a few letters each.
  const { fontScale } = useWindowDimensions();
  const ink = muted ? theme.colors.textSecondary : theme.colors.textPrimary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: fontScale > 1.2 ? '40%' : 0,
        minHeight: theme.hitTarget.min,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: theme.spacing.sm,
        borderRadius: theme.radius.pill,
        backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
      })}
    >
      <MaterialCommunityIcons name={icon} size={19} color={ink} />
      <AppText variant="label" numberOfLines={1} style={{ color: ink, flexShrink: 1 }}>{text}</AppText>
    </Pressable>
  );
}

/** One side of a transfer. */
export function AccountPick({
  label, name, icon, color, balance, onPress, testID,
}: {
  label: string;
  name: string | undefined;
  icon: string | null | undefined;
  color: string | null | undefined;
  balance: number;
  onPress: () => void;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${name ?? 'no account'}. Changes the account.`}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.lg,
        backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
      })}
    >
      <CategoryIcon icon={icon ?? null} color={color ?? null} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="caption" tone="secondary">{label}</AppText>
        <AppText variant="bodyStrong" numberOfLines={1}>{name ?? 'Choose an account'}</AppText>
      </View>
      {name ? <Money minor={balance} bare variant="amountRow" tone={balance < 0 ? 'expense' : 'neutral'} /> : null}
      <MaterialCommunityIcons name="chevron-down" size={22} color={theme.colors.textSecondary} />
    </Pressable>
  );
}
