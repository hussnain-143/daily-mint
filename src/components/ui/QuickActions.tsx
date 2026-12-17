import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export interface QuickAction {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  onPress: () => void;
  /** Fills the tile with brand colour. Use for the single primary action. */
  primary?: boolean;
}

/**
 * The row of shortcuts under the hero.
 *
 * Four at most. A fifth makes each tile too narrow for its label to survive
 * larger font settings, and a shortcut nobody can read is not a shortcut.
 */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  const theme = useTheme();

  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
      {actions.slice(0, 4).map((action) => (
        <Pressable
          key={action.key}
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          testID={`quick-${action.key}`}
          style={({ pressed }) => ({
            flex: 1,
            alignItems: 'center',
            gap: theme.spacing.sm,
            paddingVertical: theme.spacing.md,
            borderRadius: theme.radius.lg,
            backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
            borderWidth: theme.borderWidth.hairline,
            borderColor: theme.colors.border,
          })}
        >
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: theme.radius.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: action.primary ? theme.colors.brand : theme.colors.brandSubtle,
            }}
          >
            <MaterialCommunityIcons
              name={action.icon}
              size={22}
              color={action.primary ? theme.colors.textOnBrand : theme.colors.brand}
            />
          </View>
          <AppText
            variant="caption"
            tone="secondary"
            numberOfLines={1}
            style={{ textAlign: 'center' }}
          >
            {action.label}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}
