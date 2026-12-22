# Argus 5.13.1 release video

Requested direction: a hype release film with the feeling of the future of scouting. Produced a 24-second, 1920×1080, 30fps HyperFrames film, with an original 120 BPM electronic score. Copy and visuals follow the report → evidence → alliance decision story. The app version and lockfile are incremented to 5.13.1 as required for delivered changes; the application behavior is unchanged.

Local deliverables are in `brag-output-2026-11-10-release/`, an existing ignored-output naming convention. The folder contains the editable composition, source captures, render, poster, share copy, STORYLINES.md, SPEC.md, STORYBOARD.md, and REVIEW.md. Regenerate using `node work/capture.cjs`, `node work/score.cjs`, `node work/build.cjs`, then `npx hyperframes check` and `npx hyperframes render`. HyperFrames is pinned to 0.9.32 in the generated video project. Native platform fonts and GSAP are stored locally for the render.

The tagged Key Frames plugin was used to search public catalog metadata and inspect the [Keyframe Animation preview](https://skilldb.dev/skills/3d-animation-skills/keyframe-animation). This is a catalog reference, not an installed skill. The user attached the full motion brief: stepped poses, refined curves, and offset follow-through informed the implementation.

All product footage comes from the active application served on a random loopback port with a new disposable fixture database. Workspace and scout names are fictional. Records shown are labelled demo data. Empty environment configuration and isolated integration/session paths prevent use of real integration credentials or data. The capture verifies that an unfinished draft survives an offline reload and that its queued report appears exactly once on reconnection.

Validation performed:

- `npm test`: 204 tests, 203 passed, 1 skipped, 0 failed.
- `npm run build`: passed, including PWA generation.
- `npm run test:browser`: Edge, all 25 cases passed. Includes roles/API restrictions, assignment context, offline reload/reconnection, picklist persistence, and actual exports/downloads.
- Screenshot inspection at 1440, 1280, 1024, 768, 390 and 360px. The custom capture asserts that the document fits each viewport. Also inspected the video at phone scale.
- Exported team PDF rendered and inspected across all 11 pages. PowerPoint file downloaded; native PowerPoint rendering was unavailable.
- Focused app ESLint is not applicable: no active JavaScript/JSX modules were changed. HyperFrames performs lint, runtime, layout, motion and contrast checks on the new video composition.
- Final HyperFrames check: passed, zero lint/runtime/layout/contrast errors, no retained non-info findings. Scene, cut, phone-scale and changed-scene snapshots reviewed. One independent visual review was used to tighten the actual product crops and increase CTA size.

Delivery verification: `argus-release.mp4` is 2,268,716 bytes, exactly 24.000 seconds, 1920×1080, 30fps, 720 H.264 frames, and stereo AAC at 48kHz. Decoded frames were inspected. A settled opening poster replaces only frame zero without changing timing. `argus-release.jpg` is the accompanying poster. HyperFrames audio analysis reports −14 LUFS integrated, −1.3 dB true peak, and zero clipped samples; FFmpeg independently measures −14.07 LUFS and −1.32 dBTP. Audio is original and checked numerically, not auditioned. Frame-level verification and loudness results live beside the local render under `work/`. No push or deployment was performed.
