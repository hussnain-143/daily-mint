import type { ColorValue } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

export type TabIconName = 'home' | 'activity' | 'budget' | 'reports' | 'settings';

const GLYPHS: Record<TabIconName, React.ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  home: 'home-variant',
  activity: 'format-list-bulleted',
  budget: 'chart-donut',
  reports: 'chart-bar',
  settings: 'cog-outline',
};

/** A dock glyph. Brightness alone marks the selected one; the tab's state is
 *  also exposed to a screen reader by the navigator. */
export function TabIcon({ name, color, size = 25 }: {
  name: TabIconName;
  /** From the navigator, which only ever passes the dock tokens. */
  color: ColorValue | null | undefined; size?: number }) {
  return <MaterialCommunityIcons name={GLYPHS[name]} size={size} color={(color ?? undefined) as string | undefined} />;
}
