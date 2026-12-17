import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { resolveIcon, resolveColor } from '@/domain/categoryIcons';

export interface CategoryIconProps {
  /** Stable icon key, e.g. 'groceries'. Unknown values fall back safely. */
  icon?: string | null;
  /** Stable colour key, e.g. 'green'. */
  color?: string | null;
  size?: number;
  /** Draw the tinted circle behind the glyph. */
  circle?: boolean;
  /** Dim it, for archived categories. */
  muted?: boolean;
}

/**
 * A category's icon in its own colour.
 *
 * Every colour in the palette clears 3:1 against both the light and dark
 * surface, so the glyph stays visible in either theme. The circle behind it is
 * the same colour at low opacity, which keeps the tint without introducing a
 * second colour per category.
 */
export function CategoryIcon({
  icon,
  color,
  size = 40,
  circle = true,
  muted = false,
}: CategoryIconProps) {
  const theme = useTheme();
  const tint = resolveColor(color);
  const glyph = resolveIcon(icon) as React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  const glyphSize = Math.round(size * 0.5);

  if (!circle) {
    return (
      <MaterialCommunityIcons
        name={glyph}
        size={glyphSize}
        color={tint}
        style={{ opacity: muted ? 0.5 : 1 }}
      />
    );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: theme.radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        // Low-opacity wash of the category's own colour, so the tile reads as
        // belonging to it without adding a second hue.
        backgroundColor: `${tint}22`,
        opacity: muted ? 0.5 : 1,
      }}
    >
      <MaterialCommunityIcons name={glyph} size={glyphSize} color={tint} />
    </View>
  );
}
