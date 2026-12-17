import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { themes, type Theme, type ColorScheme } from './index';
import { usePreferencesStore, type ThemePreference } from '@/store/preferences';

interface ThemeContextValue {
  theme: Theme;
  /** What the user chose: 'system' follows the OS. */
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  /** The scheme actually in effect once 'system' is resolved. */
  scheme: ColorScheme;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const preference = usePreferencesStore((s) => s.theme);
  const setPreference = usePreferencesStore((s) => s.setTheme);

  const scheme: ColorScheme =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo<ThemeContextValue>(
    () => ({ theme: themes[scheme], preference, setPreference, scheme }),
    [scheme, preference, setPreference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * The only way to reach design tokens from a component.
 * Throws rather than falling back to a default theme: a silent fallback would
 * render an un-themed screen that looks almost right, which is harder to catch
 * than a crash during development.
 */
export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>.');
  return ctx.theme;
}

export function useThemePreference() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemePreference must be used inside <ThemeProvider>.');
  const { preference, setPreference, scheme } = ctx;
  return { preference, setPreference, scheme };
}

/**
 * Build a themed StyleSheet without recreating it on every render.
 * Usage:  const styles = useStyles(createStyles);
 * where   const createStyles = (t: Theme) => StyleSheet.create({ ... });
 */
export function useStyles<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}
