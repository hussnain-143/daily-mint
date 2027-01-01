import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

/**
 * A setting that is on or off. The whole row is the target.
 *
 * Off is an OUTLINE with its knob in the same ink, so the control is plainly
 * there: a pale track with a white knob all but vanished on a white card.
 */
export function SwitchRow({
  label,
  description,
  value,
  onChange,
  disabled = false,
  accessibilityLabel = label,
  testID,
  style,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID: string;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      {...(description ? { accessibilityHint: description } : {})}
      testID={testID}
      style={({ pressed }) => [
        {
          minHeight: theme.hitTarget.min,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          opacity: disabled ? 0.55 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <View style={{ flex: 1, paddingRight: theme.spacing.base }}>
        <AppText variant="body">{label}</AppText>
        {description ? <AppText variant="caption" tone="secondary">{description}</AppText> : null}
      </View>
      <View
        style={{
          width: 50,
          height: 30,
          justifyContent: 'center',
          paddingHorizontal: 4,
          borderRadius: theme.radius.pill,
          borderWidth: theme.borderWidth.thick,
          borderColor: value ? theme.colors.brand : theme.colors.textSecondary,
          backgroundColor: value ? theme.colors.brand : 'transparent',
          alignItems: value ? 'flex-end' : 'flex-start',
        }}
      >
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: theme.radius.pill,
            backgroundColor: value ? theme.colors.textOnBrand : theme.colors.textSecondary,
          }}
        />
      </View>
    </Pressable>
  );
}
