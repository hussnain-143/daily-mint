import { Pressable, ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export type ButtonIntent = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  intent?: ButtonIntent;
  disabled?: boolean;
  loading?: boolean;
  /** Stretch to the container width. */
  block?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Button({
  label,
  onPress,
  intent = 'primary',
  disabled = false,
  loading = false,
  block = false,
  style,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const inert = disabled || loading;

  // `danger` is outlined rather than filled on purpose: a filled red button
  // draws the eye straight to the most destructive option on the screen.
  const palette: Record<ButtonIntent, { bg: string; fg: string; border: string }> = {
    primary:   { bg: theme.colors.brand,  fg: theme.colors.textOnBrand, border: 'transparent' },
    secondary: { bg: 'transparent', fg: theme.colors.brand, border: theme.colors.borderStrong },
    ghost:     { bg: 'transparent', fg: theme.colors.brand, border: 'transparent' },
    danger:    { bg: 'transparent', fg: theme.colors.error, border: theme.colors.borderStrong },
  };
  const c = palette[intent];

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inert}
      accessibilityRole="button"
      accessibilityState={{ disabled: inert, busy: loading }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          minHeight: theme.control.buttonHeight.md,
          paddingHorizontal: theme.spacing.lg,
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.hairline,
          borderColor: inert ? 'transparent' : c.border,
          backgroundColor: inert
            ? theme.colors.surfaceMuted
            : pressed && intent === 'primary'
              ? theme.colors.brandPressed
              : pressed
                ? theme.colors.surfacePressed
                : c.bg,
          alignItems: 'center',
          justifyContent: 'center',
          alignSelf: block ? 'stretch' : 'flex-start',
          opacity: pressed && !inert ? 0.95 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={inert ? theme.colors.textDisabled : c.fg} />
      ) : (
        <View>
          <AppText variant="bodyStrong" style={{ color: inert ? theme.colors.textDisabled : c.fg }}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}
