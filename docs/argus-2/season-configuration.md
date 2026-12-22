# Change seasons

Edit `Clasue-scout-app/config/season.json`. Each entry becomes a preview in the starter form library. Copy the practice target drill entry, give it a unique ID and title, and keep `kind` set to `match` or `pit`. Use stable, unique question IDs within each template. A visibility rule's `questionId` refers to an earlier question in that template. Argus assigns fresh IDs when a team copies the form.

For a fixed-rate scoring action, use one number field per action and phase. Set `min` to 0 and `pointsPerUnit` to the published points per successful action. Record the rule citation and revision in the template description. Omit the rate for observations without a verified conversion. The example awards two **practice** points per observed target hit.

Rebuild the app, preview the new form, copy it into your workspace, then submit a linked match report. On the team's numeric measurements table, three hits at two points each should show three hits and six action points. Repeated observations of one match contribute one median. Blank, invalid, pit and unlinked observations do not contribute to action points. A zero observed count does.

Scoring applies to individual actions. Alliance bonuses, thresholds, opponent effects and predicted match totals need separate models. Increment the template version for revisions and copy a fresh form for a new ruleset. Reports keep the questions and rates captured at submission.
