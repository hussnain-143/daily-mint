import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { resolveIcon, resolveTile } from '@/domain/categoryIcons';

export interface CategoryIconProps {
  /** Stable icon key, e.g. 'groceries'. Unknown values fall back safely. */
  icon?: string | null;
  /** Stable colour key, e.g. 'green'. */
  color?: string | null;
  size?: number;
  /** Dim it, for archived categories. */
  muted?: boolean;
}

/**
 * A dark glyph on a soft coloured tile.
 *
 * The colour tells rows apart at a glance and the glyph says what each is, so
 * neither has to carry the meaning alone.
 */
export function CategoryIcon({ icon, color, size = 44, muted = false }: CategoryIconProps) {
  const theme = useTheme();
  const glyph = resolveIcon(icon) as React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.34,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: resolveTile(color),
        opacity: muted ? 0.5 : 1,
      }}
    >
      <MaterialCommunityIcons name={glyph} size={Math.round(size * 0.54)} color={theme.colors.onTile} />
    </View>
  );
}
