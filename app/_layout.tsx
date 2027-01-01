import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
// Imported by PER-WEIGHT SUBPATH, not from the package root. The barrel export
// pulls in all 18 weights (including italics) because the bundler cannot
// tree-shake require()'d font assets — that shipped 5.9 MB of fonts instead of
// the 1.3 MB we actually use. Verified by counting .ttf files in the export.
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular';
import { Outfit_500Medium } from '@expo-google-fonts/outfit/500Medium';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { AppHeader } from '@/components/ui/AppHeader';
import { ErrorBoundary, screenBoundary } from '@/components/ErrorBoundary';
import { DatabaseProvider } from '@/database/DatabaseProvider';
import { LedgerProvider } from '@/components/LedgerProvider';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';
import { ToastProvider } from '@/components/ui/Toast';
import { NotificationScheduler } from '@/components/NotificationScheduler';

// Hold the splash until fonts are ready, so the first frame is never the
// serif fallback. Text reflowing from serif to Outfit is a visible flash.
void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const theme = useTheme();

  return (
    <>
      {/* The header takes the page's own colour, so the icons follow the theme. */}
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenLayout={screenBoundary}
        screenOptions={{
          /*
           * One header for every screen in the stack.
           *
           * Routed through the navigator rather than rendered inside each
           * screen, so back behaviour stays navigation's own — `props.back`
           * is present only when there is somewhere to go, which is exactly
           * when the control should appear. Twenty hand-rolled
           * `router.back()` calls would be twenty chances to diverge from the
           * hardware back button.
           */
          header: ({ options, route, navigation, back }) => (
            <AppHeader
              title={options.title ?? route.name}
              {...(back ? { onBack: () => navigation.goBack() } : {})}
            />
          ),
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* One screen for add and edit; the title follows the `id` param. */}
        {/*
          No navigator header: this screen draws its own top region, with the
          close control and the account sitting together above the amount.
          A second header above that would duplicate the title and push the
          keypad off a small screen.
        */}
        <Stack.Screen
          name="transaction/new"
          options={{ headerShown: false, presentation: 'modal' }}
        />
        <Stack.Screen name="transaction/[id]" options={{ title: 'Transaction' }} />
        <Stack.Screen name="accounts/index" options={{ title: 'Accounts' }} />
        <Stack.Screen name="accounts/new" options={{ title: 'New account', presentation: 'modal' }} />
        <Stack.Screen name="accounts/[id]" options={{ title: 'Account' }} />
        <Stack.Screen name="accounts/edit/[id]" options={{ title: 'Edit account' }} />
        <Stack.Screen name="accounts/adjust/[id]" options={{ title: 'Correct balance' }} />
        <Stack.Screen name="budget/new" options={{ title: 'New budget', presentation: 'modal' }} />
        <Stack.Screen name="budget/[id]" options={{ title: 'Budget' }} />
        <Stack.Screen name="goals/index" options={{ title: 'Savings goals' }} />
        <Stack.Screen name="goals/new" options={{ title: 'New goal', presentation: 'modal' }} />
        <Stack.Screen name="goals/[id]" options={{ title: 'Goal' }} />
        <Stack.Screen name="loans/index" options={{ title: 'Loans' }} />
        <Stack.Screen name="loans/new" options={{ title: 'New loan', presentation: 'modal' }} />
        <Stack.Screen name="loans/[id]" options={{ title: 'Loan' }} />
        <Stack.Screen name="settings/data" options={{ title: 'Data & backup' }} />
        <Stack.Screen name="settings/notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="categories/index" options={{ title: 'Categories' }} />
        <Stack.Screen name="categories/new" options={{ title: 'New category', presentation: 'modal' }} />
        <Stack.Screen name="categories/[id]" options={{ title: 'Edit category' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  // Bundled, not fetched: the app must render identically in airplane mode.
  const [fontsLoaded, fontError] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
  });

  /*
   * The splash is NOT hidden here.
   *
   * Fonts are only half of being ready: the database still has to open, run
   * migrations and load preferences. Hiding on fonts alone left a gap where
   * the splash vanished and a bare spinner appeared — the flash between
   * screens. DatabaseProvider hides it once the app can actually show
   * something real.
   */

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorBoundary>
          <DatabaseProvider>
            <LedgerProvider>
              {/* Inside the theme, so dialogs are themed; above the navigator,
                  so any screen can ask without mounting its own modal. */}
              <ConfirmProvider>
                {/* Above the navigator: a confirmation has to outlive the
                    screen that triggered it, which is already unmounting. */}
                <ToastProvider>
                  {/* Keeps the OS reminder schedule current on launch and on
                      return to the foreground. Renders nothing. */}
                  <NotificationScheduler />
                  <RootNavigator />
                </ToastProvider>
              </ConfirmProvider>
            </LedgerProvider>
          </DatabaseProvider>
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
