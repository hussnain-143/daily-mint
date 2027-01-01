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
  // --- Food & drink --------------------------------------------------------
  food:          'silverware-fork-knife',
  groceries:     'cart-outline',
  coffee:        'coffee-outline',
  tea:           'tea-outline',
  pizza:         'pizza',
  burger:        'hamburger',
  noodles:       'noodles',
  fruit:         'food-apple-outline',
  bakery:        'bread-slice-outline',
  dessert:       'cupcake',
  icecream:      'ice-cream',
  drinks:        'glass-cocktail',
  water:         'bottle-soda-outline',

  // --- Transport -----------------------------------------------------------
  transport:     'bus',
  car:           'car-outline',
  fuel:          'gas-station-outline',
  taxi:          'taxi',
  train:         'train',
  bike:          'motorbike',
  bicycle:       'bicycle',
  parking:       'parking',
  carRepair:     'car-wrench',
  scooter:       'scooter',
  toll:          'highway',

  // --- Home & bills --------------------------------------------------------
  home:          'home-outline',
  rent:          'home-city-outline',
  bills:         'receipt-text-outline',
  electricity:   'lightning-bolt-outline',
  gas:           'fire',
  waterBill:     'water-outline',
  internet:      'wifi',
  phone:         'cellphone',
  tv:            'television-classic',
  furniture:     'sofa-outline',
  appliances:    'washing-machine',
  repairs:       'hammer-wrench',
  cleaning:      'broom',
  insurance:     'shield-home-outline',

  // --- Health & fitness ----------------------------------------------------
  health:        'heart-pulse',
  pharmacy:      'pill',
  doctor:        'stethoscope',
  hospital:      'hospital-box-outline',
  dentist:       'tooth-outline',
  optician:      'glasses',
  fitness:       'dumbbell',
  running:       'run',
  swimming:      'swim',
  yoga:          'yoga',
  football:      'soccer',
  cricket:       'cricket',

  // --- Learning & work -----------------------------------------------------
  education:     'school-outline',
  books:         'book-open-page-variant-outline',
  stationery:    'pencil-outline',
  courses:       'certificate-outline',
  laptop:        'laptop',
  software:      'cloud-outline',
  office:        'office-building-outline',
  salary:        'briefcase-outline',
  freelance:     'laptop',
  business:      'storefront-outline',

  // --- Fun & lifestyle -----------------------------------------------------
  entertainment: 'gamepad-variant-outline',
  movies:        'movie-open-outline',
  music:         'music-note',
  streaming:     'play-circle-outline',
  events:        'ticket-outline',
  hobbies:       'palette-outline',
  photography:   'camera-outline',
  party:         'party-popper',
  birthday:      'cake-variant-outline',
  gift:          'gift-outline',
  subscriptions: 'refresh-circle',

  // --- Shopping & personal -------------------------------------------------
  shopping:      'shopping-outline',
  clothes:       'tshirt-crew-outline',
  shoes:         'shoe-sneaker',
  jewellery:     'diamond-stone',
  watch:         'watch-variant',
  beauty:        'lipstick',
  haircut:       'content-cut',
  skincare:      'lotion-outline',
  personal:      'face-man-shimmer-outline',
  laundry:       'hanger',

  // --- Family & people -----------------------------------------------------
  family:        'account-group-outline',
  baby:          'baby-carriage',
  kids:          'human-child',
  pet:           'paw-outline',
  dog:           'dog',
  cat:           'cat',
  charity:       'hand-heart-outline',
  mosque:        'mosque',
  church:        'church',

  // --- Travel --------------------------------------------------------------
  travel:        'airplane',
  hotel:         'bed-outline',
  luggage:       'bag-suitcase-outline',
  beach:         'beach',
  camping:       'tent',
  passport:      'passport',
  map:           'map-marker-outline',

  // --- Money ---------------------------------------------------------------
  wallet:        'wallet-outline',
  cash:          'cash',
  investment:    'chart-line',
  rental:        'key-variant',
  bonus:         'cash-plus',
  refund:        'cash-refund',
  interest:      'percent-outline',
  dividend:      'finance',
  crypto:        'bitcoin',
  loan:          'hand-coin-outline',
  tax:           'file-percent-outline',
  fees:          'receipt-text-outline',
  // Account-shaped icons. The catalogue is shared: an account and a category
  // both store a stable key and render through the same component, so there
  // is one icon vocabulary rather than two that drift apart.
  bank:          'bank-outline',
  card:          'credit-card-outline',
  savings:       'piggy-bank-outline',
  safe:          'safe-square-outline',
  transfer:      'bank-transfer',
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
 * The catalogue in picker order, grouped under headings.
 *
 * A flat grid of a hundred glyphs is a wall; grouped, the user scans for
 * the right heading and then picks from a dozen. Every key appears in exactly
 * one group — asserted by `tests/database/categoryPresentation.test.ts`.
 */
