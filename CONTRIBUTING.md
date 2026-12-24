# Contributing to Argus

You don't need to be on Team 6390, and you don't need to write code. Translations, field examples and guides count as much as features. By opening a pull request you agree that your work is shared under the [MIT license](LICENSE).

## Pick something

Take an unclaimed [good first issue](https://github.com/JanikDhadwar/Scout-App-Updated/labels/good%20first%20issue) and comment with what you plan to do. If your team hit a problem that isn't listed, [tell us](https://github.com/JanikDhadwar/Scout-App-Updated/issues/new/choose) and offer to fix it. Open your own pull request from your own account, and be around to answer questions about it.

## Change a guide or translation

You can do this in the browser, with nothing installed.

1. Open the file on GitHub and press the pencil button. GitHub makes your own copy (a fork).
2. Make the change and try the steps you wrote in the [live app](https://6390scout.app), using practice data.
3. Press **Propose changes**, then **Create pull request**. Include the issue number.

You don't need to change the version number or run the tests. The app's offline help picks up guide changes when it is built. Put a translation in a folder named after the language, such as `instructions/fr/`, and link it from the original.

## Change the app

1. Fork the repository, clone your fork and create a branch. You need Node 22.12 or newer.
2. From `Argus`, run `npm ci`, then `npm run dev`. Read [the project conventions](AGENTS.md).
3. Keep the pull request to one issue. Add a regression test when you fix a bug.
4. Run `npm test`, `npm run build` and `npm run lint:active`. The browser checks use Microsoft Edge. If you have it, run `npm run test:browser` too. Otherwise GitHub runs them on your pull request.
5. Add a screenshot for visible changes. Use practice data, never real scouting reports or anyone's personal details.

Leave the version number alone. A maintainer sets it before merging, so that two open pull requests don't clash.

## For maintainers

- Aim for a first review within two days. GitHub holds the checks on a first-time contributor's pull request until you approve the run. Read the diff first.
- Merging to `main` updates the live server. Review outside code with that in mind, and don't merge during an event.
- For app changes, set the version on the contributor's branch with `npm version patch --no-git-tag-version` (minor for features).
- Merge the contributor's own pull request rather than copying their change into yours, so they get the credit.
- Review unclaimed work weekly and after the last event. Split broad requests into one-sitting tasks before adding the starter label.
