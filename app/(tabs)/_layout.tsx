import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { TabIcon, type TabIconName } from '@/components/ui/TabIcon';
import { AppHeader, greetingFor } from '@/components/ui/AppHeader';
import { formatDate } from '@/services/finance/dates';
import { useToday } from '@/hooks/useToday';
import { AddRecordSheet } from '@/components/ui/AddRecordSheet';
import { useBackPolicy } from '@/hooks/useBackPolicy';

/**
 * Five destinations, as specified. Accounts and Goals are reached from Home and
 * Budget rather than taking tab slots — a six- or seven-tab bar shrinks every
 * target below the 48dp minimum.
 */
const TABS: { name: string; title: string; icon: TabIconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'activity', title: 'Activity', icon: 'activity' },
  { name: 'budget', title: 'Budget', icon: 'budget' },
  { name: 'reports', title: 'Reports', icon: 'reports' },
  { name: 'settings', title: 'Settings', icon: 'settings' },
];

/**
 * Recording something is the app's most frequent act, so it gets a control of
 * its own rather than a sixth tab.
 *
 * It floats ABOVE the tab bar instead of replacing a destination: a six-tab
 * bar pushes every target below the 48dp minimum, and turning Budget into a
 * centre "+" would have removed a destination to make room for an action.
 * Living in the layout rather than on each screen means it is present on all
 * five tabs, implemented once, and cannot drift between them.
 */
export default function TabsLayout() {
  const clock = useToday();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [addOpen, setAddOpen] = useState(false);

  /*
   * Registered here, once, for all five tabs. Back used to exit the app from
   * any tab because the router's stack is empty on each of them.
   */
  useBackPolicy();

  // Clear of the tab bar AND of the Android system navigation beneath it.
  // Clear of the floating island AND the Android system navigation beneath it.
  const fabBottom =
    insets.bottom + theme.control.tabBarInset + theme.control.tabBarHeight + theme.spacing.base;

  return (
    <View style={{ flex: 1 }}>
    <Tabs
      screenOptions={{
        /*
         * The same header component as the stack, so a tab and a pushed
         * screen are indistinguishable in height, padding and typography.
         * Home gets the compact brand mark with a greeting and today's date.
         * The wordmark is NOT repeated beside the mark — the launch animation
         * has just shown it, and the greeting is what makes this header worth
         * the space. The other four tabs get their title alone: a logo on
         * every screen is noise, not branding.
         */
        header: ({ options, route }) =>
          route.name === 'index' ? (
            <AppHeader
              brand
              title={greetingFor(clock.hour)}
              subtitle={formatDate(clock.today)}
            />
          ) : (
            <AppHeader title={options.title ?? route.name} />
          ),
        tabBarActiveTintColor: theme.colors.brand,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        /*
         * A floating island, detached from the screen edge.
         *
         * Labels move INTO the active pill (see TabIcon), so the bar carries
         * one label instead of five — which is what lets it be this short
         * without the targets shrinking. Each item still fills the bar's full
         * height, so every target stays above 48dp.
         */
        tabBarShowLabel: false,
        // The height was hardcoded with no bottom inset, so tab labels rendered
        // underneath the Android system navigation bar. Confirmed on device.
        tabBarStyle: {
          position: 'absolute',
          left: theme.spacing.base,
          right: theme.spacing.base,
          bottom: insets.bottom + theme.control.tabBarInset,
          height: theme.control.tabBarHeight,
          paddingTop: 0,
          paddingBottom: 0,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.surfaceElevated,
          borderTopWidth: 0,
          borderWidth: theme.borderWidth.hairline,
          borderColor: theme.colors.border,
          ...theme.elevation.fab,
        },
        tabBarLabelStyle: theme.text.micro,
        /*
         * No Android ripple. On the tinted island it flashed a green circle
         * across the whole item on every tap — read as a glitch, not as
         * feedback. Opacity on press is the response instead.
         */
        tabBarButton: ({ ref: _ref, style: _style, ...props }) => (
          <Pressable
            {...props}
            /* Stated here rather than relying on the navigator to pass it
               through the spread: a control's role should be visible at the
               place the control is written. */
            accessibilityRole="tab"
            android_ripple={{ color: 'transparent', radius: 0 }}
            style={({ pressed }) => [
              { flex: 1, alignItems: 'center', justifyContent: 'center' },
              pressed ? { opacity: 0.6 } : null,
            ]}
          />
        ),
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name={icon} color={color} focused={focused} />
            ),
          }}
        />
      ))}
    </Tabs>

      <Pressable
        onPress={() => setAddOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Add a record"
        accessibilityHint="Choose an expense, income or transfer to record"
        testID="add-record-fab"
        style={({ pressed }) => ({
          position: 'absolute',
          right: theme.spacing.base,
          bottom: fabBottom,
          width: 56,
          height: 56,
          borderRadius: theme.radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? theme.colors.brandPressed : theme.colors.brand,
          // A subtle depress rather than a bounce: this control is tapped many
          // times a day and an animation would wear out fast.
          transform: [{ scale: pressed ? 0.96 : 1 }],
          ...theme.elevation.fab,
        })}
      >
        <MaterialCommunityIcons name="plus" size={28} color={theme.colors.textOnBrand} />
      </Pressable>

      <AddRecordSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </View>
  );
}
