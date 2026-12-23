# Argus 5.18.0: QR codes for joining a team

Scouts typed a team number and a 12-character code by hand. Team owners now have a QR code and link that carry both.

- Admin → Members shows Invite scouts to the owner: QR code, join link, Copy, Share where the device supports it, and a PNG download for posters and slides. The new-team confirmation shows the same panel. Only owners receive the join code from the server, so Admins see a note instead.
- The link is `/#/join?team=…&code=…`. Fragments are not sent to the server, so codes stay out of request and proxy logs. On opening, the app moves the invite to `sessionStorage` and removes it from the address bar. It is cleared after joining or declining.
- A new scout lands on Create an account with the team named, and joins on submit. Signing in, including with MFA, works the same way. Someone already signed in must confirm before joining or switching teams.
- Replacing the team join code invalidates old links and QR codes. Damaged and outdated links say so.
- The QR code uses the address the owner has open. On a local address it warns that other phones cannot use it.

Joining still uses `/api/auth/join-team` with its existing code check and rate limits, and always grants the Scouter role. That endpoint now returns the same team fields as other reads, so an owner rejoining keeps the join code. `qrcode-generator` 2.0.4 (MIT, no dependencies) draws the code in the browser.

On iPhone, a scanned link opens in the browser rather than an installed Home Screen app. The scout signs in once more in the installed app, and the team is already there.

Validation: unit tests, a browser check covering new, returning, already-joined, replaced-code, damaged-link and team-switch cases at 360 to 1440 px, axe checks on both new screens, and decoding the downloaded image and phone screenshots with a separate QR reader. Scanning with physical phone cameras has not been tested.
