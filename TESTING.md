# Daily Mint — Testing

```bash
npm run verify          # typecheck, lint, contrast, security, a11y, tests
npm run bench           # query performance at 1k / 10k / 50k transactions
npm test                # jest only
```

## What is actually verified

| Layer | State |
|---|---|
| Financial calculations | Unit tests, 90% coverage enforced on `src/services/finance/` |
| Database schema, constraints, triggers | Tested against real SQLite via `node:sqlite` |
| Migrations, incl. v1 → v2 upgrade with data | Tested |
| Backup, validation, atomic restore | Tested, incl. 10 failure paths |
| Brief §7 financial edge cases | Tested explicitly, 26 cases |
| Static security claims | 10 automated checks |
| Static accessibility rules | 9 automated checks |
| Every screen draws, light and dark | `tests/screens/everyScreen.test.tsx`, over a real database |
| Main flows, from tap to stored row | `tests/screens/`: add, edit, transfer, delete, goals, loans, backup |
| Leaving screens, unsaved changes | Against the real router |
| **SQLCipher, notification delivery, sharing** | **Only on a phone, by hand** |
| **E2E flows** | **Written, never executed** |
| **Device performance, TalkBack, real hardware** | **Never measured** |

## Why the database tests are real

`SqlDriver` (`src/database/types.ts`) is the seam. Production runs on
`expo-sqlite` with SQLCipher; tests run **the same SQL** on Node's built-in
`node:sqlite`. Schema, CHECK constraints, triggers, foreign keys and
repositories are exercised unmocked, on a machine with no device.

> `PRAGMA foreign_keys` is **OFF by default** in SQLite and must be set per
> connection. Without it every `ON DELETE RESTRICT` is silently inert.

## The assertions that matter most

- **Total wealth is unchanged by any sequence of transfers** — 300 random
  transfers across three accounts. One assertion catching nearly every possible
  transfer bug.
- **A bad backup never damages existing data** — ten malformed, truncated,
  newer-version and internally-inconsistent files, each asserting the ledger is
  untouched. One uses duplicate ids to pass validation and fail *mid-restore*,
  which is what actually exercises the rollback.
- **An earmark goal moves no money** — contributing leaves total wealth
  identical and creates zero transactions.
- **A linked goal ignores contribution rows entirely** — even a planted stray
  row cannot be added to the account balance.
- **A recurring rule cannot fire twice** for the same due date.

## Performance

Measured, not estimated. `npm run bench`, desktop CPU, in-memory SQLite — the
figures are **relative**, not device numbers.

| Transactions | Bulk insert | Load all | Month (indexed) | Account | Search | Balances |
|---|---|---|---|---|---|---|
| 1,000 | 23 ms | 5.6 ms | 0.1 ms | 1.0 ms | 0.3 ms | 0.9 ms |
| 10,000 | 199 ms | 42 ms | 0.1 ms | 5.3 ms | 1.8 ms | 8.3 ms |
| 50,000 | 1,086 ms | 225 ms | **0.2 ms** | 11 ms | 9.7 ms | 40 ms |

**Indexes work.** The month query stays flat at 0.2 ms from 1k to 50k rows.

### Known finding: whole-ledger loading

`useLedger` reads the entire ledger once on every mutation (it used to be
twice). At 50k transactions that
is ~225 ms to load plus ~40 ms to derive balances — on a *desktop*. A mid-range
Android device would plausibly be several times slower, on every save.

Context: 50k transactions is roughly fourteen years at ten per day, so most
users will never approach it. Below ~10k the cost is ~50 ms and unnoticeable.

**Recommended fix, if device profiling confirms it:** windowed queries behind
the existing `LedgerSnapshot` interface — *not* a cached balance column, which
reintroduces exactly the silent-drift bug the derived design avoids.

This is deliberately left unfixed: the right threshold needs a real device
measurement, and optimising against a desktop number would be guessing.

## Audits

`npm run audit:security` — 10 checks, each verifying a claim made in the docs:
no network calls, no analytics, no interpolated SQL, no hardcoded secrets, key
never logged, key never in a backup, no INTERNET permission, encryption verified
at runtime, CSV injection guarded, no amounts in notifications.

`npm run audit:a11y` — 9 checks: roles on pressables, 44dp+ targets, progress
values, status stated in words, decorative glyphs hidden, labelled inputs,
capped Dynamic Type, spoken amounts, chart summaries.

Both were verified to **fail** when a real violation is planted, so they are not
rubber stamps.

## Limitations, stated plainly

- Benchmarks are desktop in-memory, not device on-disk. SQLCipher adds
  per-page encryption cost that is **not** reflected here at all.
- The accessibility audit is static. TalkBack has never run.
- E2E flows have never executed.
- Screen tests draw in Node, not on a phone: fonts, keyboard and gestures are
  not covered.
