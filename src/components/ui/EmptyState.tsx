import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';
import { BrandMark } from './BrandMark';

export interface EmptyStateProps {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  /** A lower-priority escape hatch, e.g. "Clear filters" beside "Add a record". */
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  /**
   * Short lines explaining what this screen will show once there is data.
   * Facts about the app — never sample figures.
   */
  hints?: string[];
  /**
   * `compact` is for an empty region INSIDE a populated screen (one list in a
   * detail view). It drops the glyph and the generous padding, which otherwise
   * make a minor gap look like the whole screen failed to load.
   */
  compact?: boolean;
  /** `attention` tints the mark when the blankness is a state, not a start. */
  tone?: 'neutral' | 'attention';
  /**
   * An icon describing THIS screen.
   *
   * The brand leaf used to appear in every empty state, so Activity, Goals,
   * Reports and Categories all showed the same logo where their own symbol
   * belonged — the logo doing an icon's job. The leaf is now the fallback for
   * genuinely brand-level moments (first launch) only.
   */
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}

/**
 * Explains why a region is blank and names the one useful next action.
 *
 * Never shows fabricated sample figures to fill the space: in a finance app a
 * fake number the user half-believes is worse than white space.
 */
export function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  hints,
  compact = false,
  tone = 'neutral',
  icon,
}: EmptyStateProps) {
  const theme = useTheme();
  /*
   * `attention` deliberately does NOT use the vivid warning colour here: an
   * outlined glyph in warning on a warning-tinted disc fails the 3:1 bar for
   * non-text graphics. A muted disc carries the "this is a state, not a
   * start" meaning without inventing an unchecked colour pairing.
   */
  const accent = tone === 'attention' ? theme.colors.textSecondary : theme.colors.brand;

  if (compact) {
    return (
      <View style={{ paddingVertical: theme.spacing.lg, gap: theme.spacing.xs, alignItems: 'center' }}>
        <AppText variant="bodyStrong" style={{ textAlign: 'center' }}>{title}</AppText>
        <AppText variant="caption" tone="secondary" style={{ textAlign: 'center', maxWidth: 300 }}>
          {body}
        </AppText>
        {actionLabel ? (
          <View style={{ marginTop: theme.spacing.sm }}>
            <Button label={actionLabel} intent="secondary" onPress={onAction} />
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View
      style={{
        alignItems: 'center',
        paddingVertical: theme.spacing.lg,
        gap: theme.spacing.sm,
      }}
    >
      {/*
        A tinted disc behind the mark. The bare glyph read as a stray icon on a
        blank screen; a badge reads as deliberate.
      */}
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: theme.radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: tone === 'attention' ? theme.colors.surfaceMuted : theme.colors.brandSubtle,
          marginBottom: theme.spacing.xs,
        }}
      >
        {icon ? (
          <MaterialCommunityIcons name={icon} size={34} color={accent} />
        ) : (
          <BrandMark
            size={42}
            centred
            color={theme.colors.textPrimary}
            leafColor={theme.colors.brand}
            ground={theme.colors.brandSubtle}
            accessibilityHidden
          />
        )}
      </View>

      <AppText variant="title3" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText
        variant="label"
        tone="secondary"
        style={{ textAlign: 'center', maxWidth: 300 }}
      >
        {body}
      </AppText>

      {hints && hints.length > 0 ? (
        <View
          style={{
            alignSelf: 'stretch',
            marginTop: theme.spacing.sm,
            padding: theme.spacing.md,
            gap: theme.spacing.xs,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.surfaceMuted,
          }}
        >
          {hints.map((h) => (
            <View key={h} style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
              <AppText variant="caption" tone="secondary">•</AppText>
              <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                {h}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {actionLabel ? (
        <View style={{ alignSelf: 'stretch', marginTop: theme.spacing.md, gap: theme.spacing.sm }}>
          <Button label={actionLabel} block onPress={onAction} />
          {secondaryActionLabel ? (
            <Button
              label={secondaryActionLabel}
              intent="ghost"
              block
              onPress={onSecondaryAction}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
