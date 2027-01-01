import { View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BottomSheet } from './BottomSheet';
import { AppText } from './AppText';
import { useTheme } from '@/theme/ThemeProvider';
import { resolveTile, type CategoryColorKey } from '@/domain/categoryIcons';

type RecordType = 'expense' | 'income' | 'transfer' | 'loan';

interface Option {
  type: RecordType;
  label: string;
  description: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  /** The tile colour that identifies this kind of record. */
  tile: CategoryColorKey;
}

/**
 * The kinds of record, each on its own tile: money out is coral, money in is
 * mint, and a move between your own accounts is NEUTRAL, because it is neither.
 */
const OPTIONS: Option[] = [
  {
    type: 'expense',
    label: 'Expense',
    description: 'Money you spent',
    icon: 'arrow-top-right',
    tile: 'coral',
  },
  {
    type: 'income',
    label: 'Income',
    description: 'Money you received',
    icon: 'arrow-bottom-left',
    tile: 'mint',
  },
  {
    type: 'transfer',
    label: 'Transfer',
    description: 'Move between your own accounts',
    icon: 'swap-horizontal',
    tile: 'slate',
  },
  {
    type: 'loan',
    label: 'Loan',
    description: 'Money you lent or borrowed',
    icon: 'hand-coin-outline',
    tile: 'yellow',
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
              backgroundColor: theme.colors.surfaceMuted,
              opacity: pressed ? 0.8 : 1,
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
                backgroundColor: resolveTile(option.tile),
              }}
            >
              <MaterialCommunityIcons
                name={option.icon}
                size={22}
                color={theme.colors.onTile}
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
