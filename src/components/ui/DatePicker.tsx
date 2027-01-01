import { useState } from 'react';
import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { useTheme } from '@/theme/ThemeProvider';
import {
  monthGrid,
  parseIso,
  addMonths,
  formatMonth,
  formatDate,
  todayIso,
  addDays,
} from '@/services/finance/dates';
import type { IsoDate } from '@/domain/transaction';

export interface DatePickerProps {
  visible: boolean;
  /** The date the sheet opens on. */
  value: IsoDate;
  /** Dates after this are not selectable. Omit to allow any. */
  maxDate?: IsoDate;
  onClose: () => void;
  onSelect: (date: IsoDate) => void;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * A calendar, built here rather than pulled in.
 *
 * The obvious move is the community date picker, but it renders the
 * PLATFORM's own dialog — grey ground, system font, uppercase buttons. That
 * is precisely the "stray system popup" that the confirmation dialogs were
 * replaced to avoid, and it would reintroduce it on the app's most-used
 * screen. It is also a native module, so it could not be added, run or
 * checked without a new build.
 *
 * The grid maths is pure and tested separately; nothing here derives a date
 * from a Date object's local fields, so the calendar cannot shift with the
 * device timezone.
 */
export function DatePicker({ visible, value, maxDate, onClose, onSelect }: DatePickerProps) {
  const theme = useTheme();
  // The month being browsed, which is not the selected date: a user may look
  // at March without committing to a day in it.
  const [cursor, setCursor] = useState<IsoDate>(value);
  // The sheet stays mounted while hidden, so the browsed month must be
  // re-seeded from the selected date each time it opens — otherwise
  // stepping the date with the arrows and reopening showed a stale month.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setCursor(value);
  }
  const { year, month } = parseIso(cursor);
  const cells = monthGrid(year, month);

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Choose a date">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Pressable
          onPress={() => setCursor(addMonths(cursor, -1))}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          testID="month-back"
          style={{
            width: theme.hitTarget.min,
            height: theme.hitTarget.min,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialCommunityIcons name="chevron-left" size={24} color={theme.colors.textPrimary} />
        </Pressable>

        <AppText variant="bodyStrong" style={{ flex: 1, textAlign: 'center' }} testID="month-label">
          {formatMonth(cursor)}
        </AppText>

        <Pressable
          onPress={() => setCursor(addMonths(cursor, 1))}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          testID="month-forward"
          style={{
            width: theme.hitTarget.min,
            height: theme.hitTarget.min,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialCommunityIcons name="chevron-right" size={24} color={theme.colors.textPrimary} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((day, i) => (
          <View
            key={i}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ flex: 1, alignItems: 'center' }}
          >
            <AppText variant="micro" tone="secondary">
              {day}
            </AppText>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((date, i) => {
          if (date === null) {
            // A pad cell, not a day. Keeps the column alignment honest.
            return <View key={`pad-${i}`} style={{ width: `${100 / 7}%`, height: 44 }} />;
          }
          const selected = date === value;
          const isToday = date === todayIso();
          const disabled = maxDate !== undefined && date > maxDate;

          return (
            <Pressable
              key={date}
              onPress={() => onSelect(date)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled }}
              accessibilityLabel={formatDate(date)}
              testID={`day-${date}`}
              style={{
                width: `${100 / 7}%`,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: theme.radius.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: selected ? theme.colors.brand : 'transparent',
                  borderWidth: !selected && isToday ? theme.borderWidth.hairline : 0,
                  borderColor: theme.colors.brand,
                  opacity: disabled ? 0.3 : 1,
                }}
              >
                <AppText
                  variant="body"
                  tone={selected ? 'onBrand' : 'primary'}
                >
                  {parseIso(date).day}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* A day back is the commonest correction by far, so where the past is
          what is being recorded it gets its own button. */}
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {maxDate === undefined ? null : (
          <View style={{ flex: 1 }}>
            <Button
              label="Yesterday"
              intent="secondary"
              block
              testID="pick-yesterday"
              onPress={() => onSelect(addDays(todayIso(), -1))}
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Button
            label="Today"
            intent="secondary"
            block
            testID="pick-today"
            onPress={() => onSelect(todayIso())}
          />
        </View>
      </View>
    </BottomSheet>
  );
}
