# Daily Mint — Privacy Policy

**Last updated: 1 January 2027 · Applies to version 0.1.0**

> ⚠️ **Two placeholders must be filled before publishing:** the support email
> and the public URL of this policy. Google Play and the App Store both require
> a reachable contact and a live policy link. They are marked `TODO` below.

---

## The short version

Daily Mint stores your financial records on your device. It has no account, no
server, and no analytics. It does not have permission to use the internet at
all.

---

## What we collect

**Nothing.** There is no server to collect it with.

The app creates no account, asks for no email, assigns no advertising or device
identifier, and transmits no data. Every figure you see is computed on your
device from records you entered yourself.

## What stays on your device

Accounts and balances · transactions · budgets · savings goals · recurring
rules · categories · your preferences.

All of it lives in a single encrypted SQLite database inside the app's private
storage, which other apps cannot read.

## Encryption

The database is encrypted with SQLCipher. The key is 32 random bytes generated
on your device at first launch and held in the Android Keystore / iOS Keychain,
marked so it never syncs to another device.

The app verifies encryption is genuinely active each time it opens
(`PRAGMA cipher_version`) and **refuses to open your data at all** if it is not.
It will not silently fall back to storing your finances unencrypted.

### What this does and does not protect

| Protects against | Does **not** protect against |
|---|---|
| Someone extracting the database file from the device | A device that is rooted, jailbroken, or already compromised |
| The file being readable in a device backup | Malware running with your permissions |

There is no in-app PIN or biometric lock. The app relies on your device's own
lock screen for access control, and on SQLCipher for the data itself. The
encryption key is 32 random bytes held in the device keystore; it was never
derived from anything you type, so there is nothing to forget and no account
recovery is needed — because there is no account.

## Device backups

On Android, the database is **excluded from Google's automatic backup.** There
is no iPhone version yet; one will not be released until the same is true of
iCloud.

The reason matters: the key lives in the Keystore/Keychain and does not travel
with an OS backup. A restored database without its key is permanently
unreadable. Including it would hand you a backup that looks like it worked and
silently is not.

**Consequence:** if you lose this device without making an in-app backup, your
data is gone. We would rather say that plainly than let you discover it during
a restore.

## Backups you create

The in-app backup writes a single JSON file to the app's temporary storage and
hands it to your system share sheet. **You choose where it goes** — the app
never picks a destination and never uploads anywhere. The temporary copy stays
in the app's private storage, so the app you sent it to can finish reading it,
and is deleted the next time Daily Mint starts or exports after a day.

When you restore a backup, what was in the app before is kept inside the
encrypted database for 30 days so you can undo it, and is then deleted.

A backup contains your financial records and your notification settings. It does **not** contain your
encryption key. Once you share a backup file, its security is governed by
wherever you put it.

## Notifications

All reminders are created and scheduled on your device. No push token is ever
requested, and no server is involved.

**Notification text never contains an amount.** A notification renders on a
locked screen that anyone nearby can read, so a budget alert says "you have
used 85% of this budget", never a figure.

Permission is requested only when you turn reminders on, never at launch, and
only after explaining what it is for. If you decline, nothing is scheduled. If
you decline permanently, the app says so and offers to open system settings
rather than asking again pointlessly.

## Permissions

Verified against the **built APK**, not the source config — `npm run audit:apk`
dumps what actually ships. The released app holds exactly these:

| Permission | Why |
|---|---|
| `POST_NOTIFICATIONS` | Declared so Android 13+ can ask. Only *requested* when you turn reminders on |
| `VIBRATE` | A short buzz when a reminder arrives |
| `RECEIVE_BOOT_COMPLETED` | Re-schedules your reminders after a restart, or they would vanish |
| `WAKE_LOCK` | Lets a scheduled reminder wake the screen to show |
| `ACCESS_NETWORK_STATE` | Arrives with the React Native runtime. Inert — without `INTERNET` there is nothing to check |

**The released app does not hold internet permission.** Android will not let it
make a network request even if one existed — enforced by the operating system,
not by our good intentions.

> **Full disclosure on two counts.**
>
> *Development* builds do hold internet permission, because a developer's phone
> has to download the app's code from their computer. It is stripped from every
> store build.
>
> An earlier build also shipped **26** permissions, including
> Firebase push and install-attribution, because the notification library adds
> them to the merged manifest automatically. They were never used, and they are
> now explicitly removed. We found this by dumping permissions from the built
> APK; the Play Store page shows the same list you see above.

## What is not here

No analytics · no crash reporting · no advertising SDK · no third-party
trackers · no cloud sync · no remote configuration · no over-the-air code
updates.

## Children

Daily Mint is not directed at children under 13 and collects no information
from anyone.

## Changes

Material changes will be noted in `CHANGELOG.md` and this document's date
updated. A change that affected what leaves your device would be described
explicitly, not folded into a general update note.

## Contact

**TODO — required before store submission:**
- Support email: `TODO@example.com`
- Policy URL: `https://TODO/privacy`

---

## For reviewers and auditors

Every factual claim above is checked automatically by
`npm run audit:security`, which fails the build if a claim stops being true.
The checks are in `scripts/security-audit.mjs`.

| Claim | Check |
|---|---|
| No data transmission | No `fetch`/`XMLHttpRequest`/`WebSocket` in app code |
| No analytics or crash reporting | No Sentry/Firebase/Amplitude/Mixpanel/Bugsnag/Datadog |
| No internet permission | `app.config.ts` declares no `INTERNET` |
| Encryption verified, not assumed | `connection.ts` checks `PRAGMA cipher_version` |
| Key never leaves the device in a backup | Backup code imports no key or SecureStore API |
| Key never logged | No key material in any `console.*` call |
| No credentials in the bundle | No connection strings or private keys |
| Database excluded from OS backup | `allowBackup: false` |
| No over-the-air code updates | `updates.enabled: false` |
| Notifications carry no amounts | Notification module references no money formatting |
| No SQL injection | No interpolated values in any SQL statement |

### Honest limitations of this document

As of version 0.1.0, the encryption, keystore, notification and file-sharing
behaviour described above is **implemented and statically verified but has not
been executed on a physical device.** The claims describe what the code does;
they have not yet been confirmed by running it. This note must be removed only
after a real build has been tested.
