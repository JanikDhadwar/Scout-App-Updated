# Argus architecture

A scout enters a report in the React application at `Clasue-scout-app/src/frc-scout-local.jsx`. The Vite build produces the static app and service worker. Express serves those assets and the same-origin API from `server.cjs`. The Firebase entry is historical.

The offline client stores drafts and queued submissions in IndexedDB (`scout-device-v1`), scoped to the account and workspace. A committed local write protects a draft through reload. The server acknowledges uploads by immutable submission ID. A retry can confirm an existing report, while conflicting content requires review.

Express checks sessions, membership and roles before returning records or accepting writes. The database module owns the JSON file at `DB_FILE` and a writer lock protects it. Run a single server per data directory. Back up the private companion files alongside the database using the [recovery guide](storage-recovery.md).

The form library copies season configuration into workspace forms. Submitted reports retain question snapshots. Shared calculations in `src/argus/analytics.js` power team profiles, comparisons, presentations and the analyst. Server-side projections limit shared measurements. External services are optional and their credentials stay on the server.
