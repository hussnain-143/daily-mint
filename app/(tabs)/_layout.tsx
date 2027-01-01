import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { screenBoundary } from '@/components/ErrorBoundary';
import { TabIcon, type TabIconName } from '@/components/ui/TabIcon';
import { AppHeader } from '@/components/ui/AppHeader';
import { AddRecordSheet } from '@/components/ui/AddRecordSheet';
import { useBackPolicy } from '@/hooks/useBackPolicy';

/**
 * Five destinations. Accounts, goals and loans are reached from Home and
 * Settings rather than taking a slot, which would shrink every target.
 *
 * The three led by a month draw their own `PeriodHeader`: the month is their
 * title, and its state lives in the screen.
 */
const TABS: { name: string; title: string; icon: TabIconName; ownHeader?: boolean }[] = [
  { name: 'index', title: 'Home', icon: 'home', ownHeader: true },
  { name: 'activity', title: 'Activity', icon: 'activity' },
  { name: 'budget', title: 'Budget', icon: 'budget', ownHeader: true },
  { name: 'reports', title: 'Reports', icon: 'reports', ownHeader: true },
  { name: 'settings', title: 'Settings', icon: 'settings' },
];

/**
 * The dock: five tabs, and Add as its right-hand end.
 *
 * Recording something is the app's most frequent act, so it gets the brightest
 * control on the screen, always in the same place under the thumb. It is drawn
 * here once, over the space the tab bar leaves for it, so it cannot drift
 * between tabs or cover a list the way a separate floating button did.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [addOpen, setAddOpen] = useState(false);

  /*
   * Registered here, once, for all five tabs. Back used to exit the app from
   * any tab because the router's stack is empty on each of them.
   */
  useBackPolicy();

  const height = theme.control.tabBarHeight;
  // Clear of the Android system navigation beneath it.
  const dock = { bottom: insets.bottom + theme.control.tabBarInset, height } as const;
  const side = theme.spacing.lg - theme.spacing.xs;

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenLayout={screenBoundary}
        screenOptions={{
          header: ({ options, route }) => (
            <AppHeader title={options.title ?? route.name} />
          ),
          tabBarActiveTintColor: theme.colors.dockIconActive,
          tabBarInactiveTintColor: theme.colors.dockIcon,
          // Drawn by TabIcon under its glyph, so the two share one box.
          tabBarShowLabel: false,
          tabBarIconStyle: { width: 60, height: 44 },
          tabBarStyle: {
            position: 'absolute',
            /*
             * `start` and `end`, never `left` and `right`. The navigator sets
             * both of its own to 0, and on a phone those WIN over left and
             * right: the bar ran edge to edge and slid under the Add button,
             * which covered Settings. A browser resolves it the other way, so
             * the web preview looked right.
             */
            start: side,
            end: side,
            ...dock,
            // The Add button fills this end.
            paddingLeft: theme.spacing.sm,
            paddingRight: height,
            paddingTop: 0,
            paddingBottom: 0,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.dock,
            borderTopWidth: 0,
            ...theme.elevation.fab,
          },
          /*
           * No Android ripple: on the dock it flashed a circle across the whole
           * item on every tap. Opacity on press is the response instead.
           */
          tabBarButton: ({ ref: _ref, style: _style, ...props }) => (
            <Pressable
              {...props}
              /* Stated here rather than relying on the navigator to pass it
                 through the spread. */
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
        {TABS.map(({ name, title, icon, ownHeader }) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title,
              tabBarAccessibilityLabel: title,
              tabBarIcon: ({ color }) => <TabIcon name={icon} label={title} color={color} />,
              ...(ownHeader ? { headerShown: false } : {}),
            }}
          />
        ))}
      </Tabs>

      <Pressable
        onPress={() => setAddOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Add a record"
        accessibilityHint="Choose an expense, income, transfer or loan to record"
        testID="add-record-fab"
        style={({ pressed }) => ({
          position: 'absolute',
          end: side,
          ...dock,
          width: height,
          borderRadius: theme.radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.add,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        })}
      >
        <MaterialCommunityIcons name="plus" size={30} color={theme.colors.onAdd} />
      </Pressable>

      <AddRecordSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </View>
  );
}
