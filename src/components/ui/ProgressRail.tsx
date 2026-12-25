import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** The rail's own vocabulary, so it is not tied to any one engine. */
export type RailStatus = 'ok' | 'warning' | 'over';

export function ProgressRail({
  percent,
  status,
  height = 8,
  label,
  decorative = false,
}: {
  /** True percentage. May exceed 100 — the FILL clamps, the number does not. */
  percent: number;
  status: RailStatus;
  height?: number;
  label: string;
  /**
   * Inside a card that already announces its own progress in one composed
   * label. Without this the rail adds a second, duplicate stop saying the
   * same percentage the card just said.
   */
  decorative?: boolean;
}) {
  const theme = useTheme();

  // Graphic tokens, not text tokens: these are fills, never small type.
  const fill = {
    ok: theme.colors.incomeGraphic,
    warning: theme.colors.warningGraphic,
    over: theme.colors.expenseGraphic,
  }[status];

  return (
    <View
      {...(decorative
        ? {
            accessibilityElementsHidden: true,
            importantForAccessibility: 'no-hide-descendants' as const,
          }
        : {
            accessibilityRole: 'progressbar' as const,
            accessibilityValue: { min: 0, max: 100, now: Math.min(100, Math.max(0, Math.round(percent))) },
            accessibilityLabel: label,
          })}
      style={{
        height,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.progressTrack,
        overflow: 'hidden',
      }}
    >
      {/*
        Width is clamped to 100% while the caller keeps reporting the real
        percentage. A 140% bar overflowing its track reads as a rendering bug
        rather than as overspending.
      */}
      <View
        style={{
          width: `${Math.min(100, Math.max(0, percent))}%`,
          height: '100%',
          borderRadius: theme.radius.pill,
          backgroundColor: fill,
        }}
      />
    </View>
  );
}
