/**
 * 006 — balance adjustments.
 *
 * A user who finds their Daily Mint balance disagreeing with the cash in their
 * pocket needs a way to say so. The tempting fix — letting them overwrite the
 * balance — is the one thing a ledger must never allow: the balance is DERIVED
 * from the transactions, so an overwrite would either be discarded on the next
 * recalculation or require a stored balance that silently drifts.
 *
 * So a correction is itself a transaction, and the ledger stays the only
 * source of truth. It is marked `is_adjustment` because it is NOT ordinary
 * income or spending: the user did not earn or spend that money, they are
 * reconciling a gap. Reports and cash-flow therefore exclude adjustments,
 * while balances include them (an adjustment is stored as an `income` or
 * `expense` row, so `entryDelta` already moves the balance the right way with
 * no special case).
 *
 * `is_adjustment` is a new column with DEFAULT 0, so every transaction already
 * on a device keeps its exact present meaning. No existing figure moves.
 *
 * The two system categories an adjustment is filed under are seeded by
 * `categoriesRepo.seedDefaults()` rather than here — that seed is idempotent
 * and runs on every launch, so it reaches existing installs too.
 */
import type { Migration } from './index';

export const migration006: Migration = {
  version: 6,
  name: 'balance_adjustments',
  up: `
ALTER TABLE transactions
  ADD COLUMN is_adjustment INTEGER NOT NULL DEFAULT 0
  CHECK (is_adjustment IN (0, 1));

-- Adjustments are filtered out of every report, so the filter should not
-- require a table scan once a ledger grows.
CREATE INDEX idx_tx_adjustment ON transactions (is_adjustment, occurred_on);
`,
};
