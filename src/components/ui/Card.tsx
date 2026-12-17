import { View, type ViewProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Surface container. Border and tone only — no shadow.
 * Elevation is reserved for genuinely floating things (sheets, FAB).
 */
export function Card({ style, ...rest }: ViewProps) {
  const theme = useTheme();
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.lg,
          borderWidth: theme.borderWidth.hairline,
          borderColor: theme.colors.border,
          padding: theme.spacing.base,
        },
        style,
      ]}
    />
  );
}
