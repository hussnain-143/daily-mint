import { memo } from 'react';
import { View, Pressable } from 'react-native';
import { AppText } from './AppText';
import { CategoryIcon } from './CategoryIcon';
import { useTheme } from '@/theme/ThemeProvider';
import { ICON_GROUPS, type CategoryIconKey, type CategoryColorKey } from '@/domain/categoryIcons';

/** Tile side. Six fit a 360dp screen with the standard card padding. */
const TILE = 48;

/**
 * The grouped icon picker, shared by categories and accounts.
 *
 * Two pickers each rendered `ICON_KEYS` as one flat run — a horizontal strip
 * on accounts, a wrapped grid on categories. At thirty icons both were
 * tolerable; at over a hundred the strip became unscrollable and the grid
 * a wall. Grouped under headings, the user scans for the heading first and
 * then picks from a dozen tiles. Memoised: a hundred vector glyphs must not
 * redraw on every keystroke in the name field above them.
 */
export const IconGrid = memo(function IconGrid({
  value,
  color,
  onChange,
  /** Prefix for each tile's testID, e.g. `icon` → `icon-food`. */
  testIDPrefix,
}: {
  value: CategoryIconKey;
  color: CategoryColorKey;
  onChange: (key: CategoryIconKey) => void;
  testIDPrefix: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.base }}>
      {ICON_GROUPS.map((group) => (
        <View key={group.title} style={{ gap: theme.spacing.sm }}>
          <AppText variant="caption" tone="secondary">{group.title}</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
            {group.keys.map((key) => {
              const active = key === value;
              return (
                <Pressable
                  key={key}
                  onPress={() => onChange(key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Icon ${key}`}
                  testID={`${testIDPrefix}-${key}`}
                  style={({ pressed }) => ({
                    width: TILE,
                    height: TILE,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: theme.radius.md,
                    borderWidth: active ? theme.borderWidth.thick : theme.borderWidth.hairline,
                    borderColor: active ? theme.colors.brand : theme.colors.border,
                    backgroundColor: active
                      ? theme.colors.brandSubtle
                      : pressed
                        ? theme.colors.surfacePressed
                        : 'transparent',
                  })}
                >
                  <CategoryIcon icon={key} color={color} size={44} circle={false} />
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
});
