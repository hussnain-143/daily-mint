import { useDeferredValue, useMemo, useState } from 'react';
import { View, SectionList, TextInput, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { AddRecordSheet } from '@/components/ui/AddRecordSheet';
import { SectionHeader } from '@/components/ui/SectionHeader';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { useLedger } from '@/hooks/useLedger';
import { groupByDay, applyFilter, netOf, newestFirst } from '@/services/finance/ledger';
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
  // Archived categories too: history keeps the name it was recorded under.
  const { transactions, accounts, allCategories: categories } = useLedger();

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
    () => groupByDay(newestFirst(filtered)).map((g) => ({ ...g, title: g.heading, data: g.rows })),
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
      <View style={{ paddingHorizontal: theme.spacing.base, gap: theme.spacing.md }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.sm,
            height: theme.control.inputHeight,
            paddingLeft: theme.spacing.base,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.surface,
          }}
        >
          <MaterialCommunityIcons name="magnify" size={22} color={theme.colors.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search description or note"
            placeholderTextColor={theme.colors.textSecondary}
            selectionColor={theme.colors.accent}
            accessibilityLabel="Search transactions"
            testID="search"
            style={{ flex: 1, height: '100%', color: theme.colors.textPrimary, ...theme.text.body }}
          />
          {search ? (
            <Pressable
              onPress={() => setSearch('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              style={{ width: theme.hitTarget.min, height: theme.hitTarget.min, alignItems: 'center', justifyContent: 'center' }}
            >
              <MaterialCommunityIcons name="close-circle" size={20} color={theme.colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
        <SegmentedControl segments={FILTERS} value={type} onChange={setType} testIDPrefix="filter" />

        {/* What the list below adds up to, and how much of it is showing. */}
        {hasAny && filtered.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: theme.hitTarget.min }}>
            <AppText variant="label" tone="secondary" style={{ flex: 1 }} testID="result-count">
              {filtered.length} record{filtered.length === 1 ? '' : 's'}
              {isFiltering ? ' shown' : ''}
            </AppText>
            {isFiltering ? (
              <Pressable
                onPress={clearFilters}
                accessibilityRole="button"
                accessibilityLabel="Clear filters"
                testID="clear-filters"
                hitSlop={8}
                style={{ minHeight: theme.hitTarget.min, paddingHorizontal: theme.spacing.sm, justifyContent: 'center' }}
              >
                <AppText variant="label" tone="brand">Clear</AppText>
              </Pressable>
            ) : null}
            {shownNet !== 0 ? (
              <Money minor={shownNet} variant="amountRow" tone={shownNet < 0 ? 'neutral' : 'income'} signed />
            ) : null}
          </View>
        ) : null}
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
          <SectionHeader
            inList
            title={section.title}
            trailing={
              section.net !== 0 ? (
                <Money
                  minor={section.net}
                  variant="amountCaption"
                  tone={section.net < 0 ? 'transfer' : 'income'}
                  signed
                />
              ) : null
            }
          />
        )}
        renderItem={({ item }) => (
          <TransactionRow
            flush
            row={item}
            categoryName={item.category_id ? names.cat.get(item.category_id)?.name : undefined}
            categoryIcon={item.category_id ? names.cat.get(item.category_id)?.icon : undefined}
            categoryColor={item.category_id ? names.cat.get(item.category_id)?.color : undefined}
            accountName={names.acc.get(item.account_id)}
            counterAccountName={item.counter_account_id ? names.acc.get(item.counter_account_id) : undefined}
            onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: item.id } })}
          />
        )}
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
