import { palette } from './palette';

/**
 * Spacing, radius, borders, elevation, motion and target sizes.
 * Strict 8-point grid; `xs` (4) is the only half-step.
 */
export const spacing = {
  none: 0, xs: 4, sm: 8, md: 12, base: 16, lg: 24, xl: 32, xxl: 40, xxxl: 56,
} as const;

export const radius = {
  none: 0,
  sm: 10,    // badges
  md: 16,    // inputs
  lg: 22,    // cards and tiles
  xl: 28,    // blocks, bottom sheets
  xxl: 38,   // the block that leads Home
  pill: 999, // segmented controls, FAB
} as const;

export const borderWidth = { hairline: 1, thick: 2 } as const;

/**
 * Elevation. Deliberately restrained: surfaces are separated by BORDER and
 * TONE, not shadow. Shadows are reserved for genuinely floating things
 * (sheets, FAB) — stacked card shadows are the fastest way to make a finance
 * app look cheap.
 */
export const elevation = {
  none:  { shadowOpacity: 0, elevation: 0 },
  sheet: { shadowColor: palette.shadowCast, shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: -4 }, elevation: 12 },
  fab:   { shadowColor: palette.shadowCast, shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },  elevation: 8 },
} as const;

export const iconSize = { xs: 14, sm: 16, md: 20, lg: 24, xl: 32 } as const;

/**
 * Minimum interactive target. Android Material asks 48dp, iOS HIG asks 44pt;
 * we take the larger for both so one number is correct everywhere.
 */
export const hitTarget = { min: 48 } as const;

export const control = {
  buttonHeight:   { sm: 36, md: 52, lg: 56 },
  inputHeight:    52,
  rowMinHeight:   56,
  /** The dock. The Add button is its right-hand end, so they share a height. */
  tabBarHeight:   62,
  /** Gap between the dock and the safe-area edge. */
  tabBarInset:    12,
  /**
   * Space a scrolling tab screen must leave at its bottom.
   *
   * The tab bar floats above the content rather than sitting in the layout,
   * so the navigator reserves nothing — without this the last card scrolls
   * underneath the dock. Dock (62) + its inset (12) + breathing room.
   */
  floatingClearance: 62 + 12 + 24,
  /** Header content height, BELOW the status-bar inset. One value everywhere. */
  headerHeight:   56,
  progressHeight: { sm: 6, md: 8 },
} as const;

/**
 * Motion. Short and purposeful. Every duration here is also the point at which
 * `prefers-reduced-motion` collapses it to 0 — see `useMotion()`.
 */
export const duration = { instant: 0, fast: 120, base: 200, slow: 320 } as const;
export const easing = { standard: [0.2, 0, 0, 1], decelerate: [0, 0, 0, 1] } as const;
