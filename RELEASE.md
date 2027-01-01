# Daily Mint — Release Runbook

**Current state: APKs are built locally for testing, signed with Android's
public debug key. Nothing has been signed for release, uploaded or submitted.**

---

## Versioning

`version` in `app.config.ts` is the marketing version and is set by hand.
Build numbers are managed **remotely by EAS** (`appVersionSource: "remote"`),
so a build number cannot be reused or skipped by a local edit — the stores
reject duplicates, and that failure arrives late and is tedious to unpick.

| Change | Bump |
|---|---|
| Bug fix, no behaviour change | patch — 0.1.1 |
| New feature, backwards compatible | minor — 0.2.0 |
| Schema migration that cannot be reversed | minor, and note it in CHANGELOG |
| Anything changing what data leaves the device | minor, **and update PRIVACY.md** |

---

## Prerequisites — none of these are done

- [ ] Google Play Developer account (one-off \$25)
- [ ] Apple Developer Program (\$99/year) — only if shipping iOS
- [ ] `npm install -g eas-cli` and `eas login`
- [ ] `eas init` — writes the real `projectId`
- [ ] Android upload keystore generated and **backed up somewhere safe**
- [ ] Support email that a person actually reads
- [ ] Privacy policy hosted at a public URL

> **On the keystore:** losing it means you can never update the app under the
> same listing again. Google Play App Signing keeps a copy of the app signing
> key, but the *upload* key is yours to protect.

---

## Your signing key — do this before anyone else installs the app

An app can only be updated by one signed with the SAME key. Test APKs use
Android's public debug key, which is not yours. Moving to your own key later
means every existing user has to export a backup, uninstall, install the new
app and restore.

Create it once. It asks you to choose a password:

```powershell
keytool -genkeypair -v -keystore $HOME\dailymint-release.jks -alias dailymint -keyalg RSA -keysize 4096 -validity 10000
```

**Keep two copies of that file and its password somewhere safe and apart.** If
either is lost the app can never be updated again. It must never be committed;
`.gitignore` refuses `*.jks` and `*.keystore`.

## Building an APK on your own computer

Needs Java 17 and the Android SDK, with `ANDROID_HOME` pointing at it. Raise
`versionCode` in `app.config.ts` first.

```powershell
$env:EXPO_PUBLIC_APP_ENV = 'production'   # without this it ships INTERNET
$env:DAILYMINT_CMAKE = '3.31.6'           # Windows only: long paths
$env:DAILYMINT_KEYSTORE = "$HOME\dailymint-release.jks"
$env:DAILYMINT_KEY_ALIAS = 'dailymint'
$env:DAILYMINT_KEYSTORE_PASSWORD = Read-Host 'Keystore password'
$env:DAILYMINT_KEY_PASSWORD = $env:DAILYMINT_KEYSTORE_PASSWORD
npx expo prebuild --platform android --no-install --clean
Set-Location android; .\gradlew.bat :app:assembleRelease
```

Leave the `DAILYMINT_KEY…` lines out for a test APK. Then check what was built:

```powershell
npm run audit:apk -- android/app/build/outputs/apk/release/app-release.apk
```

## Before an iPhone release

The database is **not yet excluded from iCloud backup**, and its key does not
travel with one. On a new iPhone the restored database could not be opened.
Set the exclude-from-backup flag on `Documents/SQLite` in a config plugin and
check it on a device first.

---

## Step 1 — Development build

```bash
npm install -g eas-cli
eas login
eas init
npm run build:dev
```

Install the APK on a physical Android device, then:

```bash
npm start
```

**This must be done before anything else in this document.** Everything from
Phase 3 onward assumes SQLCipher compiles and runs on SDK 58, and that
assumption is still unverified.

### What to check first, in order

1. App opens without the "could not open your data" screen — SQLCipher works
2. Onboarding completes and survives a force-quit
3. An expense saves and the balance changes
4. A transfer leaves total balance **unchanged**
5. Theme switching persists across a restart
6. Airplane mode changes nothing

If step 1 fails, stop. Every later phase depends on it.

---

## Step 2 — Finish what a device unblocks

Still missing, deliberately left unbuilt rather than written blind:

- [ ] PDF export
- [ ] Attachment handling
- [ ] Execute the four E2E flows in `tests/e2e/`
- [ ] Device performance measurement, incl. SQLCipher's real cost
- [ ] TalkBack pass

