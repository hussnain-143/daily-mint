import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Button } from './Button';
import { AppText } from './AppText';
import { CategoryIcon } from './CategoryIcon';
import { IconGrid } from './IconGrid';
import { useTheme } from '@/theme/ThemeProvider';
import {
  COLOR_KEYS,
  TILE_COLORS,
  type CategoryIconKey,
  type CategoryColorKey,
} from '@/domain/categoryIcons';

export interface IconColorPickerProps {
  icon: CategoryIconKey;
  color: CategoryColorKey;
  onChangeIcon: (icon: CategoryIconKey) => void;
  onChangeColor: (color: CategoryColorKey) => void;
  /** Distinguishes this picker's testIDs from any other on the screen. */
  testIDPrefix: string;
}

/**
 * Pick an icon and a colour.
 *
 * Shared by accounts and categories so there is one icon vocabulary rather
 * than two that drift apart — the catalogue is already shared, and splitting
 * the pickers would have been the first step to splitting the catalogue.
 *
 * The preview shows the pair as it will actually appear, because an icon and
 * a colour chosen on separate rows are hard to picture together.
 */
export function IconColorPicker({
  icon,
  color,
  onChangeIcon,
  onChangeColor,
  testIDPrefix,
}: IconColorPickerProps) {
  const theme = useTheme();
  // Over a hundred icons: open, they put Save two thousand pixels away.
  const [choosing, setChoosing] = useState(false);

  return (
    <View style={{ gap: theme.spacing.base }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <CategoryIcon icon={icon} color={color} size={48} />
        <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
          How it appears in your lists and pickers.
        </AppText>
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          Icon
        </AppText>
        {/* ICON_KEYS used to be laid out here as one horizontal strip; the
            grouped grid replaced it once the catalogue passed a hundred. */}
        {choosing ? (
          <IconGrid
            value={icon}
            color={color}
            onChange={(next) => {
              onChangeIcon(next);
              setChoosing(false);
            }}
            testIDPrefix={`${testIDPrefix}-icon`}
          />
        ) : (
          <Button
            label="Change icon"
            intent="secondary"
            block
            onPress={() => setChoosing(true)}
            testID={`${testIDPrefix}-change-icon`}
          />
        )}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          Colour
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {COLOR_KEYS.map((key) => {
            const active = key === color;
            return (
              <Pressable
                key={key}
                onPress={() => onChangeColor(key)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Colour: ${key}`}
                testID={`${testIDPrefix}-color-${key}`}
                style={{
                  width: theme.hitTarget.min,
                  height: theme.hitTarget.min,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: theme.radius.pill,
                  borderWidth: active ? 2 : theme.borderWidth.hairline,
                  borderColor: active ? theme.colors.textPrimary : theme.colors.border,
                }}
              >
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: theme.radius.pill,
                    backgroundColor: TILE_COLORS[key],
                  }}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
