import { memo } from 'react';
import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money, useMoneyDescription } from './Money';
import type { TransactionRow as Row } from '@/database/repositories/transactions';
import type { MoneyTone } from './Money';
import { CategoryIcon } from './CategoryIcon';

export interface TransactionRowProps {
  row: Row;
  /** Resolved display values, so the row does no lookups of its own. */
  categoryName?: string;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  accountName?: string;
  counterAccountName?: string;
  onPress?: () => void;
}

const GLYPH: Record<Row['type'], string> = {
  income: '↓',
  expense: '↑',
  transfer: '⇄',
  refund: '↩',
};

const TONE: Record<Row['type'], MoneyTone> = {
  income: 'income',
  expense: 'expense',
  // Neutral: a transfer is neither income nor expense.
  transfer: 'transfer',
  refund: 'income',
};

/*
 * Memoised: every visible row re-rendered on each keystroke in the Activity
 * search box. Props are primitives plus the row object from the snapshot,
 * which keeps its identity until the ledger changes.
 */
export const TransactionRow = memo(function TransactionRow({
  row,
  categoryName,
  categoryIcon,
  categoryColor,
  accountName,
  counterAccountName,
  onPress,
}: TransactionRowProps) {
  const theme = useTheme();

  const title = row.description?.trim() || categoryName || (row.type === 'transfer' ? 'Transfer' : 'Transaction');
  // A transfer has no single counterparty, so it names both sides.
  const meta =
    row.type === 'transfer'
      ? `${accountName ?? 'Account'} → ${counterAccountName ?? 'Account'}`
      : [categoryName, accountName].filter(Boolean).join(' · ');

  const signed = row.type === 'expense' ? -row.amount : row.amount;

  /*
   * ONE accessibility node for the whole row.
   *
   * Without this the row exposed three: the title, the meta line, and the
   * amount — three swipes to read one transaction, with nothing tying the
   * amount to the row it belonged to. Composing the label and hiding the
   * children is what turns it into a single, complete announcement.
   */
  const amountLabel = useMoneyDescription(signed);
  const label = `${title}, ${meta}, ${amountLabel}`;

  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`tx-${row.id}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        minHeight: theme.control.rowMinHeight,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
      })}
    >
      {/* A transfer has no category, so it keeps the neutral brand glyph. */}
      {row.type === 'transfer' ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 40,
            height: 40,
            borderRadius: theme.radius.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.surfaceMuted,
          }}
        >
          <AppText variant="body" tone="secondary">
            {GLYPH[row.type]}
          </AppText>
        </View>
      ) : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <CategoryIcon icon={categoryIcon} color={categoryColor} size={40} />
        </View>
      )}

      <View
        style={{ flex: 1, minWidth: 0 }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* Titles never wrap: a wrapping title changes row height mid-scroll. */}
        <AppText variant="bodyStrong" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" tone="secondary" numberOfLines={1}>
          {meta}
        </AppText>
      </View>

      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Money
          minor={signed}
          tone={TONE[row.type]}
          variant="amountRow"
          signed={row.type !== 'transfer' && row.type !== 'expense'}
        />
      </View>
    </Pressable>
  );
});
