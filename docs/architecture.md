# Architecture

[Documentation](README.md) / Architecture

How Enclave is built, and why. For what is and is not protected, see [Security and privacy](security.md). To change the code, start with [Contributing](../CONTRIBUTING.md).

- [The parts](#the-parts)
- [What the server does](#what-the-server-does)
- [Encryption](#encryption)
- [Data model](#data-model)
- [API](#api)
- [Sync and offline](#sync-and-offline)
- [The web app](#the-web-app)
- [Deployment](#deployment)
- [Decisions and trade-offs](#decisions-and-trade-offs)
- [Limits](#limits)

## The parts

```mermaid
flowchart LR
    W["Web app and PWA<br/>React 19, TypeScript"] -->|"HTTPS: /api/*"| P
    W <-->|"WebSocket: /ws"| P
    P["Tunnel or proxy<br/>Cloudflare, Tailscale or Caddy"] --> S
    subgraph D["Docker container"]
        S["server.js<br/>HTTP, WebSocket, timers"] --> DB[("SQLite, WAL<br/>db.js")]
        S --> F[("Encrypted files<br/>on disk")]
        S --> B["backup.js"]
        S --> N["push.js"]
        S --> U["updates.js"]
        S --> M["mail.js"]
        S --> C["calls.js, rooms.js,<br/>relay.js"]
        S --> A["Admin portal<br/>portal.js, logs.js,<br/>monitor.js, settings.js,<br/>bugs.js, news.js"]
    end
    N -->|"empty signal"| PS["Push services"]
    M -->|"codes"| R["Resend"]
    C -->|"short permission"| T["Cloudflare relay"]
    U -->|"newest version?"| G["GitHub"]
```

- **One process.** A single Node.js 22 process serves the built web app from `public/`, a JSON API and a WebSocket.
- **One database.** SQLite in WAL mode, through Node's built-in driver. Files are stored next to it, already encrypted.
- **Two server dependencies.** `ws` for WebSockets and `libsodium-wrappers-sumo` for the cryptography the server needs.
- **No framework.** `server.js` has its own router: a table keyed by `'METHOD /path'`.

## What the server does

| Job | Where | When |
|---|---|---|
| Accounts, sessions, contacts, groups, stories, walls | `server.js` | On each request |
| Live events (messages, typing, presence, receipts) | `server.js`, WebSocket | Immediately |
| Remove expired messages and stories | sweeper in `server.js` | Every 10 minutes. Disappearing messages when their own time is up |
| Send scheduled messages | releaser in `server.js` | Every 15 seconds |
| Daily backup, keep the newest three | `backup.js` | At start, then every day |
| Web push notifications | `push.js` | On a new message, a call, a request, or news for the team |
| Codes and notices by email, through Resend | `mail.js` | When someone asks for a code, or a password or address changes. Off without `RESEND_API_KEY` and `MAIL_FROM` |
| Ring, answer and pass on the locked signals of a call | `calls.js` | During a call, in memory only |
| Who is in a group's call, and their locked signals | `rooms.js` | During a call, in memory only |
| Permission for Cloudflare's relay, and its limit | `relay.js` | For each call. Off without `TURN_KEY_ID` and `TURN_KEY_TOKEN` |
| Security log, server log, email log, alerts and blocked addresses | `logs.js` | With each login, email, restart or error |
| What is new for the team: the bell in the portal, and who is notified | `news.js` | When a report, bug, crash, alert or error comes in |
| Live monitor samples | `monitor.js` | Every 5 seconds, in memory only |
| Ask GitHub for the newest version | `updates.js` | When someone opens Settings > About, about once an hour at most |
| Fetch the newest Android app and hand it out | `apk.js` | When someone opens the app, about once an hour at most |

## Encryption

```mermaid
sequenceDiagram
    participant A as Sender's device
    participant S as Server
    participant B as Recipient's device
    Note over A: New random key for this message.<br/>Lock the message with it.<br/>Lock that key once for each member.
    A->>S: box (locked message) and keys (one per member)
    Note over S: Stores both. Cannot open either.
    S->>B: Same box and keys (WebSocket)
    Note over B: Opens her own key, then the message.<br/>Checks sender, chat and id inside it.
```

- **Message.** XSalsa20-Poly1305 with a random key per message. The key is sealed for each member with X25519. A hash of the box is sealed with it, so one group member cannot forge a message in another member's name.
- **Password.** Argon2id turns it into two keys. One proves who you are to the server. The other unlocks your private key, which the server keeps only in locked form.
- **Forgotten password.** After login the device keeps the private key locked with a random secret that only the server has (`lib/mine.ts`, table `shares`). A code from the email releases that secret, the device opens its key and locks it with the new password. On an unknown device a new key pair is made, and contacts see it as a changed key. Messages from before a contact's change open with the contact's old key, which the device remembers together with the time it ended, so an old key cannot sign anything new.
- **Login on a device.** The private key is written to `localStorage` only as an AES-GCM box (`lib/session.ts`). Its lock is a non-extractable `CryptoKey` in IndexedDB, made at login and deleted at logout. The open key is only in the memory of the tab. The login belongs to the whole browser: a logout or a new login in one tab reaches the other tabs, and an open admin portal, at once (`watchLogin` in `state/sync.ts`).
- **Files.** Each has its own key, which travels inside the message.
- **Contacts.** Each device remembers the first key it saw for a contact. A different key later blocks the chat until you accept it. Contacts can compare a security code or scan a QR code to check the key, and mark each other as verified.

## Calls

```mermaid
sequenceDiagram
    participant A as Caller
    participant S as Server
    participant B as Contact
    A->>S: Ring (locked)
    S->>B: Ring, and a push notification
    B->>S: Answer
    B->>S: Offer (locked for the caller)
    S->>A: The same offer
    A->>S: Answer to the offer (locked)
    S->>B: The same answer
    A->>B: Sound, directly or through the relay (DTLS-SRTP)
```

- **Sound** goes over WebRTC and never through the Enclave server. The offer and the answer hold the fingerprints of the call's own keys. They are locked like a message, so neither the server nor the relay can put itself in between.
- **No address before the answer.** Ringing carries no internet address. The one who answers always makes the offer, also when the connection is made again, so the two never collide.
- **One call each.** The server keeps a call in memory: who, since when, and the locked signals, so that a device whose WebSocket dropped gets the ones it missed. A restart of the server does not end a call that is already connected.
- **The relay** (TURN) is needed when two networks do not allow a direct connection. `relay.js` asks Cloudflare for a permission that lasts an hour, for this call only, and takes it back when the call ends. It counts every call as if it used the relay, asks Cloudflare for the real use when it may, and gives no more permissions once the larger of the two reaches `TURN_GB` in 31 days, or after 8 hours of calls by one account in a day.
- **Counting.** When a call ends, `calls.js` or `rooms.js` tells the server how it ended and how long it was, without names, and `call_days` gets one more. Whether the relay was used is something only the app knows, so it says so in `call-beat` and `call-end`.
- **In the chat** a call is an ordinary locked message (`kind: call`) that the caller sends at the end.

### Group calls

- **Everyone to everyone.** Each two people in the call have a connection of their own, made and locked like a call between two. There is no server in the middle that mixes the sound, because such a server would have to be trusted with it. The price is that every device sends its sound once to each of the others, so a call holds 8 people.
- **A room, not a ring.** `rooms.js` keeps one call for each group: who is in it, who is being rung and the locked signals. It sends the whole state each time something changes, with a number that only goes up, so an old event cannot undo a newer one. The app compares it with its own connections and makes or closes what is missing.
- **Seats.** Everyone who joins gets a new random seat. A signal names both seats and the call. One that belongs to an earlier visit is dropped.
- **Who may connect.** Only members of the group at that moment. Someone who leaves or is removed is taken out of the call at once.
- **Direct or relay.** People who are contacts connect directly when they can. Two members who are not contacts connect only through the relay, if the server has one, so that a group does not show your internet address to strangers. On a server without a relay they connect directly.
- **After a restart** of the server the connections stay, and the apps tell the server again who is there.
- **The relay's use** is counted for each pair in the call.
- **In the chat** the last one to leave sends the line with the length and the number of people.

## Data model

SQLite `PRAGMA user_version` is the schema version. `upgrade()` in `db.js` runs the steps a database has not had yet, and `fillGaps` adds columns and tables only if they are missing. Two branches must not use the same version number.

```mermaid
erDiagram
    users ||--o{ sessions : has
    users ||--o{ chat_members : joins
    chats ||--o{ chat_members : has
    chats ||--o{ msgs : holds
    msgs ||--o{ reactions : gets
    msgs ||--o{ edits : keeps
    chats ||--o{ pins : has
    users ||--o{ stories : posts
    stories ||--o{ story_views : has
    chats ||--o{ notes : has
    notes ||--o{ note_marks : has
    users }o--o{ users : links
```

| Area | Tables |
|---|---|
| Accounts | `users`, `sessions` (with when it started and which browser), `invites`, `meta`, `codes` (hashed codes by email, one day), `shares` (the server's half for each known device), `mails` (how many were sent each day), `mail_log` (kind, account and result of each email, 30 days) |
| Contacts | `links` (a < b, with a state and who started it), `reports` (open while `done` is empty, then `done_by`, `how`, `days` and `why` say how it ended. Deleted 180 days after that) |
| Chats | `chats`, `chat_members` (with `read_id` and `delivered_id`) |
| Messages | `msgs` (unique on sender and `cid`, so a resend does not duplicate), `reactions`, `edits`, `pins`, `hidden`, `votes`, `opened`, `scheduled` |
| Files | `files` |
| Groups | `group_links`, `group_requests` |
| Stories | `stories`, `story_views` |
| Walls | `notes`, `note_marks` |
| Admin portal | `security_log` (logins, wrong passwords and changes, with the IP address, 30 days), `server_log` (restarts, backups and errors, 30 days), `blocks` (blocked addresses), `seen` (alerts someone has looked at), `admin_log` (who did what, 180 days), `days` (one row of counts for each day, 400 days), `hours` (the same for each hour, 3 days), `call_days` (calls for each day, one row for calls between two and one for groups: how they ended, their total length and how many used the relay, 400 days), `staff_notes`, `staff_news` (which open reports, bugs, crashes, alerts and problems are known, and since when), `news_seen` (who has seen which). The kinds of news someone turned off are in `users.news_off`. The role is in `users.role`, and the end and reason of a suspension in `users.suspended_until` and `users.suspended_why` |
| Reported problems | `bugs` (place, text, device details, state, answer), `bug_pictures` (one screenshot each). Both are deleted 90 days after a report is finished, or with the account. `same` points to the first report of the same problem, which holds the answer. `crashes` has one row for each error, with a count and without an account |
| Sync and push | `events`, `runs`, `push_subs`, `things` (each person's nicknames, folders and wallpapers, locked with their own key, with a version number) |

## API

JSON over HTTPS, all under `/api/`. Everything except `info`, `app`, `salt`, `signup-code`, `signup`, `login`, `forgot`, `forgot-code`, `reset` and `logout` needs a signed-in session.

| Area | Requests |
|---|---|
| Forgotten password and email | `signup-code`, `forgot`, `forgot-code`, `reset`, `email-code`, `email-set`, `my-device` |
| Account | `salt`, `signup`, `login`, `logout`, `me`, `password`, `profile`, `things`, `privacy`, `devices`, `device-end`, `my-log`, `delete-account` |
| Messages | `send`, `messages`, `edit`, `edits`, `react`, `delete`, `hide`, `clear`, `pin`, `read`, `open`, `schedule`, `scheduled`, `unschedule`, `timer`, `vote` |
| Files | `file`, `files` (one chat's files, 50 at a time, by date or size), `storage` (how much each chat uses) |
| Groups | `group`, `group-settings`, `group-link`, `join-group`, `group-decline`, `leave` |
| Contacts | `find`, `request`, `accept`, `connect`, `invite`, `unlink`, `block`, `report` |
| Reported problems | `bug`, `bugs`, `bug-picture`, `bugs-seen`, `bug-delete`, `crash`. For the owner and admins: `admin-bugs`, `admin-bug-picture`, `bug-take`, `bug-answer`, `bug-join`, `admin-crashes`, `crash-fixed`, `crash-delete` |
| Stories | `stories`, `story`, `story-seen`, `story-delete` |
| Walls | `walls`, `wall`, `note`, `note-mark`, `note-delete` |
| Admin portal | `admin-open`, `admin-close`, `admin`, `admin-live`, `admin-accounts`, `admin-account`, `admin-activity`, `admin-security`, `admin-server-log`, `admin-mails` (one page at a time, with a search), `admin-insights`, `admin-monitor`, `admin-settings`, `admin-export`, `admin-photos`, `block-ip`, `unblock-ip`, `alert-seen`, `news-seen`, `news-choice`, `show-email`, `take-report`, `dismiss`, `admin-reports-done`, `report-again`, `suspend`, `log-out-user`, `remove`, `staff-note`, `staff-note-delete`, `join-mode`, `cancel-invite`, `cancel-invites`, `announce`, `backup-now`, `role`, `hand-over` |
| Calls | `call-ring`, `call-answer`, `call-signal`, `call-beat`, `call-road`, `call-end`, `call-now` |
| Group calls | `room-join`, `room-signal`, `room-beat`, `room-road`, `room-ring`, `room-hush`, `room-leave` |
| Push and version | `push`, `test-notification`, `about`, `app` (the newest Android app; the file itself is `/enclave.apk`) |

The admin portal (`/admin`) is a second React app in `web/src/admin`, with its own files (`admin.html`, `admin.js`, `admin.css`). The chat app does not load any of it, and the service worker leaves it out, so nobody downloads it without opening it. Its styles are in `admin/style`, and every colour, for dark and light, is in `tokens.css` there. The graphs are drawn as SVG, without a chart library. PDF and Excel files are made in the browser with jsPDF and write-excel-file, which are only downloaded when someone makes such a file. `admin.js` holds just the start, because the files share code through `admin-portal.js`: a file that imported `admin.js` itself would start the portal a second time. `admin-open` takes the password key again and opens the admin requests for that one login. They close 15 minutes after the last admin request, on `admin-close`, and when the server restarts.

The server checks the role on every admin request (`requireStaff` in `server.js`): owner, admin or moderator. The portal hides what a role cannot do, but it is the server that refuses it. It locks after 10 minutes without use.

An open portal keeps one connection open (`admin-live`, server-sent events). It carries only the signal that something changed, never what. The portal then asks for the newest state and sends the tags of the parts it already has, and the server answers with only the parts that are different. If the connection does not work, the portal asks once a minute. Pages that were opened before are kept in memory, so they appear at once, and are forgotten when the portal locks. `portal.js` reads the lists page by page and keeps the counts for the graphs of logins and busy hours for 30 seconds.

`monitor.js` takes a sample every 5 seconds and keeps the last hour in memory, 720 samples. Nothing is written to the disk. A sample holds counts and times only, never an account or an address. The Live monitor page asks for new samples every 5 seconds while it is open and visible, and gets only those it does not have yet. `settings.js` holds the limits the owner can change. Only the changed ones are saved, in the `limits` row of `meta`; the others come from the environment.

`logs.js` writes the three logs and works out the alerts from them: 15 wrong passwords in a day from one address, or for one account from several addresses, and a team member who logs in on a new device or sets a new password by email. If a log cannot be written, for example because the disk is full, the login itself still works.

`news.js` compares what is open now with `staff_news`. New entries are added and the team members who may see them are woken, and entries that are finished are removed, together with who has seen them. Something older than 10 minutes appears in the bell without a notification, so that an update does not ring for old reports. Each person gets at most one push for each kind in a set time, and one more at the end of it if something new came in between.

A request that changes something is a `POST`, must come from the same website, and is limited in number where it could be abused. `test/injection.test.js` attacks every one of them.

The WebSocket carries these events to the client: `hello`, `chats`, `members`, `things`, `pins`, `presence`, `typing`, `receipt`, `read`, `deleted`, `hidden`, `answer`, `stories`, `note`, `note-gone`, `announcement`, `call`, `rooms`, `room`, `room-signal`.

## Sync and offline

- The server keeps a change log (`events`), a number for the latest change to each chat and account. A device that comes back asks for changes after the number it has, and gets only those.
- The device keeps the last 50 messages of up to 40 chats, still encrypted, and the messages not yet sent. Logging out deletes both.
- Files that were opened or sent stay on the device too (`lib/shelf.ts`, up to 200 MB, oldest out first), as the same encrypted bytes the server has. They are written when the browser is idle, and files over 400 KB are decrypted in a worker (`file-worker.js`), so scrolling stays smooth. A damaged copy is downloaded again.
- Nicknames, folders and wallpapers are merged on the device (`lib/things.ts`): each entry carries the time it changed, and the later one wins. The server refuses a write that is not based on its newest version, so the device reads, merges and tries again.
- A message has a client-made `cid`. Sending it twice stores it once.
- The service worker (`sw.js`) keeps the app's own files on the device, so Enclave opens at once. The app looks for a new version when it reconnects or comes back to the front, at most once a minute. It changes over by itself only when nothing unsent would be lost, and shows a strip otherwise.

## The web app

The source is in `web/src`:

| Folder | Holds |
|---|---|
| `lib/` | Encryption, camera, making photos and videos smaller, network, gestures, vibration, emoji, stickers, games, animations |
| `state/` | The Zustand store, sync, outbox, offline cache, stories, walls, games, notifications |
| `screens/` | Login, chat list, chat, composer, stories, wall |
| `admin/` | The admin portal, built on its own |
| `welcome/` | The page for new visitors, built on its own |
| `dialogs/` | Settings, About, camera, contacts, groups, polls, photos, story viewer, wall notes |
| `ui/` | Characters, buttons, dialogs, games, QR codes |

`public/` is what `npm run build` makes from `web/`. The server and the Docker image use only `public/`, so it is committed together with the source.

### The page for new visitors

`/welcome` shows what Enclave is to someone who has never used it. It is a page of its own, so its libraries (Motion, Lenis, Lottie, Tailwind CSS) never reach the app:

- **Its own files.** Everything is named `welcome*`. The service worker does not download it with the app, and a change to it does not make installed apps update. The Lottie player loads only when an animation is needed.
- **Who sees it.** `web/public/theme.js` decides before anything is drawn. A browser with nothing saved by Enclave, no service worker and no installed app goes from `/` to `/welcome`. Everyone else stays in the app.
- **Why not on the server.** Invite and message links carry their secret after `#`, and browsers never send that part. The server could not tell an invited person from a visitor. An address with a `#` always opens the app, and the buttons on the page use `/#app`.
- **Nothing is sent.** The message to try out is locked and opened in the page itself, with a key used once. It is a demonstration, not the app's own encryption.

## Deployment

- **Home server.** Docker, with Cloudflare Tunnel or Tailscale Funnel in front of port 3000, which is open only to the computer itself. `update.sh` updates by hand. `auto-update.sh` checks `main` every 5 minutes, builds the new version beside the running one, runs the server tests in a container without a network, backs up, switches over, and goes back if Enclave does not answer.
- **VPS.** `docker compose up -d --build`, with Caddy for HTTPS.
- **Settings** are environment variables, listed in [Running a server](server.md#settings).

## Decisions and trade-offs

| Choice | Gain | Cost |
|---|---|---|
| One process, one SQLite file | Easy to run, back up and understand | Suits hundreds of people, not thousands. One point of failure |
| A random key per message, sealed for each member | Works the same for chats and groups | Larger messages in big groups. No forward secrecy |
| Built `public/` committed to git | The server needs no build step | Merge conflicts in built files. A stale build can ship |
| The server sees metadata | It can enforce timers, admins, slow mode and story audiences | Less private than Signal |
| Own HTTP router | Almost no dependencies | A long `server.js`. Every new route is hand-checked |
| The web app's code comes from the server | Nothing to install | A taken-over server could change the code |

## Limits

These come from the code, not from a load test.

| What | Limit |
|---|---|
| Accounts | 2,000, set by `MAX_USERS` |
| Files | 25 MB each. 500 MB per person (`MAX_USER_MB`) and 5,000 MB in total (`MAX_STORAGE_MB`) |
| Text (messages, earlier versions, votes and so on) | The same two limits again, counted apart from files |
| Free disk space | Nothing new is stored when less than 100 MB is left. Reading, logging in and deleting still work |
| Changes to one message | 50 |
| Contacts per person | 500 |
| People in a group | 64 |
| Groups | 20 new ones an hour, and 50 that one person owns |
| Pinned messages in a chat | 3 |
| Calls | Two people, or up to 8 in a group. One call at a time for each account and each group, 40 tries in 10 minutes. The relay stops at `TURN_GB` in 31 days, and for one account after 8 hours in a day |
| Stories per person at one time | 30 |
| Notes on a wall | 50 |
| A sealed letter | Up to about ten years |

- The owner can change the limits for accounts, files and text, and how long messages stay, on the Settings page of the portal. The values above apply until then.
- Messages are removed after `MESSAGE_DAYS` (default 7), stories after 24 hours. Notes on a wall stay until someone takes them down. A photo on a wall keeps its file for as long as it is up; the file is deleted when the photo is replaced or taken down.
- A sealed letter is stored apart from its envelope (`notes.letter`, `notes.opens`). Until `opens`, `GET /api/wall` and the `note` event leave the letter out for everyone but its writer. `GET /api/walls` tells the client when the next one opens.
- The code has not been audited by an outside expert.
