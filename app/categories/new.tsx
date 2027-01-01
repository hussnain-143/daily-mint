import { useState } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { CategoryEditor, type CategoryDraft } from '@/components/ui/CategoryEditor';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { useToast } from '@/components/ui/Toast';
import { categoriesRepo, DuplicateCategoryError } from '@/database/repositories/categories';
import type { CategoryKind } from '@/domain/transaction';

export default function NewCategoryScreen() {
  const router = useRouter();
  const toast = useToast();
  const db = useDatabase();
  const { refresh } = useLedger();
  const params = useLocalSearchParams<{ kind?: string }>();

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function submit(draft: CategoryDraft, release: () => void) {
    if (saving) return; // a double tap must not create two categories
    setSaving(true);
    setError(null);
    try {
      categoriesRepo.create(db, { ...draft, isSystem: false, sortOrder: 999 });
      refresh();
      toast('Category created');
      release();
      router.back();
    } catch (e) {
      setError(
        e instanceof DuplicateCategoryError
          ? e.message
          : e instanceof Error
            ? e.message
            : 'Could not save that category.'
      );
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      <CategoryEditor
        initial={{
          name: '',
          kind: (params.kind === 'income' ? 'income' : 'expense') as CategoryKind,
          icon: 'other',
          color: 'slate',
        }}
        submitLabel="Create category"
        error={error}
        saving={saving}
        onSubmit={submit}
      />
    </Screen>
  );
}
