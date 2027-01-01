import { View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BottomSheet } from './BottomSheet';
import { AppText } from './AppText';
import { useTheme } from '@/theme/ThemeProvider';

type RecordType = 'expense' | 'income' | 'transfer' | 'loan';

interface Option {
  type: RecordType;
  label: string;
  description: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  /** Which semantic colour identifies this kind of record. */
  tone: 'expense' | 'income' | 'transfer';
}

/**
 * The kinds of record, each with the colour it carries everywhere else
 * in the app — money out is red, money in is green, and a move between your
 * own accounts is NEUTRAL, because it is neither.
 */
const OPTIONS: Option[] = [
  {
    type: 'expense',
    label: 'Expense',
    description: 'Money you spent',
    icon: 'arrow-top-right',
    tone: 'expense',
  },
  {
    type: 'income',
    label: 'Income',
    description: 'Money you received',
    icon: 'arrow-bottom-left',
    tone: 'income',
  },
  {
    type: 'transfer',
    label: 'Transfer',
    description: 'Move between your own accounts',
    icon: 'swap-horizontal',
    tone: 'transfer',
  },
  {
    type: 'loan',
    label: 'Loan',
    description: 'Money you lent or borrowed',
    icon: 'hand-coin-outline',
    tone: 'transfer',
  },
];

/**
 * Add Record.
 *
 * One tap from anywhere to the right form: the sheet opens, you pick a kind,
 * and the form is already set to it. No menu to navigate, and no guessing
 * which type the form defaulted to.
 */
export function AddRecordSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const router = useRouter();

  const toneColor: Record<Option['tone'], string> = {
    expense: theme.colors.expense,
    income: theme.colors.income,
    transfer: theme.colors.transfer,
  };

  function choose(type: RecordType) {
    // Close first, so the sheet is not left behind the pushed screen.
    onClose();
    if (type === 'loan') router.push('/loans/new');
    else router.push({ pathname: '/transaction/new', params: { type } });
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Add a record"
      subtitle="What would you like to record?"
    >
      <View style={{ gap: theme.spacing.sm }}>
        {OPTIONS.map((option) => (
          <Pressable
            key={option.type}
            onPress={() => choose(option.type)}
            accessibilityRole="button"
            accessibilityLabel={`${option.label}. ${option.description}`}
            testID={`add-${option.type}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.base,
              // Comfortably above the 48dp minimum: these are the app's most
              // tapped controls.
              minHeight: 68,
              paddingHorizontal: theme.spacing.base,
              borderRadius: theme.radius.lg,
              borderWidth: theme.borderWidth.hairline,
              borderColor: theme.colors.border,
              backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
            })}
          >
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                width: 44,
                height: 44,
                borderRadius: theme.radius.md,
                alignItems: 'center',
                justifyContent: 'center',
                // Low-opacity wash of the record's own colour, so each option
                // is distinguishable without three competing filled blocks.
                backgroundColor: `${toneColor[option.tone]}22`,
              }}
            >
              <MaterialCommunityIcons
                name={option.icon}
                size={22}
                color={toneColor[option.tone]}
              />
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="bodyStrong">{option.label}</AppText>
              <AppText variant="caption" tone="secondary" numberOfLines={1}>
                {option.description}
              </AppText>
            </View>

            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={theme.colors.textSecondary}
            />
          </Pressable>
        ))}
      </View>
    </BottomSheet>
  );
}
