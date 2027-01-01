import { useCallback, useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ListCard, ICON_ROW_INSET } from '@/components/ui/ListCard';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useTheme } from '@/theme/ThemeProvider';
import { useToast } from '@/components/ui/Toast';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { categoriesRepo } from '@/database/repositories/categories';
import { categoryUsage } from '@/services/finance/ledger';
import { isReservedCategory, type CategoryKind } from '@/domain/transaction';
import type { CategoryRow } from '@/database/repositories/categories';

const KINDS = [
  { value: 'expense' as const, label: 'Expenses' },
  { value: 'income' as const, label: 'Income' },
];

/**
 * Declared at module scope, NOT inside the screen.
 *
 * A component created during render is a new type on every pass, so React
 * unmounts and remounts its whole subtree each time. Here that also meant the
 * row's database query re-ran on every keystroke elsewhere on the screen.
 */
function CategoryRowView({
  category,
  used,
  isArchived,
  onEdit,
  onRestore,
  onRemove,
}: {
  category: CategoryRow;
  used: number;
  isArchived: boolean;
  onEdit: () => void;
  onRestore: () => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  // A built-in one would be re-created on the next launch if it were deleted.
  const archives = used > 0 || category.is_system === 1;
  const usage = used === 0 ? 'Not used yet' : `${used} transaction${used === 1 ? '' : 's'}`;
  /*
   * The WHOLE row opens the editor, with a chevron saying so. A separate
   * "Edit" text button beside an "✕" put two controls of different shapes in
   * the trailing slot of every row; on device the eye read the pair as noise
   * and the destructive one was a typographic glyph with no affordance.
   */
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        onPress={isArchived ? onRestore : onEdit}
        accessibilityRole="button"
        accessibilityLabel={`${category.name}, ${usage}${isArchived ? ', archived' : ''}`}
        accessibilityHint={isArchived ? 'Restores this category' : 'Opens the editor'}
        testID={isArchived ? `restore-${category.id}` : `edit-${category.id}`}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
          minHeight: theme.control.rowMinHeight,
          paddingLeft: theme.spacing.base,
          paddingVertical: theme.spacing.sm,
          backgroundColor: pressed ? theme.colors.surfacePressed : 'transparent',
        })}
      >
        <CategoryIcon icon={category.icon} color={category.color} muted={isArchived} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="bodyStrong" numberOfLines={1}>{category.name}</AppText>
          <AppText variant="caption" tone="secondary">
            {usage}
            {isArchived ? ' · archived' : ''}
          </AppText>
        </View>
        {isArchived ? (
          <View
            style={{
              paddingHorizontal: theme.spacing.md,
              paddingVertical: 6,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.brandSubtle,
            }}
          >
            <AppText variant="label" tone="brand">Restore</AppText>
          </View>
        ) : (
          <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.textSecondary} />
        )}
      </Pressable>

      {isArchived ? (
        <View style={{ width: theme.spacing.base }} />
      ) : (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={archives ? `Archive ${category.name}` : `Delete ${category.name}`}
          testID={`remove-${category.id}`}
          hitSlop={4}
          style={({ pressed }) => ({
            width: theme.hitTarget.min,
            height: theme.hitTarget.min,
            marginRight: theme.spacing.xs,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: theme.radius.pill,
            backgroundColor: pressed ? theme.colors.surfacePressed : 'transparent',
          })}
        >
          {/* The verb is in the glyph: a box for archive, a bin for delete.
              A bare ✕ said neither. */}
          <MaterialCommunityIcons
            name={archives ? 'archive-arrow-down-outline' : 'trash-can-outline'}
            size={20}
            color={theme.colors.textSecondary}
          />
        </Pressable>
      )}
    </View>
  );
}

