# Google Play — Data Safety Declaration

Prepared answers for the Play Console form. These are **binding**: Google
compares them against observed app behaviour, and a mismatch gets the app
removed.

---

## Does your app collect or share any of the required user data types?

**No.**

This is accurate and structurally enforced: the **released** Android manifest
strips `INTERNET`, so the app cannot transmit data even if code attempted to.

Verified by `npm run audit:manifest`, which regenerates a production manifest
and inspects the artifact itself. An earlier version of this file made the same
claim while checking only the Expo config — and a prebuild proved INTERNET was
in fact present, because Expo's Android template adds it by default for Metro.
The claim is now true rather than softened: production builds remove it.

## Data types — every category

| Category | Collected | Shared | Note |
|---|---|---|---|
| Location | No | No | Location permissions explicitly blocked |
| Personal info | No | No | No account, no name, no email |
| Financial info | **No** | No | Entered by the user, stored only on device, never transmitted |
| Health and fitness | No | No | — |
| Messages | No | No | — |
| Photos and videos | No | No | — |
| Audio files | No | No | — |
| Files and docs | No | No | Backup files are created by the user and handed to the system share sheet |
| Calendar | No | No | — |
| Contacts | No | No | Permission explicitly blocked |
| App activity | No | No | No analytics |
| Web browsing | No | No | — |
| App info and performance | No | No | No crash reporting |
| Device or other IDs | No | No | No advertising ID, no device ID |

> **On "Financial info":** the user enters financial data and the app stores it.
> Google's definition of *collect* is "transmitted off the device". Nothing is
> transmitted, so the answer is No. The listing and privacy policy both state
> plainly that records are stored on the device.

## Security practices

| Question | Answer |
|---|---|
| Is data encrypted in transit? | **N/A — no data is transmitted** |
| Can users request data deletion? | **Yes** — uninstalling removes everything; there is no server copy |
| Is data encrypted at rest? | **Yes** — SQLCipher, key in the Android Keystore |
| Committed to Play Families policy? | N/A — not directed at children |
| Independent security review? | **No** — do not claim one |

## Permissions to justify in the console

| Permission | Why |
|---|---|
| `USE_BIOMETRIC` / `USE_FINGERPRINT` | Optional app lock |
| `POST_NOTIFICATIONS` (Android 13+) | Optional local reminders. Requested only when the user enables them |
| `VIBRATE` | A short buzz when a reminder fires |
| `RECEIVE_BOOT_COMPLETED` | Re-schedules local reminders after a restart |
| `WAKE_LOCK` | Lets a scheduled local reminder display |
| `ACCESS_NETWORK_STATE` | From the React Native runtime; inert without INTERNET |

Verified with `npm run audit:apk` against the built artifact. Firebase push
(`c2dm.RECEIVE`) and install attribution are explicitly **blocked**, so the
"no data transmitted" answer holds for the binary that actually ships.

No other runtime permissions are requested. Location, contacts, camera,
microphone and external storage are explicitly **blocked** in the merged
manifest so a transitive dependency cannot add them.

## Account deletion URL

Not applicable — the app has no accounts. Play requires a deletion URL only for
apps that allow account creation.

---

## ⚠️ Blocking items before submission

1. **Support email** — required. Currently `TODO@example.com`.
2. **Privacy policy URL** — required, must be publicly reachable. `PRIVACY.md`
   needs hosting.
3. **Screenshots** — must be from the real app. None exist, because the app has
   never run on a device.
4. **A signed production build** — none exists.
