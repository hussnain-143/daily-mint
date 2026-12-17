import { palette } from '@/theme/palette';

/**
 * The category icon and colour catalogue.
 *
 * Icons are stored by a STABLE KEY ('food', 'fuel'), never by the icon
 * library's own name. The library is an implementation detail; if it is ever
 * swapped, only this map changes and no stored category breaks.
 *
 * An unknown key falls back rather than crashing, so a category saved by a
 * newer version of the app still renders on an older one.
 */
export const CATEGORY_ICONS = {
  food:          'silverware-fork-knife',
  groceries:     'cart-outline',
  transport:     'bus',
  car:           'car-outline',
  fuel:          'gas-station-outline',
  home:          'home-outline',
  bills:         'receipt',
  health:        'heart-pulse',
  education:     'school-outline',
  entertainment: 'gamepad-variant-outline',
  travel:        'airplane',
  shopping:      'shopping-outline',
  personal:      'face-man-shimmer-outline',
  subscriptions: 'refresh-circle',
  family:        'account-group-outline',
  pet:           'paw-outline',
  fitness:       'dumbbell',
  coffee:        'coffee-outline',
  phone:         'cellphone',
  gift:          'gift-outline',
  salary:        'briefcase-outline',
  business:      'storefront-outline',
  investment:    'chart-line',
  rental:        'key-variant',
  wallet:        'wallet-outline',
  cash:          'cash',
  // Account-shaped icons. The catalogue is shared: an account and a category
  // both store a stable key and render through the same component, so there
  // is one icon vocabulary rather than two that drift apart.
  bank:          'bank-outline',
  card:          'credit-card-outline',
  savings:       'piggy-bank-outline',
  other:         'dots-horizontal-circle-outline',
} as const;

export type CategoryIconKey = keyof typeof CATEGORY_ICONS;

export const DEFAULT_ICON: CategoryIconKey = 'other';

/** Never throws on unknown input — older builds must still render new data. */
export function resolveIcon(key: string | null | undefined): string {
  return CATEGORY_ICONS[(key ?? '') as CategoryIconKey] ?? CATEGORY_ICONS[DEFAULT_ICON];
}

export const ICON_KEYS = Object.keys(CATEGORY_ICONS) as CategoryIconKey[];

/**
 * Category colours.
 *
 * Every value clears 3:1 against BOTH the light surface (#FFFFFF) and the dark
 * surface (#19221C), so an icon stays visible in either theme. Verified by
 * `npm run check:contrast`; three candidates were lightened to pass dark.
 */
export const CATEGORY_COLORS = {
  green:  palette.categoryGreen,
  mint:   palette.categoryMint,
  teal:   palette.categoryTeal,
  blue:   palette.categoryBlue,
  indigo: palette.categoryIndigo,
  purple: palette.categoryPurple,
  pink:   palette.categoryPink,
  coral:  palette.categoryCoral,
  orange: palette.categoryOrange,
  yellow: palette.categoryYellow,
  brown:  palette.categoryBrown,
  slate:  palette.categorySlate,
} as const;

export type CategoryColorKey = keyof typeof CATEGORY_COLORS;

export const DEFAULT_COLOR: CategoryColorKey = 'slate';

export function resolveColor(key: string | null | undefined): string {
  return CATEGORY_COLORS[(key ?? '') as CategoryColorKey] ?? CATEGORY_COLORS[DEFAULT_COLOR];
}

export const COLOR_KEYS = Object.keys(CATEGORY_COLORS) as CategoryColorKey[];
