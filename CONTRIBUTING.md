# Contributing to Argus

Pick an unclaimed [good first issue](https://github.com/JanikDhadwar/Scout-App-Updated/labels/good%20first%20issue). Comment with the change you plan to make. For Team 6390's first PRs, a scout can translate a quick reference, a pit scout can write a field example, and a programmer can add a regression test. Each author should open their own PR and be available for review.

Fork the repository, clone your fork and create a branch. Read [the project conventions](AGENTS.md). Use Node 22.12 or newer. From `Clasue-scout-app`, run `npm ci` and `npm run dev` on a fresh development clone. Use practice data for examples and screenshots.

Keep each PR focused on one issue. For app changes, bump the version and lockfile with `npm version patch --no-git-tag-version` (use minor for compatible features). Run `npm test`, `npm run build`, focused ESLint and `npm run test:browser` before submitting. Browser QA uses Edge and an isolated database. Include the issue number, what you checked, and a screenshot for visible changes. Send documentation PRs with links checked and examples tried.

Maintainers aim for a first review within two days. Verify the issue's acceptance check, credit the author and merge after checks and review pass. Review unclaimed work weekly and after the last event. Split broad requests into one-sitting tasks before applying the starter label.
