import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export type Fill = 'mint' | 'coral' | 'butter' | 'sky' | 'lilac';

/** The soft fills by name, so a screen never picks a raw colour. */
export function useFills(): Record<Fill, string> {
  const { colors } = useTheme();
  return {
    mint: colors.fillMint,
    coral: colors.fillCoral,
    butter: colors.fillButter,
    sky: colors.fillSky,
    lilac: colors.fillLilac,
  };
}

const ORDER: readonly Fill[] = ['mint', 'coral', 'butter', 'sky', 'lilac'];
/** A stable colour for the nth thing in a list. */
export const fillAt = (index: number): Fill => ORDER[index % ORDER.length] ?? 'mint';

/**
 * A row that fills up behind its own text.
 *
 * The fill is the chart: no separate bar to line up with a label. Every fill
 * is checked against both text colours, because the words sit half on it.
 */
export function FillRow({
  title,
  detail,
  value,
  percent,
  fill,
  label,
  leading,
  onPress,
  testID,
}: {
  title: string;
  detail: ReactNode;
  /** Right-hand side, e.g. "58%". */
  value: ReactNode;
  percent: number;
  fill: Fill;
  /** The whole row in one sentence, for a screen reader. */
  label: string;
  leading?: ReactNode;
  onPress?: () => void;
  testID?: string;
}) {
  const theme = useTheme();
  const fills = useFills();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: 64,
        borderRadius: theme.radius.lg,
        overflow: 'hidden',
        backgroundColor: theme.colors.surface,
        justifyContent: 'center',
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          width: `${Math.min(100, Math.max(0, percent))}%`,
          backgroundColor: fills[fill],
        }}
      />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
          paddingHorizontal: theme.spacing.base,
          paddingVertical: theme.spacing.md,
        }}
      >
        {leading}
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="bodyStrong" numberOfLines={1}>{title}</AppText>
          <AppText variant="caption" style={{ color: theme.colors.onFillMuted }} numberOfLines={1}>
            {detail}
          </AppText>
        </View>
        {typeof value === 'string' ? <AppText variant="bodyStrong">{value}</AppText> : value}
      </View>
    </Pressable>
  );
}
