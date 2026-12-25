import { useDeferredValue, useMemo, useState } from 'react';
import { View, SectionList, TextInput, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { ICON_ROW_INSET } from '@/components/ui/ListCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { AddRecordSheet } from '@/components/ui/AddRecordSheet';
import { HeroSurface, heroInk } from '@/components/ui/HeroSurface';
import { ScreenGround } from '@/components/ui/Screen';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { useLedger } from '@/hooks/useLedger';
import { groupByDay, applyFilter, netOf } from '@/services/finance/ledger';
import type { TransactionType } from '@/domain/transaction';

const FILTERS = [
  { value: 'all' as const, label: 'All' },
  { value: 'expense' as const, label: 'Out' },
  { value: 'income' as const, label: 'In' },
  { value: 'transfer' as const, label: 'Moved' },
];

export default function ActivityScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { transactions, accounts, categories } = useLedger();

  const [search, setSearch] = useState('');
  const [type, setType] = useState<'all' | TransactionType>('all');
  const [addOpen, setAddOpen] = useState(false);

  const names = useMemo(() => {
    const acc = new Map(accounts.map((a) => [a.id, a.name]));
    const cat = new Map(categories.map((c) => [c.id, c]));
    return { acc, cat };
  }, [accounts, categories]);

  /*
   * The input updates on every keystroke; the filter runs on a DEFERRED copy
   * so typing stays responsive and the full-ledger scan, grouping and sort
   * happen once the user pauses rather than per character.
   */
  const deferredSearch = useDeferredValue(search);
  const filtered = useMemo(
    () =>
      applyFilter(transactions, {
        ...(type === 'all' ? {} : { type }),
        ...(deferredSearch.trim() ? { search: deferredSearch } : {}),
      }),
    [transactions, type, deferredSearch]
  );

  const sections = useMemo(
    () => groupByDay(filtered).map((g) => ({ ...g, title: g.heading, data: g.rows })),
    [filtered]
  );

  /**
   * The net of what is CURRENTLY on screen, not of everything. When a filter
   * is on, a total covering rows the user cannot see would be misleading.
   */
  const shownNet = useMemo(() => netOf(filtered), [filtered]);

  const hasAny = transactions.length > 0;
  const isFiltering = search.trim().length > 0 || type !== 'all';

  function clearFilters() {
    setSearch('');
    setType('all');
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenGround />
      {/*
        Search and filter on the splash gradient, so the controls that shape
        the list read as the head of the page rather than as two loose inputs
        floating above it.
      */}
      <View style={{ padding: theme.spacing.base, paddingBottom: 0 }}>
        <HeroSurface style={{ borderRadius: theme.radius.xl }} padded={false}>
          <View style={{ padding: theme.spacing.base, gap: theme.spacing.md }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.sm,
                height: theme.control.inputHeight,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radius.pill,
                backgroundColor: heroInk.frost,
                borderWidth: theme.borderWidth.hairline,
                borderColor: heroInk.frostBorder,
              }}
            >
              <MaterialCommunityIcons name="magnify" size={20} color={heroInk.secondary} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search description or note"
                placeholderTextColor={heroInk.secondary}
                selectionColor={heroInk.accent}
                accessibilityLabel="Search transactions"
                testID="search"
                style={{ flex: 1, color: heroInk.primary, ...theme.text.body }}
              />
              {search ? (
                <Pressable
                  onPress={() => setSearch('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={10}
                >
                  <MaterialCommunityIcons name="close-circle" size={18} color={heroInk.secondary} />
                </Pressable>
              ) : null}
            </View>
            <SegmentedControl onHero segments={FILTERS} value={type} onChange={setType} testIDPrefix="filter" />

            {/*
              A result bar, so a filtered view states its own scope. Without it
              the screen looked identical whether 4 of 400 rows were showing or
              all 400.
            */}
            {hasAny && filtered.length > 0 ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: theme.spacing.sm,
                }}
              >
                <AppText variant="caption" style={{ color: heroInk.secondary }} testID="result-count">
                  {filtered.length} record{filtered.length === 1 ? '' : 's'}
                  {isFiltering ? ' shown' : ''}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                  {shownNet !== 0 ? (
                    <Money
                      minor={shownNet}
                      variant="amountCaption"
                      tone="inherit"
                      signed
                      style={{ color: shownNet < 0 ? theme.colors.expenseGraphic : heroInk.accent }}
                    />
                  ) : null}
                  {isFiltering ? (
                    <Pressable
                      onPress={clearFilters}
                      accessibilityRole="button"
                      accessibilityLabel="Clear filters"
                      testID="clear-filters"
                      style={{
                        minHeight: theme.hitTarget.min,
                        minWidth: theme.hitTarget.min,
                        alignItems: 'flex-end',
                        justifyContent: 'center',
                      }}
                    >
                      <AppText variant="caption" style={{ color: heroInk.primary }}>Clear</AppText>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}
          </View>
        </HeroSurface>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.base,
          paddingBottom: insets.bottom + theme.control.floatingClearance,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          <View style={{ flex: 1, justifyContent: 'center', paddingVertical: theme.spacing.xl }}>
            {hasAny ? (
              <EmptyState
                icon="receipt-text-outline"
                tone="attention"
                title="Nothing matches"
                body={
                  search.trim()
                    ? `No record mentions “${search.trim()}” in this filter.`
                    : 'No record of this kind has been added yet.'
                }
                actionLabel="Clear filters"
                onAction={clearFilters}
                secondaryActionLabel="Add a record"
                onSecondaryAction={() => setAddOpen(true)}
              />
            ) : (
              <EmptyState
                icon="receipt-text-outline"
                title="No activity yet"
                body="Everything you record shows up here, newest first."
                hints={[
                  'Days are grouped with their own in-and-out total.',
                  'Search looks inside descriptions and notes.',
                  'Transfers between your accounts are listed but never counted as income or spending.',
                ]}
                actionLabel="Add your first record"
                onAction={() => setAddOpen(true)}
              />
            )}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingTop: theme.spacing.lg,
              paddingBottom: theme.spacing.sm,
            }}
          >
            <AppText variant="micro" tone="secondary">
              {section.title.toUpperCase()}
            </AppText>
            {section.net !== 0 ? (
              <Money
                minor={section.net}
                variant="amountCaption"
                tone={section.net < 0 ? 'expense' : 'income'}
                signed
              />
            ) : null}
          </View>
        )}
        /*
          Each day's rows read as ONE card: the first and last row carry the
          radius and the rows between are divided by a hairline. A SectionList
          cannot wrap its items in a container, so the card is assembled from
          the rows themselves.
        */
        renderItem={({ item, index, section }) => {
          const first = index === 0;
          const last = index === section.data.length - 1;
          return (
            <View
              style={{
                backgroundColor: theme.colors.surface,
                borderLeftWidth: theme.borderWidth.hairline,
                borderRightWidth: theme.borderWidth.hairline,
                borderTopWidth: first ? theme.borderWidth.hairline : 0,
                borderBottomWidth: last ? theme.borderWidth.hairline : 0,
                borderColor: theme.colors.border,
                borderTopLeftRadius: first ? theme.radius.lg : 0,
                borderTopRightRadius: first ? theme.radius.lg : 0,
                borderBottomLeftRadius: last ? theme.radius.lg : 0,
                borderBottomRightRadius: last ? theme.radius.lg : 0,
                overflow: 'hidden',
              }}
            >
              {first ? null : (
                <View
                  style={{
                    height: 1,
                    marginLeft: ICON_ROW_INSET,
                    backgroundColor: theme.colors.border,
                  }}
                />
              )}
              <TransactionRow
                row={item}
                categoryName={item.category_id ? names.cat.get(item.category_id)?.name : undefined}
                categoryIcon={item.category_id ? names.cat.get(item.category_id)?.icon : undefined}
                categoryColor={item.category_id ? names.cat.get(item.category_id)?.color : undefined}
                accountName={names.acc.get(item.account_id)}
                counterAccountName={
                  item.counter_account_id ? names.acc.get(item.counter_account_id) : undefined
                }
                onPress={() =>
                  router.push({ pathname: '/transaction/[id]', params: { id: item.id } })
                }
              />
            </View>
          );
        }}
      />

      {/*
        This screen had a "+ Add" pill of its own, which sat directly on top of
        the global round Add button the tab layout already draws — two
        overlapping controls doing the same thing, visible on device. The tab
        layout's button is the single primary action, so the local one is gone.
        The sheet stays: the empty states below still open it.
      */}
      <AddRecordSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </View>
  );
}
