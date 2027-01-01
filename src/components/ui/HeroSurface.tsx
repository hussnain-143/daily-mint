import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * The coloured block a screen leads with. One per screen: everything beneath
 * stays plain, so the block reads as "this is the point of the page".
 *
 * Its text uses the `onHero*` tokens, which are checked against this ground.
 */
export function HeroSurface({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <View
      testID={testID}
      style={[
        {
          padding: theme.spacing.lg,
          gap: theme.spacing.md,
          borderRadius: theme.radius.xl,
          backgroundColor: theme.colors.hero,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
