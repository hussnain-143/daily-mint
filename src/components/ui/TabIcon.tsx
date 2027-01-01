import { View, type ColorValue } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export type TabIconName = 'home' | 'activity' | 'budget' | 'reports' | 'settings';

const GLYPHS: Record<TabIconName, React.ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  home: 'home-variant',
  activity: 'format-list-bulleted',
  budget: 'chart-donut',
  reports: 'chart-bar',
  settings: 'cog-outline',
};

/**
 * A dock glyph with its name under it.
 *
 * Five pictures alone had to be guessed at, and only brightness said which
 * one you were on. The name scales only a little: the dock cannot grow, and
 * the navigator speaks it in full.
 */
export function TabIcon({ name, label, color, size = 23 }: {
  name: TabIconName;
  label: string;
  /** From the navigator, which only ever passes the dock tokens. */
  color: ColorValue | null | undefined; size?: number }) {
  const theme = useTheme();
  const ink = (color ?? undefined) as string | undefined;
  return (
    <View style={{ width: 60, alignItems: 'center', gap: 2 }}>
      <MaterialCommunityIcons name={GLYPHS[name]} size={size} color={ink} />
      <AppText
        maxScale={1.15}
        numberOfLines={1}
        style={{ ...(ink ? { color: ink } : null), fontFamily: theme.fontFamily.medium, fontSize: 11, lineHeight: 14 }}
      >
        {label}
      </AppText>
    </View>
  );
}
