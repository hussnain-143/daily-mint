import { memo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { CategoryRow } from '@/database/repositories/categories';
import { AppText } from './AppText';
import { CategoryIcon } from './CategoryIcon';

/** Four to a row: each tile is a comfortable thumb target on a small phone. */
const PER_ROW = 4;

/**
 * Pick a category by its picture.
 *
 * The caller passes them most-used first, so the usual ones are in the first
 * row and the rest are one tap away under More. A sideways strip of chips hid
 * everything past the third.
 *
 * Memoised: the form around it re-renders on every digit of the amount.
 */
export const CategoryGrid = memo(function CategoryGrid({
  categories,
  value,
  rows,
  onChange,
}: {
  categories: readonly CategoryRow[];
  value: string;
  /** Rows shown before More. */
  rows: number;
  onChange: (id: string) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  const limit = rows * PER_ROW;
  const collapses = categories.length > limit;
  let shown = open || !collapses ? [...categories] : categories.slice(0, limit - 1);
  // The chosen one is always on screen, or the form would hide its own answer.
  const chosen = categories.find((c) => c.id === value);
  if (chosen && !shown.includes(chosen)) shown = [chosen, ...shown.slice(0, -1)];

  const tile = (key: string, active: boolean, onPress: () => void, a11y: string, testID: string, face: React.ReactNode, name: string, role: 'radio' | 'button') => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { selected: active } : { expanded: open }}
      accessibilityLabel={a11y}
      testID={testID}
      style={({ pressed }) => ({
        width: `${100 / PER_ROW}%`,
        alignItems: 'center',
        gap: 4,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: 2,
        borderRadius: theme.radius.lg,
        borderWidth: theme.borderWidth.thick,
        borderColor: active ? theme.colors.accent : 'transparent',
        backgroundColor: active ? theme.colors.surface : 'transparent',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {face}
      <AppText variant="caption" numberOfLines={1}>{name}</AppText>
    </Pressable>
  );

  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.xs }}>
      {shown.map((c) =>
        tile(c.id, c.id === value, () => onChange(c.id), c.name, `cat-${c.id}`,
          <CategoryIcon icon={c.icon} color={c.color} size={46} />, c.name, 'radio')
      )}
      {collapses
        ? tile('more', false, () => setOpen((v) => !v), open ? 'Show fewer categories' : 'Show all categories', 'more-categories',
            <CategoryIcon icon="other" color="slate" size={46} />, open ? 'Less' : 'More', 'button')
        : null}
    </View>
  );
});
