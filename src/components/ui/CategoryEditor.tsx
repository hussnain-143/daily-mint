import { useState } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import { Card } from './Card';
import { AppText } from './AppText';
import { Button } from './Button';
import { CategoryIcon } from './CategoryIcon';
import { SegmentedControl } from './SegmentedControl';
import { useTheme } from '@/theme/ThemeProvider';
import {
  ICON_KEYS, COLOR_KEYS, CATEGORY_COLORS,
  type CategoryIconKey, type CategoryColorKey,
} from '@/domain/categoryIcons';
import type { CategoryKind } from '@/domain/transaction';

export interface CategoryDraft {
  name: string;
  kind: CategoryKind;
  icon: CategoryIconKey;
  color: CategoryColorKey;
}

const KINDS = [
  { value: 'expense' as const, label: 'Expense' },
  { value: 'income' as const, label: 'Income' },
];

/**
 * Shared create/edit form.
 *
 * The live preview sits at the top so the choice of icon and colour is visible
 * before saving, rather than being discovered afterwards in a list.
 */
export function CategoryEditor({
  initial,
  lockKind = false,
  submitLabel,
  error,
  saving = false,
  onSubmit,
}: {
  initial: CategoryDraft;
  /** Editing cannot change the type: existing transactions depend on it. */
  lockKind?: boolean;
  submitLabel: string;
  error?: string | null;
  saving?: boolean;
  onSubmit: (draft: CategoryDraft) => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState(initial.name);
  const [kind, setKind] = useState<CategoryKind>(initial.kind);
  const [icon, setIcon] = useState<CategoryIconKey>(initial.icon);
  const [color, setColor] = useState<CategoryColorKey>(initial.color);

  return (
    <>
      <Card style={{ alignItems: 'center', gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">PREVIEW</AppText>
        <CategoryIcon icon={icon} color={color} size={64} />
        <AppText variant="title3">{name.trim() || 'New category'}</AppText>
      </Card>

      <Card style={{ gap: theme.spacing.md }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">NAME</AppText>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Coffee"
            placeholderTextColor={theme.colors.textDisabled}
            accessibilityLabel="Category name"
            testID="category-name"
            maxLength={40}
            style={{
              height: theme.control.inputHeight,
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radius.md,
              borderWidth: theme.borderWidth.hairline,
              borderColor: error ? theme.colors.error : theme.colors.borderStrong,
              color: theme.colors.textPrimary,
              ...theme.text.body,
            }}
          />
        </View>

        {lockKind ? (
          <AppText variant="caption" tone="secondary">
            A category&apos;s type cannot change, because transactions already recorded
            against it depend on it.
          </AppText>
        ) : (
          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="micro" tone="secondary">TYPE</AppText>
            <SegmentedControl segments={KINDS} value={kind} onChange={setKind} testIDPrefix="kind" />
          </View>
        )}
      </Card>

      <Card style={{ gap: theme.spacing.md }}>
        <AppText variant="micro" tone="secondary">ICON</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {ICON_KEYS.map((key) => {
            const active = key === icon;
            return (
              <Pressable
                key={key}
                onPress={() => setIcon(key)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Icon ${key}`}
                testID={`icon-${key}`}
                style={{
                  width: 56,
                  height: 56,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: theme.radius.md,
                  borderWidth: active ? theme.borderWidth.thick : theme.borderWidth.hairline,
                  borderColor: active ? theme.colors.brand : theme.colors.border,
                  backgroundColor: active ? theme.colors.brandSubtle : 'transparent',
                }}
              >
                <CategoryIcon icon={key} color={color} size={36} circle={false} />
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={{ gap: theme.spacing.md }}>
        <AppText variant="micro" tone="secondary">COLOUR</AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            {COLOR_KEYS.map((key) => {
              const active = key === color;
              return (
                <Pressable
                  key={key}
                  onPress={() => setColor(key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Colour ${key}`}
                  testID={`color-${key}`}
                  style={{
                    width: theme.hitTarget.min,
                    height: theme.hitTarget.min,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: theme.radius.pill,
                    borderWidth: active ? theme.borderWidth.thick : theme.borderWidth.hairline,
                    borderColor: active ? theme.colors.textPrimary : theme.colors.border,
                  }}
                >
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: theme.radius.pill,
                      backgroundColor: CATEGORY_COLORS[key],
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </Card>

      {error ? (
        <AppText variant="label" tone="error" testID="category-form-error">{error}</AppText>
      ) : null}

      <Button
        label={submitLabel}
        block
        loading={saving}
        disabled={saving || name.trim().length === 0}
        onPress={() => onSubmit({ name: name.trim(), kind, icon, color })}
        testID="save-category"
      />
    </>
  );
}
