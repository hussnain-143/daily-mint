import { Component, type ReactNode, type ErrorInfo } from 'react';
import { View } from 'react-native';
import { themes } from '@/theme';
import { AppText } from './ui/AppText';
import { Button } from './ui/Button';

interface Props {
  children: ReactNode;
  scheme?: 'light' | 'dark';
}
interface State {
  error: Error | null;
}

/**
 * Catches render errors so a crash never shows a blank white screen.
 *
 * Deliberately does NOT report anywhere: Daily Mint ships no crash reporter and
 * no analytics, so an error with financial data in its message must not leave
 * the device. It is shown to the user and nowhere else.
 *
 * Uses the raw theme rather than useTheme() because the boundary must still
 * render when the provider itself is what failed.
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

    const theme = themes[this.props.scheme ?? 'light'];
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.background,
          padding: theme.spacing.lg,
          justifyContent: 'center',
          gap: theme.spacing.md,
        }}
      >
        <AppText variant="title2">Something went wrong</AppText>
        <AppText variant="body" tone="secondary">
          Daily Mint hit an unexpected error. Your saved financial records were not
          changed by this.
        </AppText>
        <AppText variant="caption" tone="secondary" selectable>
          {error.message}
        </AppText>
        <Button label="Try again" onPress={() => this.setState({ error: null })} />
      </View>
    );
  }
}
