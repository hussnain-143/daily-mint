import { Text, type TextProps, type StyleProp, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { TextVariant } from '@/theme/typography';

export interface AppTextProps extends Omit<TextProps, 'style'> {
  variant?: TextVariant;
  /** Semantic colour role. Defaults to primary ink. */
  tone?: 'primary' | 'secondary' | 'brand' | 'error' | 'onBrand';
  style?: StyleProp<TextStyle>;
  /** Cap text scaling tighter than usual, where the box truly cannot grow. */
  maxScale?: number;
}

/** Themed text. Never use bare <Text> in a screen — it misses the type ramp. */
export function AppText({ variant = 'body', tone = 'primary', style, maxScale, ...rest }: AppTextProps) {
  const theme = useTheme();
  const tones = {
    primary: theme.colors.textPrimary,
    secondary: theme.colors.textSecondary,
    brand: theme.colors.brand,
    error: theme.colors.error,
    onBrand: theme.colors.textOnBrand,
  } as const;

  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxScale ?? theme.maxFontSizeMultiplier.text}
      style={[theme.text[variant], { color: tones[tone] }, style]}
    />
  );
}
