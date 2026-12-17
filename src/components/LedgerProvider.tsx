import type { ReactNode } from 'react';
import { LedgerContext, useLedgerData } from '@/hooks/useLedger';

export function LedgerProvider({ children }: { children: ReactNode }) {
  const value = useLedgerData();
  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}
