import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

/**
 * A two-to-four way switch.
 *
 *  - `pill` (default): a filled pill on a quiet track, for a choice within a page.
 *  - `tabs`: an underline, for choosing what the whole page is.
 */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  testIDPrefix = 'segment',
  look = 'pill',
}: {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (next: T) => void;
  testIDPrefix?: string;
  look?: 'pill' | 'tabs';
}) {
  const theme = useTheme();
  const tabs = look === 'tabs';
  return (
    <View
      accessibilityRole="radiogroup"
      style={
        tabs
          ? { flexDirection: 'row', justifyContent: 'center', gap: theme.spacing.xs }
          : {
              flexDirection: 'row',
              backgroundColor: theme.colors.surfaceMuted,
              borderRadius: theme.radius.pill,
              padding: 4,
              gap: 4,
            }
      }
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
            style={({ pressed }) =>
              tabs
                ? {
                    flexShrink: 1,
                    minHeight: theme.hitTarget.min,
                    paddingHorizontal: theme.spacing.sm,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.6 : 1,
                  }
                : {
                    flex: 1,
                    minHeight: theme.hitTarget.min - 8, // the track's padding makes up the rest
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: theme.radius.pill,
                    backgroundColor: active
                      ? theme.colors.action
                      : pressed ? theme.colors.surfacePressed : 'transparent',
                  }
            }
          >
            <AppText
              variant={tabs && active ? 'bodyStrong' : tabs ? 'body' : 'label'}
              tone={active ? 'primary' : 'secondary'}
              numberOfLines={1}
              // Larger text shrinks back to its share of the row instead of
              // running under the close button or off the edge.
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              style={active && !tabs ? { color: theme.colors.onAction } : null}
            >
              {s.label}
            </AppText>
            {tabs ? (
              <View
                style={{
                  alignSelf: 'stretch',
                  height: 3,
                  marginTop: 3,
                  borderRadius: 2,
                  backgroundColor: active ? theme.colors.accent : 'transparent',
                }}
              />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