---

## Step 3 — Screenshots

**Must be captured from the running app.** Fabricated screenshots that
misrepresent the product are both against the brief and against store policy.

Play requires 2–8 phone screenshots, minimum 1080px on the shorter side.

Planned sequence, each needing realistic but **not real** personal data:

| # | Screen | Caption |
|---|---|---|
| 1 | Home dashboard | Understand your money at a glance |
| 2 | Quick add | Record an expense in seconds |
| 3 | Accounts | Keep every account in one place |
| 4 | Budget | Stay inside your monthly budget |
| 5 | Goals | Build towards what you are saving for |
| 6 | Reports | See where your money actually goes |
| 7 | Data settings | Your records stay on your device |

Use a seeded demo dataset, never a real person's finances.

---

## Step 4 — Preview build

```bash
npm run verify          # must be green
eas build --profile preview --platform android
```

Install on at least two devices, ideally one low-end, and re-run the Step 1
checklist plus every E2E flow.

---

## Step 5 — Production build

```bash
npm run verify
eas build --profile production --platform android
```

Produces an `.aab` for Play. **Test the production build itself** — release
builds differ from debug in minification and native config, and bugs that only
appear in release are common.

---

## Step 6 — Play Console setup

- [ ] Create the app, package `com.dailymint.app`
- [ ] Store listing from `store/listing.md`
- [ ] Upload screenshots, icon (512×512) and feature graphic (1024×500)
- [ ] Data Safety form from `store/data-safety.md`
- [ ] Content rating questionnaire — no ads, no user content, no purchases
- [ ] Privacy policy URL
- [ ] Target audience: 18+
- [ ] Declare no ads

## Step 7 — Internal testing first

```bash
eas submit --profile production --platform android
```

Configured to upload to the **internal** track as a **draft**, not straight to
production. Promote only after a real person has used it for a few days with
their own money.

## Step 8 — Submit for review

Promote internal → closed → production. Typical Play review is 1–7 days;
finance apps often take longer.

> **Do not describe the app as published until Google says it is.** A submitted
> app is submitted, not released.

---

## iOS

Buildable through EAS without a local Mac toolchain, but **untestable on this
development machine** (macOS 12.7.6, no Xcode — see ARCHITECTURE.md). iOS
verification requires TestFlight on a physical iPhone.

```bash
eas build --profile production --platform ios
eas submit --profile production --platform ios
```

Additional App Store requirements: privacy nutrition labels (same answers as
Data Safety), an App Review demo account — **not applicable, as there is no
login**, which should be stated in the review notes to avoid a rejection.

---

## Rollback

There is no OTA channel, by design: financial logic should not change under a
user without review. A bad release is fixed by halting the staged rollout in
Play and shipping a new build.

**Users on a bad version keep their data** — the database is local and
migrations are forward-only and additive.

---

## Verifying the release config without a build

```bash
npm run audit:manifest
```

Regenerates a **production** Android manifest with `expo prebuild` and inspects
the real artifact: effective permissions, `allowBackup`, OTA state, and the
SQLCipher gradle flag. It needs no Android SDK and deletes the generated
`android/` directory afterwards.

This exists because checking the Expo config is not the same as checking what
ships. An earlier audit passed on the config while INTERNET was present in the
generated manifest — see CHANGELOG 0.1.0.

```bash
npm run verify:release   # everything, including the manifest audit
```

### And after building, audit the APK itself

```bash
npm run audit:apk -- path/to/app-release.apk
```

The source manifest is **not** the final word: library manifests are merged at
build time. A build once shipped 26 permissions while the source listed 4,
including Firebase push in an app that claims local-only notifications. Only
the APK tells the truth.

## Pre-submission checklist

- [ ] `npm run verify:release` green (includes the generated-manifest audit)
- [ ] Production build installed and exercised on a real device
- [ ] All four E2E flows pass
- [ ] Backup exported and restored successfully on-device
- [ ] Airplane mode: every feature works
- [ ] PRIVACY.md matches the Data Safety answers exactly
- [ ] The unverified-on-device caveat removed from PRIVACY.md **only if true**
- [ ] Support email reachable
- [ ] Keystore backed up
- [ ] CHANGELOG.md updated
