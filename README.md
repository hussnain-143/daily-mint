# Daily Mint

**Know your money. Grow your future.**

A local-first personal finance app for Android and iOS. Income, expenses,
accounts, budgets, savings goals, loans and reports — financial records stored on
the device and nowhere else.

## Status

Android test APKs are built locally and installed by hand. Nothing is published.

| Area | State |
|---|---|
| Accounts, transactions, budgets, goals, loans, reports | Working |
| Backup, restore with undo, CSV export | Working |
| Local reminders and budget alerts | Working; delivery depends on the phone |
| PDF export, attachments, recurring bills | No screen |
| iPhone | Configured, never built. See RELEASE.md for what must be done first |
| Play Store | Needs your signing key, a contact address and screenshots |

## Requirements

- Node >= 22.13 (24.x works; verified on 24.11.1)
- Android Studio + an Android device or emulator
- An EAS account, or Java 17 and the Android SDK, for native builds

## Setup

```bash
npm install
npm run verify
```

`verify` runs typecheck, lint, the contrast, security and accessibility audits,
and the test suite. GitHub runs the same on every pull request.

## Running

Daily Mint **cannot run in Expo Go** — a custom dev build is required:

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
crash reporter.
