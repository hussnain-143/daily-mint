# Daily Mint — Database Schema

SQLite, encrypted with SQLCipher. Schema version **12**.
Source of truth: `src/database/migrations/`.

## Tables

| Table | Purpose |
|---|---|
| `schema_migrations` | Applied migration versions |
| `preferences` | Single row (`CHECK id = 1`) |
| `accounts` | Cash, bank, wallet, other |
| `categories` | Income and expense categories |
| `transactions` | **The single ledger** |
| `budgets` / `budget_categories` | Period limits, per category |
| `savings_goals` / `goal_contributions` | Goals and earmarks |
| `recurring_rules` / `recurring_occurrences` | Templates and idempotency |
| `attachments` | Receipts |
| `loans` | Money lent or borrowed; its movements are transactions |
| `transaction_budgets` | Which budgets an expense counts towards |
| `restore_snapshot` | What was here before the last restore, for 30 days |

## The decisions that matter

### One ledger, not two

A transfer is **one row** in `transactions` carrying `account_id` (source) and
`counter_account_id` (destination). The brief proposed a separate `transfers`
table; that splits the ledger, forcing every history query, balance and report
to UNION two shapes and keep both correct forever.

```
balance(A) = opening_balance(A)
           + Σ income   where account_id = A
           − Σ expense  where account_id = A
           + Σ refund   where account_id = A
           + Σ transfer where counter_account_id = A
           − Σ transfer where account_id = A
```

### Amounts are positive integers in minor units

Direction comes from `type`, never from a sign, so a sign error cannot invert a
figure. `CHECK (amount > 0)`.

### `occurred_on` is a calendar date, not a timestamp

`'YYYY-MM-DD'`, GLOB-validated. A transaction's date is a calendar fact. Storing
an instant means the same transaction falls in different months depending on the
device timezone — a user who travels would watch their monthly totals change.

### Constraints the UI cannot bypass

These are enforced by the **database**, so they hold even if a caller is wrong:

| Rule | Mechanism |
|---|---|
| A transfer needs a *different* destination account | `CHECK` |
| Transfers carry no category | `CHECK` |
| Income and expenses require a category | `CHECK` |
| Only refunds may link to an original transaction | `CHECK` |
| Amounts are positive | `CHECK` |
| Dates are well-formed | `CHECK ... GLOB` |
| Accounts/categories in use cannot be deleted | `ON DELETE RESTRICT` |
| Financial month start day exists in every month | `CHECK BETWEEN 1 AND 28` |
| Only one preferences row | `CHECK (id = 1)` |

### The savings-goal double-counting guard

A goal uses **exactly one** model:

- `linked_account_id` **set** → progress is *derived* from that account's balance
- `linked_account_id` **null** → progress is the sum of `goal_contributions` (an earmark)

Doing both counts the same money twice. Two triggers make it impossible:
`trg_contribution_requires_earmark_goal` blocks a contribution on a linked goal,
and `trg_link_requires_no_contributions` blocks linking a goal that already has
contributions. Both directions are tested.

### Recurring duplicates are structurally impossible

`recurring_occurrences` has `PRIMARY KEY (rule_id, due_on)`. A second occurrence
for the same rule and due date cannot be inserted — even if the user taps
confirm twice or the app restarts mid-write.

## Migration 002 — repeating budgets

001 gave budgets a fixed `[period_start, period_end]`. Correct for a one-off
budget, wrong for the common case: a monthly budget set once. Every category
limit would have to be re-entered each month, and a user who forgot would
silently have **no budget at all**.

`repeat_monthly` turns the stored period into an **anchor** — the budget applies
to every financial period from `period_start` onward. Existing rows default to
`0`, so anything created under 001 keeps its exact meaning. The migration is
additive and cannot lose data; a test applies 001 alone, seeds a real budget
row, then migrates and asserts the row survives with the new column defaulted.

### Rollover

Optional, and only meaningful on a repeating budget. Unspent budget accumulates
from the anchor period forward, so three months of underspending shows three
months of headroom. **Overspending carries forward as a negative** — otherwise a
budget would quietly reset itself each month and never register the overspend.
Lookback is capped at 60 periods so a stale anchor cannot loop.

## Migration 010 — choosing budgets

`transaction_budgets` lists the budgets an expense counts towards, and
`transactions.budget_scope` says whether that list applies. `0` means every
budget covering the date, which is what all earlier rows keep. The flag exists
because deleting a budget removes its rows here: without it, an expense left
with none would start counting towards every other budget.

## Migration 011 — loans

`loans` holds who, which way and when it is due. The money itself is ordinary
`transactions` rows with a `loan_id`, so balances, history and exports include
them with no special case. Like corrections, they are kept out of reports and
budgets. What is owed is derived from those rows, never stored. Deleting a loan
cascades to its rows, and `transactionsRepo` refuses to edit or delete one
directly.

## Indexes

`occurred_on` · `(account_id, occurred_on)` · `(counter_account_id, occurred_on)`
· `(category_id, occurred_on)` · `(type, occurred_on)` · `refund_of_id` ·
`(goal_id, occurred_on)` · `transaction_id` on attachments.

## Encryption

SQLCipher via `expo-sqlite`'s `useSQLCipher` config plugin. Key is 32 random
bytes in `expo-secure-store`, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`.

`SQLiteOpenOptions` exposes **no** `encryptionKey` option, so the key is applied
as `PRAGMA key` — the first statement after opening, before any other SQL.
PRAGMA values cannot be bound, so the key is interpolated; it is validated as
64 hex characters first, which is what makes that safe. `assertEncrypted()` then
reads `PRAGMA cipher_version` and **refuses to proceed** if it is empty, so a
misconfigured build cannot silently write plaintext while the app claims
otherwise.

A database file that exists without its key raises `DatabaseKeyMissingError`.
The app must offer restore-from-backup — never generate a fresh key, which would
bury real records under an empty database.

## Testing

Migrations, constraints, triggers and repositories run against **Node's built-in
`node:sqlite`** through the `SqlDriver` interface — the same SQL, unmocked, on a
machine with no device or emulator. `tests/database/nodeDriver.ts`.

> `PRAGMA foreign_keys` is **OFF by default** in SQLite and must be set per
> connection. Without it every `ON DELETE RESTRICT` is silently inert — both the
> app connection and the test driver set it explicitly.
