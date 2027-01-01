import { useCallback } from 'react';
import { Text, type TextProps, type StyleProp, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { usePreferencesStore } from '@/store/preferences';
import { formatMoney, describeMoney, currencyFor, type CurrencyFormat } from '@/services/finance/money';
import type { AmountVariant } from '@/theme/typography';

/**
 * Money is the ONLY sanctioned way to render an amount in Daily Mint.
 *
 * Routing every figure through one component is what guarantees tabular
 * numerals, consistent formatting and a correct screen-reader announcement
 * everywhere. A one-off <Text>{amount}</Text> would silently lose all three.
 */
export type MoneyTone = 'income' | 'expense' | 'transfer' | 'neutral' | 'inherit';

export interface MoneyProps extends Omit<TextProps, 'children' | 'style'> {
  testID?: string;
  /** Integer, minor units (paisa). Never a float. */
  minor: number;
  tone?: MoneyTone;
  variant?: AmountVariant;
  /** Prefix positive values with '+'. */
  signed?: boolean;
  /** Drop the currency symbol. */
  bare?: boolean;
  /**
   * Override the user's "show decimals" setting where hiding them misleads.
   *  - `exact`: show them when the amount has a fraction (a single record).
   *  - `always`: show them regardless (a field being typed into).
   */
  decimals?: 'exact' | 'always';
  style?: StyleProp<TextStyle>;
}

/** Whether an amount has paisa or cents that a whole-number display would hide. */
function hasFraction(minor: number, minorUnits: number): boolean {
  return minor % 10 ** minorUnits !== 0;
}

/**
 * The spoken form of an amount, in the user's currency.
 *
 * Exported so a composite row can fold the amount into ONE label instead of
 * leaving a bare <Money> as its own accessibility stop. A list row that
 * announces its title, then its category, then its amount as three separate
 * focus targets takes three swipes to read and never says which amount
 * belongs to which row.
 */
/**
 * The three preference fields money formatting depends on, selected
 * individually. Subscribing to the whole store made every <Money> on screen
 * (dozens per list) re-render when an unrelated preference such as the theme
 * changed.
 */
function useCurrencyPrefs() {
  const currencyCode = usePreferencesStore((s) => s.currencyCode);
  const currencyMinorUnits = usePreferencesStore((s) => s.currencyMinorUnits);
  const showDecimals = usePreferencesStore((s) => s.showDecimals);
  return { currencyCode, currencyMinorUnits, showDecimals };
}

export function useMoneyDescription(minor: number): string {
  return useMoneyDescriber()(minor);
}

/** The same, for a label whose amounts are only known later in the render. */
export function useMoneyDescriber(): (minor: number) => string {
  const { currencyCode, currencyMinorUnits, showDecimals } = useCurrencyPrefs();
  return useCallback(
    (minor: number) =>
      describeMoney(minor, currencyFor(currencyCode, { minorUnits: currencyMinorUnits, showDecimals })),
    [currencyCode, currencyMinorUnits, showDecimals]
  );
}

/**
 * A formatter producing the amount as a STRING, in the user's currency.
 *
 * For the few places that need text rather than an element — a dialog
 * message, an alert body — where <Money> cannot go. Routed through here so
 * those strings still come from the one registry and cannot drift from what
 * the rest of the app displays.
 */
export function useMoneyFormatter(): (
  minor: number,
  options?: { signed?: boolean; bare?: boolean; exact?: boolean }
) => string {
  const { currencyCode, currencyMinorUnits, showDecimals } = useCurrencyPrefs();
  // Returns a FUNCTION, not a string: the amount a dialog needs to name is
  // usually not known until the user acts, long after render. Stable across
  // renders so a memo keyed on it does not silently recompute every time.
  return useCallback(
    (minor: number, { exact, ...options }: { signed?: boolean; bare?: boolean; exact?: boolean } = {}) =>
      formatMoney(
        minor,
        currencyFor(currencyCode, {
          minorUnits: currencyMinorUnits,
          showDecimals: showDecimals || (exact === true && hasFraction(minor, currencyMinorUnits)),
        }),
        options
      ),
    [currencyCode, currencyMinorUnits, showDecimals]
  );
}

const FIT = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.5 } as const;

export function Money({
  minor,
  tone = 'neutral',
  variant = 'amountRow',
  signed = false,
  bare = false,
  decimals,
  style,
  ...rest
}: MoneyProps) {
  const theme = useTheme();
  const { currencyCode, currencyMinorUnits, showDecimals } = useCurrencyPrefs();

  /*
   * From the registry, not from a ternary here.
   *
   * This component used to pick the symbol itself, special-casing the default
   * currency and falling back to the bare ISO code for everything else — so
   * dollars rendered with their letter code rather than their symbol. The
   * stored preference still wins on precision, because that is the user's own
   * choice; only the symbol comes from the definition.
   */
  const currency: CurrencyFormat = currencyFor(currencyCode, {
    minorUnits: currencyMinorUnits,
    showDecimals:
      showDecimals ||
      decimals === 'always' ||
      (decimals === 'exact' && hasFraction(minor, currencyMinorUnits)),
  });

  const toneColor: Record<Exclude<MoneyTone, 'inherit'>, string> = {
    income: theme.colors.income,
    expense: theme.colors.expense,
    // Neutral on purpose: a transfer is neither income nor expense.
    transfer: theme.colors.transfer,
    neutral: theme.colors.textPrimary,
  };

  // A figure set large stands on its own line, and a balance in crores must
  // shrink to fit it rather than break across two.
  const fits = variant === 'amountHero' || variant === 'amountLarge' || variant === 'amountMedium';

  return (
    <Text
      {...(fits ? FIT : null)}
      {...rest}
      maxFontSizeMultiplier={theme.maxFontSizeMultiplier.amount}
      accessibilityLabel={describeMoney(minor, currency)}
      style={[
        theme.amount[variant],
        tone === 'inherit' ? null : { color: toneColor[tone] },
        style,
      ]}
    >
      {formatMoney(minor, currency, { signed, bare })}
    </Text>
  );
}
