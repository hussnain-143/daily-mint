import { memo } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { CategoryIcon } from './CategoryIcon';
import { Money } from './Money';

export interface AccountChip {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
}

/**
 * A horizontal row of account chips, one selected.
 *
 * Lived inside the transaction form, where it was re-rendered on every digit
 * typed into the amount — the whole form re-renders per keystroke, and a row
 * of icon chips was a noticeable share of that. Memoised: it draws again only
 * when the accounts or the selection change. Also the second screen that
 * needed exactly this (setting money aside for a goal) could not reach it.
 */
export const AccountChips = memo(function AccountChips({
  label,
  accounts,
  value,
  onChange,
  testID,
  balance,
  inline = false,
}: {
  label: string;
  accounts: readonly AccountChip[];
  value: string;
  onChange: (id: string) => void;
  testID: string;
  /** The selected account's balance, shown beside the label. */
  balance?: number;
  /** Label to the left of the chips rather than above, where height is short. */
  inline?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={
        inline
          ? { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }
          : { gap: theme.spacing.xs }
      }
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.spacing.sm,
          // Two inline rows (From, To) must start their chips at the same x.
          ...(inline ? { minWidth: 40 } : {}),
        }}
      >
        <AppText variant="micro" tone="secondary">
          {label}
        </AppText>
        {balance === undefined ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
            <AppText variant="caption" tone="secondary">
              Balance
            </AppText>
            <Money
              minor={balance}
              variant="amountCaption"
              tone={balance < 0 ? 'expense' : 'neutral'}
            />
          </View>
        )}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={inline ? { flex: 1 } : null}
      >
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          {accounts.map((a) => {
            const active = a.id === value;
            return (
              <Pressable
                key={a.id}
                onPress={() => onChange(a.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={a.name}
                testID={`${testID}-${a.id}`}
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                  {/* The account's own face, so the one being paid from is
                      recognisable at a glance rather than read as text. */}
                  <CategoryIcon icon={a.icon} color={a.color} size={22} circle={false} />
                  <AppText variant="label" tone={active ? 'brand' : 'secondary'}>
                    {a.name}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
});
