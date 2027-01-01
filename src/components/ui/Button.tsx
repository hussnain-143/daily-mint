import { Pressable, ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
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
  /** Overrides the label colour, for a button drawn on a hero surface. */
  labelColor?: string;
  /** Drawn before the label. */
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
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
  labelColor,
  icon,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const inert = disabled || loading;

  // `danger` is outlined rather than filled on purpose: a filled red button
  // draws the eye straight to the most destructive option on the screen.
  //
  // `secondary` carries the brand wash rather than sitting fully transparent:
  // on the dark ground an outlined green label on nothing read as a status
  // line, not a control. `ghost` stays bare for genuinely tertiary actions.
  const palette: Record<ButtonIntent, { bg: string; fg: string; border: string }> = {
    primary:   { bg: theme.colors.action, fg: theme.colors.onAction, border: 'transparent' },
    secondary: { bg: theme.colors.brandSubtle, fg: theme.colors.brand, border: 'transparent' },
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
          // Pill, to match the segmented control, chips and the Add button.
          // Three different corner radii on one screen read as three
          // different apps.
          borderRadius: theme.radius.pill,
          borderWidth: theme.borderWidth.hairline,
          borderColor: inert ? 'transparent' : c.border,
          backgroundColor: inert
            ? theme.colors.surfaceMuted
            : pressed && intent === 'primary'
              ? theme.colors.actionPressed
              : pressed
                ? theme.colors.surfacePressed
                : c.bg,
          alignItems: 'center',
          justifyContent: 'center',
          // Undefined, not flex-start: a parent that centres its children can.
          alignSelf: block ? 'stretch' : undefined,
          opacity: pressed && !inert ? 0.95 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={inert ? theme.colors.textSecondary : c.fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          {icon ? (
            <MaterialCommunityIcons
              name={icon}
              size={20}
              color={inert ? theme.colors.textSecondary : (labelColor ?? c.fg)}
            />
          ) : null}
          <AppText variant="bodyStrong" numberOfLines={1} style={{ color: inert ? theme.colors.textSecondary : (labelColor ?? c.fg) }}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}
