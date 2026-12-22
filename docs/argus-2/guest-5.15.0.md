# Guest experience in 5.15.0

The public welcome screen previously presented illustrations and account links. Guests need to identify their assignment and alliance, understand report entry, check the basis for a comparison and find the pit schedule. The home page now offers those four tasks directly. Full-size illustrations remain available in each task.

The ten-step tour uses the same buttons and disclosure as independent practice. Informational steps pause on the comparison table, schedule and account options. Help replays the tour. Completion or dismissal writes only a browser-local preference. Practice counts reset on reload and never enter drafts, reports, uploads or the historical sample comparison. Live events remain behind existing membership checks.

## Validation

- Production build and focused ESLint passed. Unit tests had 204 passes and one skip.
- Edge fixture checks covered guest keyboard completion at 360px, reload, replay, Back, Skip, account links, offline restart, reconnection, roles, assignments, picklists, presentation controls and downloads.
- Reviewed first-run and comparison screenshots at 1440, 1280, 1024, 768, 390 and 360px. Separately blocked a preview request, retried successfully and completed a full keyboard replay at 390px.
- Accessibility checks reported zero violations in 47 states. Some signed-in checks were inconclusive. Inspected all 11 rendered sample PDF pages. Poppler warned about unavailable fonts. Native PowerPoint rendering was not tested.

## Usability check still needed

Give a visiting scout the public URL without an introduction. Ask which robot to watch, how to record one piece, how many matches support team 1004’s comparison and where to find both alliances. Ask them to replay the tour and find how to join their team. Observe hesitation and wrong turns on a real phone. Repeat with a screen reader and enlarged text.
