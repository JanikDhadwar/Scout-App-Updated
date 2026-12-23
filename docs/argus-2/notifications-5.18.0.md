# Argus 5.18.0: notifications

Push alerts already existed but were only reachable through Reminders, always said the same generic sentence, and could be dropped by a sleeping phone.

- Home and Scout offer "Turn on alerts" once per account and team. iPhones that need installation first get Add to Home Screen steps. Reminders is now called Notifications; its route is unchanged.
- New alerts: changed assignments (built from `responsibility_history`, sent one minute after the last edit, not for your own edits) and team news. Each has a preference and expires after 12 hours, so an evening change arrives after quiet hours.
- Lock-screen text names the kind of alert, and the match and local start time. It never contains robot numbers, people, or news text.
- Push messages stay queued until the alert expires instead of 60 seconds, with high urgency.
- Turning on alerts saves the device timezone. Before, quiet hours used UTC until preferences were saved.
- Turning alerts off affects only the current device. A test alert can be sent to it.
- Keys and subscriptions stay in `argus-push.private.json` beside the database. `argus-backup.cjs --include-private` and the new-server scripts already carry it. If it is lost, a device whose account turned alerts on subscribes again the next time Argus opens there.

Limits: match times come from the last downloaded schedule, which refreshes while someone has Argus open. Delivery to a real phone needs HTTPS and was not tested in development; use Send a test alert after release.
