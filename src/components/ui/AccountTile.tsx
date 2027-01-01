import { Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { resolveIcon, resolveTile } from '@/domain/categoryIcons';
import type { AccountRow } from '@/database/repositories/accounts';
import { AppText } from './AppText';
import { Money, useMoneyDescription } from './Money';

/** An account as a block of its own colour, for Home. */
export function AccountTile({
  account,
  balance,
  strong = false,
  width,
  onPress,
}: {
  account: AccountRow;
  balance: number;
  /** The first account, in the darkest block. */
  strong?: boolean;
  /** Fixed when the tiles scroll sideways; otherwise they share the row. */
  width?: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const ink = strong ? theme.colors.onTileStrong : theme.colors.onTile;
  const balanceLabel = useMoneyDescription(balance);
  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${account.name}, ${balanceLabel}`}
      testID={`home-account-${account.id}`}
      style={({ pressed }) => ({
        ...(width ? { width } : { flex: 1 }),
        gap: 2,
        padding: theme.spacing.base,
        borderRadius: theme.radius.lg,
        backgroundColor: strong ? theme.colors.tileStrong : resolveTile(account.color),
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <MaterialCommunityIcons
        name={resolveIcon(account.icon) as React.ComponentProps<typeof MaterialCommunityIcons>['name']}
        size={24}
        color={ink}
      />
      <AppText variant="label" numberOfLines={1} style={{ color: ink, marginTop: 2 }}>{account.name}</AppText>
      {/* Overdrawn is said by the minus sign: red is unreadable on these blocks. */}
      <Money
        minor={balance}
        bare
        variant="amountMedium"
        tone="inherit"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={{ color: ink }}
      />
    </Pressable>
  );
}
