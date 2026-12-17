import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

/**
 * Where you are in the onboarding flow.
 *
 * Three screens with no indicator gave no sense of how much was left, which is
 * the main reason people abandon a setup flow. The count is also written out,
 * because a row of dots conveys nothing to a screen reader.
 */
export function StepDots({ step, total }: { step: number; total: number }) {
  const theme = useTheme();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: total, now: step }}
      accessibilityLabel={`Step ${step} of ${total}`}
    >
      <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={{
              height: 4,
              flex: 1,
              borderRadius: theme.radius.pill,
              backgroundColor: i < step ? theme.colors.brand : theme.colors.progressTrack,
            }}
          />
        ))}
      </View>
      <AppText variant="micro" tone="secondary" accessibilityElementsHidden>
        {step}/{total}
      </AppText>
    </View>
  );
}
