import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

/** Move one financial period back or forward. */
export function PeriodStepper({
  screen,
  label,
  onPrev,
  onNext,
  nextDisabled = false,
  onHero = false,
}: {
  screen: string;
  label: string;
  onPrev: () => void;
  onNext: () => void;
  /** Set when there is nothing ahead, e.g. a future period with no records. */
  nextDisabled?: boolean;
  onHero?: boolean;
}) {
  const theme = useTheme();
  const ink = onHero ? theme.colors.onHero : theme.colors.textPrimary;

  const arrow = (dir: 'prev' | 'next', onPress: () => void, disabled: boolean) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={dir === 'prev' ? 'Previous period' : 'Next period'}
      testID={dir === 'prev' ? 'prev-period' : 'next-period'}
      style={({ pressed }) => ({
        width: theme.hitTarget.min,
        height: theme.hitTarget.min,
        // The glyph sits against the label; the target extends outward.
        alignItems: dir === 'prev' ? 'flex-end' : 'flex-start',
        justifyContent: 'center',
        opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
      })}
    >
      <MaterialCommunityIcons
        name={dir === 'prev' ? 'chevron-left' : 'chevron-right'}
        size={24}
        color={ink}
      />
    </Pressable>
  );

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {arrow('prev', onPrev, false)}
      <AppText
        variant="title3"
        numberOfLines={1}
        accessibilityRole="header"
        accessibilityLabel={`${screen}, ${label}`}
        style={{ color: ink, flexShrink: 1 }}
      >
        {label}
      </AppText>
      {arrow('next', onNext, nextDisabled)}
    </View>
  );
}
