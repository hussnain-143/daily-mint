import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { CategoryIcon } from './CategoryIcon';
import { Money, useMoneyDescription } from './Money';
import type { AccountRow } from '@/database/repositories/accounts';

const TYPE_LABEL: Record<AccountRow['type'], string> = {
  cash: 'Cash',
  bank: 'Bank account',
  wallet: 'Digital wallet',
  other: 'Other',
};

export function AccountCard({
  account,
  balance,
  onPress,
}: {
  account: AccountRow;
  /** Always DERIVED from the ledger — never a stored column. */
  balance: number;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const archived = account.archived_at !== null;

  /* One node for the card — see TransactionRow for why. */
  const balanceLabel = useMoneyDescription(balance);
  const label = [
    account.name,
    TYPE_LABEL[account.type],
    archived ? 'Archived' : null,
    balanceLabel,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`account-${account.id}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        padding: theme.spacing.base,
        borderRadius: theme.radius.lg,
        backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
      })}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CategoryIcon icon={account.icon} color={account.color} size={44} muted={archived} />
      </View>

      <View
        style={{ flex: 1, minWidth: 0 }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* Archived is said in words and a faded icon. Fading the whole card
            left its name and balance at about 2:1. */}
        <AppText variant="bodyStrong" tone={archived ? 'secondary' : 'primary'} numberOfLines={1}>
          {account.name}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {TYPE_LABEL[account.type]}
          {archived ? ' · Archived' : ''}
        </AppText>
      </View>
      {/* A negative balance shows in expense tone and is never hidden. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        // The name keeps at least a third of the row, whatever the balance.
        style={{ maxWidth: '55%' }}
      >
        <Money
          minor={balance}
          variant="amountMedium"
          tone={balance < 0 ? 'expense' : archived ? 'transfer' : 'neutral'}
        />
      </View>
    </Pressable>
  );
}
