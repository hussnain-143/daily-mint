import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';

export interface SheetOption {
  id: string;
  title: string;
  /** The row in words, when `detail` adds something. Defaults to the title. */
  spoken?: string;
  detail?: ReactNode;
  leading?: ReactNode;
}

/**
 * Pick from a list, one or several.
 *
 * Choosing ONE closes the sheet: the tap was the answer. Choosing SEVERAL
 * keeps it open until Done, with a tick box on each row.
 */
export function OptionSheet({
  visible,
  title,
  subtitle,
  options,
  selected,
  multiple = false,
  onPick,
  onClose,
  testIDPrefix,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  options: readonly SheetOption[];
  selected: readonly string[];
  multiple?: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
  testIDPrefix: string;
}) {
  const theme = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} {...(subtitle ? { subtitle } : {})}>
      <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
        <View style={{ gap: theme.spacing.sm }}>
          {options.map((o) => {
            const on = selected.includes(o.id);
            return (
              <Pressable
                key={o.id}
                onPress={() => {
                  onPick(o.id);
                  if (!multiple) onClose();
                }}
                accessibilityRole={multiple ? 'checkbox' : 'radio'}
                accessibilityState={multiple ? { checked: on } : { selected: on }}
                accessibilityLabel={o.spoken ?? o.title}
                testID={`${testIDPrefix}-${o.id}`}
                style={({ pressed }) => ({
                  minHeight: 64,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.md,
                  paddingHorizontal: theme.spacing.md,
                  borderRadius: theme.radius.lg,
                  borderWidth: theme.borderWidth.thick,
                  borderColor: on ? theme.colors.accent : 'transparent',
                  backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceMuted,
                })}
              >
                {o.leading}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="bodyStrong" numberOfLines={1}>{o.title}</AppText>
                  {o.detail ? (
                    <AppText variant="caption" tone="secondary" numberOfLines={1}>{o.detail}</AppText>
                  ) : null}
                </View>
                <MaterialCommunityIcons
                  name={
                    multiple
                      ? on ? 'checkbox-marked' : 'checkbox-blank-outline'
                      : on ? 'check-circle' : 'circle-outline'
                  }
                  size={24}
                  color={on ? theme.colors.brand : theme.colors.textSecondary}
                />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      {multiple ? <Button label="Done" block onPress={onClose} testID={`${testIDPrefix}-done`} /> : null}
    </BottomSheet>
  );
}
