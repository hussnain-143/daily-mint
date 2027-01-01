import { useState } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { CategoryEditor, type CategoryDraft } from '@/components/ui/CategoryEditor';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { useToast } from '@/components/ui/Toast';
import { categoriesRepo, DuplicateCategoryError } from '@/database/repositories/categories';
import type { CategoryIconKey, CategoryColorKey } from '@/domain/categoryIcons';

export default function EditCategoryScreen() {
  const router = useRouter();
  const toast = useToast();
  const db = useDatabase();
  const { allCategories, refresh } = useLedger();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // From the ledger snapshot, not a query per render.
  const category = id ? allCategories.find((c) => c.id === id) : undefined;

  if (!category) {
    return (
      <Screen>
        <Card>
          <EmptyState
            icon="shape-outline"
            title="Category not found"
            body="It may have been removed."
            actionLabel="Go back"
            onAction={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  function submit(draft: CategoryDraft, release: () => void) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      // The edit applies everywhere at once, because every screen reads the
      // category from the same ledger snapshot rather than keeping a copy.
      categoriesRepo.update(db, category!.id, {
        name: draft.name,
        icon: draft.icon,
        color: draft.color,
      });
      refresh();
      toast('Category updated');
      release();
      router.back();
    } catch (e) {
      setError(
        e instanceof DuplicateCategoryError ? e.message
        : e instanceof Error ? e.message
        : 'Could not save that category.'
      );
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      <CategoryEditor
        initial={{
          name: category.name,
          kind: category.kind,
          icon: (category.icon ?? 'other') as CategoryIconKey,
          color: (category.color ?? 'slate') as CategoryColorKey,
        }}
        lockKind
        submitLabel="Save changes"
        error={error}
        saving={saving}
        onSubmit={submit}
      />
    </Screen>
  );
}
