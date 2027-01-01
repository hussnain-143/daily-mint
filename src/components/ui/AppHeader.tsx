import type { ReactNode } from 'react';
import { View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { AppText } from './AppText';
import { BrandMark } from './BrandMark';
import { useTheme } from '@/theme/ThemeProvider';

export interface HeaderAction {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  /** Spoken by a screen reader. An icon alone says nothing. */
  label: string;
  onPress: () => void;
  testID?: string;
}

export interface AppHeaderProps {
  title: string;
  /** Renders the back control. Omit on a root screen. */
  onBack?: () => void;
  /** Right-hand actions. Two is the practical maximum before crowding. */
  actions?: HeaderAction[];
  /** Show the brand mark instead of a back control. Home only. */
  brand?: boolean;
  /** Sits on the coloured block, and takes its ground and ink. */
  onHero?: boolean;
  /** Replaces the title, e.g. the month stepper. */
  children?: ReactNode;
}

/**
 * The one header.
 *
 * It has no band of its own: it is the top of the page, in the page's colour,
 * so a screen starts with its content rather than with furniture. On Home it
 * is the top of the mint block instead.
 *
 * Going through the navigator rather than rendering one inside each screen
 * keeps back behaviour navigation's own. The three tabs led by a month use
 * `PeriodHeader`, which is this with a stepper in the title slot.
 *
 * Layout rules, fixed here so they cannot drift:
 *  - one height, below the status-bar inset
 *  - one horizontal padding, shared with Screen
 *  - the title is centred on the header, not on the leftover space, so it
 *    does not shift when an action appears or disappears
 */
export function AppHeader({
  title,
  onBack,
  actions = [],
  brand = false,
  onHero = false,
  children,
}: AppHeaderProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const ink = onHero ? theme.colors.onHero : theme.colors.textPrimary;

  // Both edges reserve the same width, so the title sits on the true centre.
  const slot = theme.hitTarget.min * Math.max(1, actions.length);

  const control = {
    width: theme.hitTarget.min,
    height: theme.hitTarget.min,
    alignItems: 'center',
    justifyContent: 'center',
  } as const;

  return (
    <View
      style={{
        backgroundColor: onHero ? theme.colors.hero : theme.colors.background,
        paddingTop: insets.top,
      }}
    >
      <View
        style={{
          height: theme.control.headerHeight,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: theme.spacing.base,
        }}
      >
        <View style={{ width: slot, alignItems: 'flex-start', justifyContent: 'center' }}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              testID="header-back"
              // Pulled left so the ARROW aligns with the content below, not
              // the invisible edge of its 48dp target.
              style={({ pressed }) => [
                control,
                { marginLeft: -theme.spacing.md },
                pressed ? { opacity: 0.6 } : null,
              ]}
            >
              <MaterialCommunityIcons name="arrow-left" size={25} color={ink} />
            </Pressable>
          ) : brand ? (
            <BrandMark
              size={36}
              color={onHero ? theme.colors.heroMark : theme.colors.textPrimary}
              leafColor={onHero ? theme.colors.heroLeaf : theme.colors.brand}
              ground={onHero ? theme.colors.hero : theme.colors.background}
              accessibilityHidden
            />
          ) : null}
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {children ?? (
            <AppText
              variant="title3"
              numberOfLines={1}
              accessibilityRole="header"
              style={{ textAlign: 'center', color: ink }}
            >
              {title}
            </AppText>
          )}
        </View>

        <View
          style={{
            width: slot,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}
        >
          {actions.map((action) => (
            <Pressable
              key={action.label}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              testID={action.testID}
              style={({ pressed }) => [
                control,
                { marginRight: -theme.spacing.md },
                pressed ? { opacity: 0.6 } : null,
              ]}
            >
              <MaterialCommunityIcons name={action.icon} size={25} color={ink} />
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