export default function CategoriesScreen() {
  const toast = useToast();
  const theme = useTheme();
  const confirm = useConfirm();
  const router = useRouter();
  const db = useDatabase();
  const { allCategories, transactions, refresh } = useLedger();

  const [kind, setKind] = useState<CategoryKind>('expense');
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // From the shared ledger snapshot, so an edit made anywhere shows up here
  // immediately and this screen cannot disagree with the rest of the app.
  // Balance corrections and loans are filed by the app and never offered in a picker, so
  // there is nothing here for the user to manage.
  const all = useMemo(
    () => allCategories.filter((c) => c.kind === kind && !isReservedCategory(c.id)),
    [allCategories, kind]
  );
  const active = all.filter((c) => !c.archived_at);
  const archived = all.filter((c) => c.archived_at);

  /**
   * Counted once from the snapshot rather than with one query per row. The
   * previous version called `usageCount` twice per row inside render, so a
   * 27-category list issued 54 queries on every single re-render.
   */
  const usage = useMemo(() => categoryUsage(transactions), [transactions]);

  const confirmArchive = useCallback(
    (id: string, name: string, used: number) => {
      void (async () => {
        const agreed = await confirm({
          title: `Archive "${name}"?`,
          message:
            used > 0
              ? `It is used by ${used} transaction${used === 1 ? '' : 's'}. Those stay exactly as they are — the category just stops appearing when you add something new.`
              : 'It will stop appearing when you add a transaction. You can restore it any time.',
          confirmLabel: 'Archive',
        });
        if (!agreed) return;
        categoriesRepo.archive(db, id);
        refresh();
        setShowArchived(true);
      })();
    },
    [db, refresh, confirm]
  );

  const confirmDelete = useCallback(
    (id: string, name: string) => {
      // Re-read from the database at the moment of the action: the snapshot is
      // for display, but refusing a destructive delete must use live truth.
      const used = categoriesRepo.usageCount(db, id);
      if (used > 0) {
        setError(
          `"${name}" is used by ${used} transaction${used === 1 ? '' : 's'}. Archive it instead so your history stays intact.`
        );
        return;
      }
      void (async () => {
        const agreed = await confirm({
          title: `Delete "${name}"?`,
          message: 'Nothing uses it, so this is safe. It cannot be undone.',
          confirmLabel: 'Delete',
          destructive: true,
        });
        if (!agreed) return;
        try {
          categoriesRepo.remove(db, id);
          refresh();
          setError(null);
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Could not delete that category.');
        }
      })();
    },
    [db, refresh, confirm]
  );

  const rowFor = (c: CategoryRow, isArchived: boolean) => {
    const used = usage.get(c.id) ?? 0;
    return (
      <CategoryRowView
        key={c.id}
        category={c}
        used={used}
        isArchived={isArchived}
        onEdit={() => router.push({ pathname: '/categories/[id]', params: { id: c.id } })}
        onRestore={() => {
          try {
            categoriesRepo.restore(db, c.id);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not restore the category.');
            return;
          }
          refresh();
          toast(`${c.name} restored`);
        }}
        onRemove={() =>
          used > 0 || c.is_system === 1
            ? confirmArchive(c.id, c.name, used)
            : confirmDelete(c.id, c.name)
        }
      />
    );
  };

  return (
    <Screen scroll>
      <SegmentedControl segments={KINDS} value={kind} onChange={setKind} testIDPrefix="kind" />

      {error ? (
        <Card style={{ borderColor: theme.colors.error }}>
          <AppText variant="label" tone="error" testID="category-error">{error}</AppText>
        </Card>
      ) : null}

      {/*
        An empty group is reachable: archive every expense category and this
        screen used to render a card containing nothing but its own heading.
      */}
      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon="shape-outline"
            tone={archived.length > 0 ? 'attention' : 'neutral'}
            title={
              archived.length > 0
                ? `No active ${kind} categories`
                : `No ${kind} categories yet`
            }
            body={
              archived.length > 0
                ? `All ${archived.length} of your ${kind} categories are archived, so none will be offered when you add a record.`
                : `A category is how spending gets grouped in your reports. Create one to start.`
            }
            actionLabel="Create a category"
            onAction={() => router.push({ pathname: '/categories/new', params: { kind } })}
            {...(archived.length > 0
              ? {
                  secondaryActionLabel: showArchived ? 'Hide archived' : 'Show archived',
                  onSecondaryAction: () => setShowArchived((v) => !v),
                }
              : {})}
          />
        </Card>
      ) : (
        <>
          <SectionHeader
            title={kind === 'expense' ? 'Expense categories' : 'Income categories'}
            count={active.length}
            actionLabel="New"
            actionIcon="plus"
            onAction={() => router.push({ pathname: '/categories/new', params: { kind } })}
            testID="create-category"
          />
          <ListCard inset={ICON_ROW_INSET}>{active.map((c) => rowFor(c, false))}</ListCard>
        </>
      )}

      {archived.length > 0 ? (
        <>
          <Button
            label={showArchived ? 'Hide archived' : `Show archived (${archived.length})`}
            intent="ghost"
            block
            onPress={() => setShowArchived((v) => !v)}
            testID="toggle-archived"
          />
          {showArchived ? (
            <>
              <SectionHeader title="Archived" count={archived.length} />
              <ListCard inset={ICON_ROW_INSET}>
                {archived.map((c) => rowFor(c, true))}
              </ListCard>
            </>
          ) : null}
        </>
      ) : null}

      <AppText variant="caption" tone="secondary">
        A built-in category, or one used by past transactions, can be archived
        but never deleted, so your history always adds up.
      </AppText>
    </Screen>
  );
}
