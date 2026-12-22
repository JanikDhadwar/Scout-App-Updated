# App folder renamed in 5.17.2

The app folder changed from `Clasue-scout-app` to `Argus`. The app itself is unchanged.

## Existing Debian servers

No manual step is needed. The updater already running when this version arrives stops once at the `cache_config` stage, because its own copy of the script still uses the old name. By then Git has placed the new script on disk, and the next check a minute later deploys normally. The current release keeps serving throughout.

The installed service starts the app from `current/Clasue-scout-app`. Every release therefore contains a link with the old name, and the release before this one gets a link with the new name, so an automatic rollback works with either service file. Running `scripts/install-debian.sh` again moves the service to the new name but is optional.

The live database is outside the checkout and does not move.

## Local checkouts

Git moves only tracked files. A local `db.json`, its private companion files, `.env` and `node_modules` stay behind in `Clasue-scout-app`. Before starting the new version on a development computer, stop the app and move `db.json` and any `*.private.json`, `*.initialized` and `.env` files into `Argus`. Then run `npm ci` there. Without this step the app starts with an empty database; the old one is not deleted.

Older dated notes in this folder keep the old name because they describe earlier versions.
