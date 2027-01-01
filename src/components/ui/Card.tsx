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
          // No outline of its own. A screen colours it to flag an error.
          borderWidth: theme.borderWidth.hairline,
          borderColor: 'transparent',
          padding: theme.spacing.base,
        },
        style,
      ]}
    />
  );
}
