# Daily Mint

**Know your money. Grow your future.**

A local-first personal finance app for Android and iOS. Income, expenses,
accounts, budgets, savings goals and reports — financial records stored on the
device, with cloud backup strictly opt-in.

## Status

| Phase | State |
|---|---|
| 0 — Discovery | Complete |
| 1 — Brand & design system | Complete |
| 2 — Foundation | Implemented; **not yet run on a device** |
| 3 — Database & onboarding | Implemented; schema/migrations/repos tested in Node. **SQLCipher unverified at runtime** |
| 4 — Transactions & accounts | Implemented; tests green. **No screen rendered on a device** |
| 5 — Dashboard & budgets | Implemented; tests green. **No screen rendered on a device** |
| 6 — Savings & reports | Implemented; tests green. **No screen rendered on a device** |
| 7 — Offline extras & privacy | Partly done — see below |
| 8 — QA & optimization | Partly done — 322 tests, audits and benchmarks; **no device testing** |
| 9 — Release preparation | Config, policy and metadata done. **No build, no screenshots, no submission** |
| 10 — Release | **Blocked at authentication.** Release config verified against a generated production manifest; no binary exists |

Nothing has been built as a native binary, installed, or submitted to any store.

### Phase 7 status in detail

| Feature | State |
|---|---|
| Backup format, validation, atomic restore | Implemented and **tested** (15 integration tests) |
| CSV export, incl. formula-injection guard | Implemented and **tested** |
| Recurrence scheduling + duplicate prevention | Implemented and **tested** |
| App lock: PIN rules, hashing, attempt limiting | Core implemented and **tested** |
| File read/write/share, document picker | Implemented, **never run** |
| Local notifications | Implemented; planning logic **tested**, OS delivery **never run** |
| Biometric unlock | Implemented, **never run** |
| App lock UI / lock screen | **Not built** |
| PDF export | **Not built** |
| Attachment handling | **Not built** |

### Delivery state, precisely

| Stage | State |
|---|---|
| Implemented | Phases 1–6 fully; 7–9 partly (gaps listed above) |
| Tested | 322 automated tests; security, accessibility and manifest audits |
| **Built** | **No.** No binary has ever been produced |
| **Submitted** | **No** |
| **Approved** | **No** |
| **Published** | **No** |

`eas build` stops at `An Expo user account is required to proceed.` Creating or
signing into that account is the owner's step, not something this project can
do for them.

## Requirements

- Node >= 22.13 (24.x works; verified on 24.11.1)
- Android Studio + an Android device or emulator
- An EAS account for native builds

## Setup

```bash
npm install
npm run verify
```

`verify` runs typecheck, lint, the contrast gate and the test suite.

## Running

SQLCipher, biometrics and notifications are native and **do not work in Expo
Go** — a custom dev build is required:

```bash
npm run build:dev
```

Install the resulting APK, then:

```bash
npm start
```

Web export builds, but **cannot run the app**: `expo-secure-store` has no web
implementation, so the database key cannot be protected and Daily Mint refuses
to open your data unencrypted. That refusal is deliberate — see SECURITY notes
in `ARCHITECTURE.md`. Use a dev build on a device to see the screens.

## Brand assets

Never hand-edit `assets/branding/`. Every asset derives from one canonical
geometry:

```bash
npm run brand:build   # SVG from scripts/build-brand.mjs
npm run brand:png     # PNG for Expo, from those SVGs
```

## Documentation

`ARCHITECTURE.md` · `DATABASE_SCHEMA.md` · `TESTING.md` · `SECURITY`/`PRIVACY.md` · `RELEASE.md` · `BRAND_GUIDELINES.md` · `store/` · design system artifact

## Privacy

The app requests **no network permission on Android**, which makes "works in
airplane mode" structural rather than aspirational. It ships no analytics and no
crash reporter. Opt-in cloud backup (Phase 7.5) will add `INTERNET` explicitly
and be documented before it ships.
