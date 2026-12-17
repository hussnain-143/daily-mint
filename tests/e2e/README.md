# E2E flows (Maestro)

**Status: WRITTEN, NEVER EXECUTED.**

These flows have not run against a device or emulator. They are a test plan, not
a test result — do not read a green CI badge into them.

Maestro was chosen over Detox: the flows are YAML, far less brittle than
Detox's JS bindings, and it drives a real device, which matters because this
project has no local iOS toolchain (see ARCHITECTURE.md).

## Running them, once a dev build exists

```bash
curl -Ls https://get.maestro.mobile.dev | bash
npm run build:dev            # EAS cloud build; install the APK on a device
maestro test tests/e2e/      # runs every flow
```

## Coverage

| Flow | What it proves | State |
|---|---|---|
| `01-onboarding.yaml` | First launch, preferences, first account, lands on Home | Written |
| `02-add-expense.yaml` | The quick-add path, and that the amount renders signed | Written |
| `03-transfer.yaml` | A transfer moves money and total balance is UNCHANGED | Written |
| `06-goal.yaml` | An earmark goal does not move account balances | Written |
| Edit and delete recompute balances | — | **Not written** |
| Budget creation and progress | — | **Not written** |
| Theme switching persists | — | **Not written** |
| Backup export and restore confirmation | — | **Not written** |

The four that exist cover the paths where a bug would be most costly. The rest
are deliberately left unwritten rather than guessed at: a flow that has never
run is a hypothesis, and four hypotheses are easier to verify than eight.

## The one that matters most

`03-transfer.yaml` asserts total balance is identical before and after a
transfer. That is the ledger's central invariant, verified through the UI rather
than only in unit tests.
