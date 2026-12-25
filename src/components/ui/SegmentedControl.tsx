import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { heroInk } from './HeroSurface';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

/**
 * A two-to-four way switch.
 *
 * The selected segment is a FILLED brand pill with on-brand text. The earlier
 * surface-on-muted treatment left the two states a near-identical grey-green
 * in dark mode — on device you had to read the label colour to know which
 * side was active.
 */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  testIDPrefix = 'segment',
  onHero = false,
}: {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (next: T) => void;
  testIDPrefix?: string;
  /** Drawn on a HeroSurface: frosted track, white active pill. */
  onHero?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: 'row',
        backgroundColor: onHero ? heroInk.frost : theme.colors.surfaceMuted,
        borderRadius: theme.radius.pill,
        borderWidth: theme.borderWidth.hairline,
        borderColor: onHero ? heroInk.frostBorder : theme.colors.border,
        padding: 4,
        gap: 4,
      }}
    >
      {segments.map((s) => {
        const active = s.value === value;
        return (
          <Pressable
            key={s.value}
            onPress={() => onChange(s.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            testID={`${testIDPrefix}-${s.value}`}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: theme.hitTarget.min - 8, // the track's 4px padding on each side makes up the rest
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: theme.radius.pill,
              backgroundColor: active
                ? onHero ? heroInk.primary : theme.colors.brand
                : pressed
                  ? onHero ? heroInk.frostStrong : theme.colors.surfacePressed
                  : 'transparent',
            })}
          >
            <AppText
              variant="label"
              tone={active ? 'onBrand' : 'secondary'}
              style={onHero ? { color: active ? theme.colors.heroFrom : heroInk.secondary } : null}
            >
              {s.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
