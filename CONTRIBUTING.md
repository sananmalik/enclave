# Contributing

Thank you for helping. This page takes you from a fresh clone to a pull request.

- [Set up](#set-up)
- [Project structure](#project-structure)
- [Checks](#checks)
- [House rules](#house-rules)
- [Pull requests](#pull-requests)

## Set up

You need [Node.js](https://nodejs.org) 22.20 or later.

```bash
git clone https://github.com/sananmalik/enclave.git
cd enclave
npm install
npm start
```

Keep that running. In a second terminal, start the web app with live reload and open the address it prints:

```bash
cd web
npm install
npm run dev
```

Create the first account with the invite code from the first terminal. A private window with a second account lets you see both sides of a chat. Your test data is in `data/`; delete that folder to start again.

## Project structure

```
server.js        HTTP, WebSocket, accounts, chats, stories, walls, files
db.js            Database tables and upgrades from older versions
backup.js        Daily backups
push.js          Notifications
calls.js         Ringing, answering and the locked signals of a call
rooms.js         The same for a call in a group
relay.js         Permission for Cloudflare's relay, and its limit
mail.js          Emails with codes. Their pictures are in mail/
portal.js        Lists and numbers for the admin portal
logs.js          Security, server and email logs, alerts, blocked addresses
monitor.js       Samples for the live monitor, in memory only
settings.js      Limits the owner can change in the portal
bugs.js          Problems people report from the app, and the answers
updates.js       Version check for Settings > About
apk.js           Keeps the newest Android app and hands it out
web/src/
  lib/           Encryption, media, gestures, network, animations
  state/         App data, sync, sending, stories, walls, notifications
  screens/       Login, chat list, chat, composer, stories, wall
  dialogs/       Settings, contacts, groups, photos, story viewer
  ui/            Characters, buttons, dialogs, games
  admin/         The admin portal, a page of its own
  welcome/       The page for new visitors, also on its own
public/          What web/ builds into. Not edited by hand
mobile/          The Android app, in Flutter. It has its own README
test/            Server tests
web/test/        Web app tests
docs/            The guides. The README pictures are made from docs/images/source/
*.sh             Install, update, restore and check a home server
```

[Architecture](docs/architecture.md) explains how the parts work together, and why.

## Checks

| Command | Where | What it does |
|---|---|---|
| `npm test` | main folder | Tests the server, including attacks on every request |
| `npm run check` | `web/` | Checks types |
| `npm test` | `web/` | Tests the web app |
| `npm run build` | `web/` | Does both of the above, then rebuilds `public/` |
| `flutter analyze` and `flutter test` | `mobile/` | Checks and tests the Android app. GitHub does not run these, so run them yourself. See [its README](mobile/README.md#test-it) |

GitHub runs the type check, all tests, a build of the container, a check of the packages and CodeQL on every pull request. `main` takes no direct pushes: every change is a pull request, up to date with `main`, with all checks passed.

## House rules

- **Build before you commit.** The server uses only `public/`. A change in `web/` needs `npm run build`, with the new `public/` in the same commit.
- **Never put a value inside a database command.** Use `?` and pass it separately. A test fails otherwise.
- **Describe new requests in the test.** A new `POST` request needs an entry in `VALID` in `test/injection.test.js`, and in `ADMIN` if it belongs to the admin portal.
- **Database changes** go in `upgrade()` in `db.js`, with a schema version no other branch uses.
- **Keep it small.** The server has two dependencies. Say in the pull request why a new one is worth it.
- **What the server learns is a feature change.** If it can see something new, update [Security and privacy](docs/security.md) in the same pull request.
- **Language.** Text in the app is in English. Comments and test names are in Roman Urdu.

## Pull requests

1. Branch from the newest `main`. One subject per pull request.
2. Say what was wrong or missing, what you changed, and how you tested it. Add pictures if something looks different, with made-up names and messages.
3. If GitHub reports a conflict in `public/`, bring in `main`, run `npm run build` again and commit the result. Do not merge built files by hand.
4. A maintainer reviews and merges. **Servers with automatic updates install `main` within minutes**, so it must always work.

By opening a pull request you agree that your work is shared under the [MIT License](LICENSE).

Found a security problem? Follow the [security policy](SECURITY.md) instead.
