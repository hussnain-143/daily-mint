import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  testIDPrefix = 'segment',
}: {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (next: T) => void;
  testIDPrefix?: string;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: 'row',
        backgroundColor: theme.colors.surfaceMuted,
        borderRadius: theme.radius.md,
        padding: 3,
        gap: 3,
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
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: theme.radius.sm,
              backgroundColor: active ? theme.colors.surface : 'transparent',
            }}
          >
            <AppText variant="label" tone={active ? 'brand' : 'secondary'}>
              {s.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
