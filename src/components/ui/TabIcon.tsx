import { View, type ColorValue } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

export type TabIconName = 'home' | 'activity' | 'budget' | 'reports' | 'settings';

/**
 * Tab bar glyphs, drawn rather than pulled from an icon font.
 *
 * Five icons do not justify an icon package, and hand-drawn paths keep the
 * stroke weight consistent with the brand mark's 3.5-unit vein.
 */
const PATHS: Record<TabIconName, React.ReactNode> = {
  home: <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" />,
  activity: <Path d="M3 12h4l3 7 4-14 3 7h4" />,
  budget: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 3v9l6.5 3.5" />
    </>
  ),
  reports: <Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  settings: (
    <>
      <Circle cx={12} cy={12} r={3} />
      <Path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H1a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 2.6 7a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H7a1.6 1.6 0 0 0 1-1.5V1a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V7a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" />
    </>
  ),
};

const DOT = 5;

/**
 * A tab glyph with its selected state.
 *
 * The selected tab used to grow a filled green pill with its name inside it,
 * animated. Two problems on a real device: the name had no room in a
 * five-tab island and rendered as an ellipsis, and the pill scaling on every
 * tap read as a flash rather than as feedback.
 *
 * Now the indicator is a small static dot beneath the glyph. It is a second,
 * non-colour cue — which matters because colour alone is lost to a dim
 * screen or colour-blindness — and it does not move.
 */
export function TabIcon({
  name,
  color,
  focused = false,
  size = 24,
}: {
  name: TabIconName;
  /** Comes from the navigator as ColorValue, which may be null. */
  color: ColorValue;
  focused?: boolean;
  size?: number;
}) {
  const theme = useTheme();

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color ?? undefined}
        strokeWidth={focused ? 2.4 : 1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {PATHS[name]}
      </Svg>
      <View
        style={{
          width: DOT,
          height: DOT,
          borderRadius: DOT / 2,
          backgroundColor: focused ? theme.colors.brand : 'transparent',
        }}
      />
    </View>
  );
}
