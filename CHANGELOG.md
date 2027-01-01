# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

Test APKs have been built locally. **Nothing has been signed for release or
published.**

### Added

- Local-first architecture: encrypted SQLite, no backend, no network permission
- Brand identity, design tokens and component library, light and dark themes
- Onboarding: currency, financial month start, first account
- Transactions: income, expenses and transfers, with a quick-add keypad
- Accounts with derived balances, archiving that preserves history
- Budgets: one limit each, repeating every month
- Savings goals: earmark and linked-account models, never mixed
- Expenses choose which budgets they count towards, one or several
- Loans: money lent or borrowed, with part repayments and due dates
- "Day Ring" design across every screen, by day and by night: a ring for what is
  safe to spend today, rows that fill as a budget is used, a dock with Add at its
  end, and a calendar with Yesterday and Today in one tap
- Reports: trends, category analysis, savings rate, monthly summary
- Backup and restore with full validation and atomic rollback
- CSV export with formula-injection protection
- Automated tests up to whole screens over a real database, and security and
  accessibility audits, all run on every pull request

### Known gaps

- PDF export, attachments and recurring bills have no screen
- Loading every record costs about 0.3 s at 50,000 of them on a desktop, and
  more on a phone; see TESTING.md
- E2E flows are written but have never run

### Changed

- A new logo, Sprouting D: a letter with a mint leaf growing out of its curve
- The opening draws the D and turns it into Home's ring, with no cut between
  them, and takes about two seconds instead of three
- The fingerprint permissions are gone; there is no app lock to use them

### Fixed

- The Add button no longer covers Settings on a phone
- An expense set to "Not counted" can be put back into a budget
- A backup is no longer deleted while the app it was sent to may still be reading
  it, and is no longer called ready when the share sheet was simply closed
- Every failure to open the database offers "Try again"; a damaged one can be
  restored over, and the damaged file is kept
- Deleting an account returns to the tabs instead of leaving no way back
- The figure in a ring keeps its last digit, and fits at large text sizes
- Screen readers hear the safe-to-spend figure and the balance on Home
- The system keyboard no longer covers the field being typed in
- Taking older savings out of a goal no longer adds money to an account
- A damaged backup is refused before anything is replaced, and a restore can be
  undone for 30 days
- A mistyped huge amount no longer locks the app; it can be found and deleted
- A balance correction given a real category counts in Reports, and a record
  changed to "Spent" counts in the budget
- The CSV amount column adds up when there are transfers, and marks loans and
  corrections
- Opening the app early on the 1st no longer cancels last month's summary
- A backup carries notification settings
- Leaving any form with something typed asks first, by every way out; switching
  Add to Loan keeps the amount, account and note
- A refused save says why beside the button, marks the right box and is spoken
- The month start day chosen during setup works at once, can be any day from 1
  to 28, and can be changed in Settings
- Savings goals can be reached from Settings and Home; the tabs have names
- Search finds categories, accounts and amounts; an account or a report
  category opens its own records
- Looking back a month on Home no longer mixes in today's balances
- Switches that are off, and the edges of inputs, can be seen
- Saving no longer reads the whole ledger a second time, and the full database
  check runs weekly and after an update rather than on every launch
- A screen that fails is contained, leaving the tabs working, and is readable in
  dark mode
- A budget alert says "fully used" at exactly the limit, and stays quiet about
  months that are over

- **Production builds no longer ship the `INTERNET` permission.** Expo's Android
  template adds it automatically so the dev client can reach Metro, and it was
  landing in the generated manifest while PRIVACY.md and the Play Data Safety
  declaration both stated the app could not transmit data. Found by running
  `expo prebuild` and reading the artifact — the earlier audit checked the Expo
  config, which is not the same thing. Production builds now strip `INTERNET`
  and `SYSTEM_ALERT_WINDOW`; development and preview builds keep them so the dev
  client still works. A false Data Safety declaration is grounds for removal
  from Play, so this was a release blocker rather than a tidy-up.
- Added `npm run audit:manifest`, which regenerates a production manifest and
  checks the artifact rather than the config.

- **The shipped APK carried 26 permissions, not 4.** The notification library
  merges its own manifest at build time, adding Firebase push
  (`c2dm.RECEIVE`), Play install-attribution and 20 launcher-badge permissions
  — none of them used, and the push one directly contradicting the privacy
  policy. All are now blocked; the APK ships 8, each justifiable. Found by
  dumping permissions from the built artifact, which the source-manifest audit
  could not see. Added `npm run audit:apk`.
- **`POST_NOTIFICATIONS` was never declared**, so on Android 13+ the permission
  prompt could not appear and reminders would silently never arrive.

### Security

- Database encrypted with SQLCipher; app refuses to open if encryption is not
  genuinely active
- Database excluded from OS auto-backup, because the key does not travel with
  an OS backup and a restored database would be unreadable
- Over-the-air updates disabled so financial logic cannot change without review
