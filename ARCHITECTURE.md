# Daily Mint — Architecture

## Layers

```
app/                      Expo Router screens (presentation)
  └─ src/features/        screen logic, hooks
       └─ src/services/   ALL financial calculation
            └─ src/database/repositories/   ALL SQL
                 └─ src/database/connection  single owner
```

Each layer may only reach the one below it.

### The boundaries are enforced, not documented

"UI must not execute raw SQL" is worth nothing as prose — developers forget and
reviewers miss it. `eslint.config.js` encodes it:

| Rule | Effect |
|---|---|
| `app/**`, `src/components/**`, `src/features/**` may not import `expo-sqlite` or `database/connection` | Screens cannot open or query the database |
| `src/database/repositories/**` may not import `services/finance/*` | Repositories return rows; they never compute figures |
| No hex literal outside `src/theme/palette.ts` | One source of truth for colour |

All three fail `npm run lint`, which `npm run verify` gates on.

## Financial rules

**Money is an integer in minor units, everywhere.** Paisa, cents — never a
float, in the database, in memory or in props. Floats cannot represent 0.1
exactly and the error compounds across a ledger.

`src/services/finance/money.ts` is the single boundary where a minor-unit
integer becomes a human string. `assertSafeMinor` rejects non-integers and
anything beyond `MAX_SAFE_INTEGER / 1000`, so an out-of-range amount fails
loudly rather than silently losing precision.

**`<Money>` is the only sanctioned way to render an amount.** It guarantees
tabular figures, consistent formatting and a correct screen-reader announcement
("1,284,500 rupees", not a stream of digits). A one-off `<Text>{amount}</Text>`
would silently lose all three — a component test asserts the tabular rule.

**Transfers are neutral.** `colors.transfer` is grey. Money moving between the
user's own accounts is neither income nor expense; colouring it as either would
misrepresent the user's finances. Asserted by test.

**Balances are derived, never stored.** A cached balance column that drifts from
the ledger is the classic finance-app bug, and the drift is silent.

## State

`zustand` holds **preferences and ephemeral UI state only**. Financial data
never enters a store — SQLite is the single source of truth, and a store holding
balances would be a second source that can disagree with it.

## Theming

`palette.ts` (raw values) → `colors.ts` (semantic tokens) → components.

`ColorTokens` is one shared interface, so a token added to one scheme fails to
compile until it exists in the other. The two themes cannot drift apart.

`npm run check:contrast` parses the real token files and asserts 40 WCAG
pairings, exiting non-zero on failure.

## Error handling

`ErrorBoundary` catches render errors so a crash never shows a blank screen. It
deliberately reports **nowhere** — Daily Mint ships no crash reporter and no
analytics, so an error whose message may contain financial data must not leave
the device. It uses the raw theme rather than `useTheme()` so it still renders
when the provider itself is what failed.

## Testing the database without a device

The `SqlDriver` interface (`src/database/types.ts`) is the seam. Production runs
on `expo-sqlite` with SQLCipher; tests run the **same SQL** on Node's built-in
`node:sqlite`. Schema, migrations, CHECK constraints, triggers and repositories
are therefore exercised for real in CI — nothing is mocked — on a machine with
no device and no emulator.

What this does **not** cover: SQLCipher itself, the Keychain/Keystore key, and
`PRAGMA cipher_version`. Those need a real build.

## Platform

Android-first. iOS is configured and buildable through EAS but cannot be
compiled or simulated on the current development machine (macOS 12.7.6, no
Xcode). Every native build is a cloud round-trip, which is why the Phase 2 exit
gate is a working dev build rather than a Phase 7 discovery.

## Savings goals use exactly one model

A goal is either an **earmark** (`linked_account_id` null — progress is the sum
of `goal_contributions`; no account balance moves, because the money is already
somewhere) or **linked** (progress IS that account's balance; "contributing"
means transferring in, which the ledger already records).

Running both counts the same rupee twice. Three layers prevent it:

1. Database triggers reject a contribution on a linked goal, and reject linking
   an account to a goal that already has contributions (migration 001).
2. `savedTowards()` consults contributions **only** for an earmark goal, so even
   a stray row could not be added to an account balance.
3. The UI shows a linked goal *why* it has no contribution box, rather than
   offering one the database will refuse.

All three are tested, in both directions.

## Charts are hand-built

`src/components/charts/` uses `react-native-svg` directly rather than a chart
library — roughly 80 lines per chart, fully themed, honest about empty data, and
carrying real `accessibilityLabel` summaries. A library would be a large native
dependency configured around its own defaults.

The y-axis **always starts at zero**. A truncated axis exaggerates differences,
which in a finance app is a misleading chart, not a styling choice.

## Backup and restore

The highest-consequence code in the app: a bad restore destroys a user's entire
financial history, and there is no server copy.

- A backup file is **untrusted input**, even one this app wrote. It is fully
  validated — structure, version, and referential integrity — before anything
  is touched.
- A file from a newer schema version is **refused**, not partially understood.
- Restore takes a **recovery snapshot of the current data first**, then clears
  and reloads inside one transaction. Any failure rolls back and leaves the
  user's data exactly as it was. Nine tests assert precisely that.
- The encryption key is **never** in a backup. A backup carrying its own key
  would make encrypting the database pointless.

## The PIN is a gate, not encryption

Stated here and in the UI. The database key is 32 random bytes in secure
storage, independent of the PIN, so forgetting the PIN never makes financial
data unrecoverable. Deriving the database key from a 4-digit PIN would be
stronger against device theft but would mean a forgotten PIN = permanently lost
records — the wrong trade for an app with no account recovery.

PIN hashing is **iterated SHA-256, not Argon2 or PBKDF2**: expo-crypto exposes a
digest but no password-hashing primitive, and inventing one would be worse than
naming what this is. Adequate because the PIN guards UI access only.

Lockout backs off exponentially and **never escalates to wiping data** — an
attacker who can trigger failures must not be able to destroy the owner's
records.

## Fail closed, always

`openDatabase()` refuses to proceed unless SQLCipher is genuinely active
(`PRAGMA cipher_version` non-empty) and the key came from secure storage. On a
platform without `expo-secure-store` — the web bundle, for instance — the app
shows an error rather than opening an unencrypted database. Verified at runtime
in a browser, not just asserted.

The one failure never auto-recovered is a database file whose key is missing:
generating a fresh key there would bury real records under an empty database.
The UI offers restore instead.

## Known deviations

- `exactOptionalPropertyTypes` is **off**. It distinguishes "absent" from
  "explicitly undefined", which is real, but in React every optional prop passed
  down from another optional prop trips it and the fix is noise rather than a
  caught bug. The rest of `strict` is on, plus `noUncheckedIndexedAccess`.
- Inter is imported by **per-weight subpath**. The package-root barrel import
  pulls all 18 weights because the bundler cannot tree-shake `require()`d font
  assets — that shipped 5.9 MB of fonts instead of 1.31 MB.
