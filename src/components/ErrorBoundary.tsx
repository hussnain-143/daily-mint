import { Component, type ReactNode, type ErrorInfo } from 'react';
import { ScrollView } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { markDrawn } from '@/store/launch';
import { AppText } from './ui/AppText';
import { Button } from './ui/Button';

interface Props {
  children: ReactNode;
}
interface State {
  error: Error | null;
}

/**
 * Catches render errors so a crash never shows a blank white screen.
 *
 * Used twice: around the whole app, and around EACH screen, so one broken
 * screen leaves the tabs and the way back working.
 *
 * Deliberately does NOT report anywhere: Daily Mint ships no crash reporter and
 * no analytics, so an error with financial data in its message must not leave
 * the device. It is shown to the user and nowhere else.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // Local only. Never a remote sink.
    console.error('[DailyMint] render error', error.message, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <Crashed error={error} onRetry={() => this.setState({ error: null })} />;
  }
}

/** Every boundary sits inside the ThemeProvider, so this follows the theme. */
function Crashed({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const theme = useTheme();
  return (
    <ScrollView
      testID="crashed"
      onLayout={markDrawn}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        flexGrow: 1,
        padding: theme.spacing.lg,
        justifyContent: 'center',
        gap: theme.spacing.md,
      }}
    >
      <AppText variant="title2" accessibilityRole="header">Something went wrong</AppText>
      <AppText variant="body" tone="secondary">
        Daily Mint hit an unexpected error. Your saved financial records were not
        changed by this.
      </AppText>
      <AppText variant="caption" tone="secondary" selectable>{error.message}</AppText>
      <Button label="Try again" block onPress={onRetry} testID="retry-render" />
    </ScrollView>
  );
}

/** For a navigator's `screenLayout`: a boundary of its own for every screen. */
export const screenBoundary = ({ children }: { children: ReactNode }) => (
  <ErrorBoundary>{children}</ErrorBoundary>
);
