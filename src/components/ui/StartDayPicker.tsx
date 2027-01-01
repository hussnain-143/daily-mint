import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

/** Every month has a 28th, so these are the days a month can start on. */
const DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

/** The day the user's own month starts: pay day, or the 1st. */
export function StartDayPicker({ value, onChange }: { value: number; onChange: (day: number) => void }) {
  const theme = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {DAYS.map((day) => {
        const active = day === value;
        return (
          <Pressable
            key={day}
            onPress={() => onChange(day)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Day ${day}`}
            testID={`start-day-${day}`}
            style={({ pressed }) => ({
              width: `${100 / 7}%`,
              height: theme.hitTarget.min,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View
              style={{
                width: 38,
                height: 38,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: theme.radius.pill,
                backgroundColor: active ? theme.colors.brand : 'transparent',
              }}
            >
              <AppText variant="label" tone={active ? 'onBrand' : 'primary'}>{String(day)}</AppText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
