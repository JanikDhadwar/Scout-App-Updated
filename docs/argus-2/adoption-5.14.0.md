# Adoption release 5.14.0

The repository root now contains the MIT license and contribution guide. The README links the hosted app and shows desktop and phone views from isolated QA workspaces. The [season guide](season-configuration.md) covers copying form definitions and verifying fixed-rate scoring. The [architecture overview](architecture.md) describes the active application.

## Verification

- Ran the one-command launcher from a fresh directory containing the repository's app source, with an empty private data directory and an available test port. Dependency installation, build, HTML response and the versioned health response passed on Windows.
- Ran the unit suite. 204 tests passed and one MFA symlink test skipped because the Windows account lacked symlink privileges. The scoring regression covers duplicate matches, zero, missing values, changed form definitions, pit evidence and unlinked reports.
- The production build and focused ESLint passed. All 25 Edge browser checks passed using a disposable database. The suite covered offline reload and reconnect, role restrictions, assignment context, picklists, presentation controls and downloads.
- Inspected screenshots at 1440, 1280, 1024, 768, 390 and 360 pixels and reviewed the rendered 11-page fixture PDF. Verified the PowerPoint download through the browser suite. Native PowerPoint rendering remains unverified.
- The hosted landing page returned HTTP 200. Version 5.14.0 is local.
- Opened [22 starter issues](https://github.com/JanikDhadwar/Scout-App-Updated/labels/good%20first%20issue), numbers 2 through 23. GitHub returned zero merged PR authors at the initial [tracker refresh](merged-contributors.csv). Outreach drafts and the setup-help invitation remain local.
