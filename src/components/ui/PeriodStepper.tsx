import { View, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { heroInk } from './HeroSurface';

/**
 * Move one financial period back or forward.
 *
 * Replaces a pair of buttons labelled "‹" and "›". Those were a single glyph
 * with no accessible name, so a screen reader announced them as punctuation,
 * and the label gave no hint which period you would land on.
 */
export function PeriodStepper({
  label,
  onPrev,
  onNext,
  nextDisabled = false,
  onHero = false,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  /** Set when there is nothing ahead, e.g. a future period with no records. */
  nextDisabled?: boolean;
  /** Drawn on a HeroSurface: frosted arrows and white text. */
  onHero?: boolean;
}) {
  const theme = useTheme();
  const ink = onHero ? heroInk.primary : theme.colors.textPrimary;

  const arrow = (
    dir: 'prev' | 'next',
    onPress: () => void,
    disabled: boolean
  ) => (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={dir === 'prev' ? 'Previous period' : 'Next period'}
      testID={dir === 'prev' ? 'prev-period' : 'next-period'}
      style={({ pressed }) => ({
        width: theme.hitTarget.min,
        height: theme.hitTarget.min,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: theme.radius.pill,
        backgroundColor: onHero
          ? pressed ? heroInk.frostStrong : heroInk.frost
          : pressed ? theme.colors.surfacePressed : theme.colors.surface,
        borderWidth: theme.borderWidth.hairline,
        borderColor: onHero ? heroInk.frostBorder : theme.colors.border,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <MaterialCommunityIcons
        name={dir === 'prev' ? 'chevron-left' : 'chevron-right'}
        size={theme.iconSize.lg}
        color={ink}
      />
    </Pressable>
  );

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
      {arrow('prev', onPrev, false)}
      <AppText
        variant="bodyStrong"
        style={{ flex: 1, textAlign: 'center', color: ink }}
        numberOfLines={1}
        accessibilityRole="header"
      >
        {label}
      </AppText>
      {arrow('next', onNext, nextDisabled)}
    </View>
  );
}