export const ICON_GROUPS: readonly { title: string; keys: readonly CategoryIconKey[] }[] = [
  { title: 'Food & drink',       keys: ['food', 'groceries', 'coffee', 'tea', 'pizza', 'burger', 'noodles', 'fruit', 'bakery', 'dessert', 'icecream', 'drinks', 'water'] },
  { title: 'Transport',          keys: ['transport', 'car', 'fuel', 'taxi', 'train', 'bike', 'bicycle', 'parking', 'carRepair', 'scooter', 'toll'] },
  { title: 'Home & bills',       keys: ['home', 'rent', 'bills', 'electricity', 'gas', 'waterBill', 'internet', 'phone', 'tv', 'furniture', 'appliances', 'repairs', 'cleaning', 'insurance'] },
  { title: 'Health & fitness',   keys: ['health', 'pharmacy', 'doctor', 'hospital', 'dentist', 'optician', 'fitness', 'running', 'swimming', 'yoga', 'football', 'cricket'] },
  { title: 'Learning & work',    keys: ['education', 'books', 'stationery', 'courses', 'laptop', 'software', 'office', 'salary', 'freelance', 'business'] },
  { title: 'Fun & lifestyle',    keys: ['entertainment', 'movies', 'music', 'streaming', 'events', 'hobbies', 'photography', 'party', 'birthday', 'gift', 'subscriptions'] },
  { title: 'Shopping & personal', keys: ['shopping', 'clothes', 'shoes', 'jewellery', 'watch', 'beauty', 'haircut', 'skincare', 'personal', 'laundry'] },
  { title: 'Family & people',    keys: ['family', 'baby', 'kids', 'pet', 'dog', 'cat', 'charity', 'mosque', 'church'] },
  { title: 'Travel',             keys: ['travel', 'hotel', 'luggage', 'beach', 'camping', 'passport', 'map'] },
  { title: 'Money',              keys: ['wallet', 'cash', 'investment', 'rental', 'bonus', 'refund', 'interest', 'dividend', 'crypto', 'loan', 'tax', 'fees', 'bank', 'card', 'savings', 'safe', 'transfer', 'other'] },
];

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

/** The soft version of each, behind a dark glyph. The same in both themes. */
export const TILE_COLORS: Record<CategoryColorKey, string> = {
  green:  palette.tileGreen,
  mint:   palette.tileMint,
  teal:   palette.tileTeal,
  blue:   palette.tileBlue,
  indigo: palette.tileIndigo,
  purple: palette.tilePurple,
  pink:   palette.tilePink,
  coral:  palette.tileCoral,
  orange: palette.tileOrange,
  yellow: palette.tileYellow,
  brown:  palette.tileBrown,
  slate:  palette.tileSlate,
};

export function resolveTile(key: string | null | undefined): string {
  return TILE_COLORS[(key ?? '') as CategoryColorKey] ?? TILE_COLORS[DEFAULT_COLOR];
}

export const DEFAULT_COLOR: CategoryColorKey = 'slate';

export function resolveColor(key: string | null | undefined): string {
  return CATEGORY_COLORS[(key ?? '') as CategoryColorKey] ?? CATEGORY_COLORS[DEFAULT_COLOR];
}

export const COLOR_KEYS = Object.keys(CATEGORY_COLORS) as CategoryColorKey[];
