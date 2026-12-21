import { memo } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { CategoryIcon } from './CategoryIcon';
import type { CategoryRow } from '@/database/repositories/categories';

/**
 * The category chip row from the transaction form, memoised.
 *
 * Fifteen chips each carrying a vector icon were redrawn on every digit of
 * the amount, because the whole form re-renders per keystroke. They depend
 * only on the list and the selection, so now they redraw only when one of
 * those changes. This is the single biggest part of why typing an amount
 * lagged on a mid-range phone.
 */
export const CategoryChips = memo(function CategoryChips({
  categories,
  value,
  onChange,
}: {
  categories: readonly CategoryRow[];
  value: string;
  onChange: (id: string) => void;
}) {
  const theme = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {categories.map((c) => {
          const active = c.id === value;
          return (
            <Pressable
              key={c.id}
              onPress={() => onChange(c.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={c.name}
              testID={`cat-${c.id}`}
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
                <CategoryIcon icon={c.icon} color={c.color} size={24} circle={false} />
                <AppText variant="label" tone={active ? 'brand' : 'secondary'}>
                  {c.name}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
});
