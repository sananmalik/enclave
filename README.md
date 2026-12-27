<div align="center">

<img src="docs/images/hero.webp" alt="Enclave: private chat on your own server. The home screen on a computer, and a group chat on a phone">

<br><br>

**End-to-end encrypted chat for families, friends and small teams, on a server you run yourself.**

[![CI](https://github.com/sananmalik/enclave/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sananmalik/enclave/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/sananmalik/enclave?label=release&color=3056d3)](https://github.com/sananmalik/enclave/releases)
![Node.js 22.20 or later](https://img.shields.io/badge/Node.js-22.20%2B-3056d3)
![TypeScript, strict](https://img.shields.io/badge/TypeScript-strict-3056d3)
![End-to-end encrypted](https://img.shields.io/badge/encryption-end--to--end-ffc83d)
[![MIT License](https://img.shields.io/badge/license-MIT-ffc83d)](LICENSE)

[Quick start](#quick-start) · [Features](#features) · [Put it online](#put-it-online) · [Security](#security) · [Documentation](#documentation) · [Team](#team) · [Contributing](CONTRIBUTING.md)

</div>

---

Everything you write or send in Enclave is locked on your device, and only the people it is for can open it. The server passes it on without being able to read it.

Everyone is a character: awake while they are online, asleep while they are away, and speaking up when there is a new message.

| Why Enclave | |
|---|---|
| **Yours** | Runs on a computer at home or a small VPS. Accounts and messages stay on your server |
| **Private** | Messages, photos, files, stories and walls are end-to-end encrypted |
| **Small** | One Node.js process, one SQLite file, two server dependencies |
| **Everywhere** | Any modern browser. Installs on phones and computers, with no app store |
| **Fast** | Photos, videos and files you have opened once open again at once, without using data |
| **Offline too** | Recent chats open without internet, and what you write is sent when you are back |
| **The same on every device** | Nicknames, folders and wallpapers follow you, locked with your own key |

## A look inside

<img src="docs/images/wall.webp" alt="A shared wall with notes, photos, a sealed letter, a shopping list and two countdowns">

| Group chat with a poll | The same chat in dark mode |
|---|---|
| ![A group chat with a photo and a live poll](docs/images/chat.webp) | ![The group chat in dark mode](docs/images/dark.webp) |
| **Stories** | **A story in the sender's own voice** |
| ![Stories as pentagon windows, with a lit segment for each new story](docs/images/stories.webp) | ![A text story, spoken by the sender's character](docs/images/story.webp) |
| **Tic-tac-toe inside a chat** | **Ludo for 2 to 4 players** |
| ![Tic-tac-toe with each player's character as their piece](docs/images/tictactoe.webp) | ![A Ludo game on the full screen](docs/images/ludo.webp) |

<div align="center">

<img src="docs/images/phone-home.webp" width="19%" alt="Chats on a phone"> <img src="docs/images/phone.webp" width="19%" alt="A group chat on a phone"> <img src="docs/images/phone-wall.webp" width="19%" alt="A wall on a phone"> <img src="docs/images/phone-stories.webp" width="19%" alt="Stories on a phone"> <img src="docs/images/phone-story.webp" width="19%" alt="A photo story on a phone">

<sub>The names and messages in these pictures are made up.</sub>

</div>

## Features

| Area | What you get |
|---|---|
| **Messages** | Replies, reactions, editing, forwarding, voice notes, stickers, scheduled and silent messages |
| **Photos and files** | Up to 25 MB, made smaller on your device first, with a camera, albums and view-once photos. The location is removed from photos and videos |
| **Photo editor** | Crop, draw, write, add emoji, and hide a face or a card number before you send |
| **Storage** | One page for each chat's photos, files and links, to see what takes space, save it or delete it |
| **Groups** | Up to 64 people, with polls, mentions, admins, invite links, announcements and slow mode |
| **Stories** | Text, photos and videos for 24 hours, for the contacts you choose |
| **Wall** | Notes, photos, lists, countdowns and sealed letters that stay beside a chat |
| **Games** | Tic-tac-toe and Ludo inside a chat, with every move checked by each device |
| **Your account** | Confirmed with a code by email, a new password when you forget it, and old messages that open again on your own device |
| **Privacy** | Disappearing messages, app lock with a PIN, fingerprint or face, contact verification, hidden online status and logged-in devices |
| **Feels like an app** | Share into a chat from other apps, unread count on the icon, gestures, notifications, dark mode and six colour themes |
| **For whoever runs it** | An admin portal for a small team, with live graphs, a live monitor of the server, reports as PDF and Excel, server health, security alerts, logs of logins, errors and emails, accounts, reports, invite links, roles, notes and announcements. Open or invite-only sign-up, daily backups with restore, and automatic updates |

The [full feature list](docs/features.md) has the details.

> [!NOTE]
> There are no voice or video calls. If you forget your password, a code sent to your email lets you set a new one. Old messages come back only on a device you have used before, because nobody else has the key to them. This needs [email to be set up](docs/server.md#email) on the server.

## Quick start

You need [Node.js](https://nodejs.org) 22.20 or later.

```bash
git clone https://github.com/sananmalik/enclave.git
cd enclave
npm install
npm start
```

1. Open http://localhost:3000.
2. Create an account with the invite code shown in the terminal. The first account is the owner of the server.
3. To see both sides of a chat, open a private window and create a second account.

## Put it online

| | At home | On a VPS |
|---|---|---|
| **You need** | A computer that stays on, Docker, Tailscale | A server with Docker, and a domain |
| **HTTPS** | Tailscale Funnel | Caddy, set up for you |
| **Backups** | Daily, with a restore script | Daily, in a Docker volume |
| **Updates** | One command, or by itself from GitHub | `git pull` and build again |

**At home:**

```bash
sudo bash update.sh
sudo tailscale funnel --bg 3000
```

**On a VPS:**

```bash
echo "DOMAIN=chat.example.com" > .env
docker compose up -d --build
```

[Running a server](docs/server.md) covers the first login, updates, backups and every setting.

## Security

```mermaid
sequenceDiagram
    participant A as Ali's device
    participant S as Server
    participant B as Sara's device
    Note over A: Locks the message with a new random key,<br/>then locks that key for each person in the chat
    A->>S: Encrypted message and locked keys (HTTPS)
    Note over S: Stores it. Cannot open it
    S->>B: The same encrypted data (WebSocket)
    Note over B: Opens her key, then the message
    B->>S: Delivered, seen
    S->>A: Ticks
```

| The server cannot open | The server can see | Stays on your device |
|---|---|---|
| Messages, reactions, polls and games | Who talks to whom, and when | Your password and unlocked private key |
| Photos, videos, voice notes and files | Who is in which group | Reminders and archived chats |
| Stories, walls and profile photos | Usernames, names, email addresses, last seen and file sizes | Which contacts you verified, and your app lock |
| Your nicknames, folders and wallpapers | How large that is, and when it changes | Starred messages |

> [!IMPORTANT]
> The code has not been audited by an outside expert, and there is no forward secrecy. Where someone's life or freedom is at risk, use Signal. [Security and privacy](docs/security.md) lists exactly what is protected, what is not, and the known limits.

Found a security problem? Please follow the [security policy](SECURITY.md) and do not post the details in public.

## Built with

| Part | Technology |
|---|---|
| Web app | React 19, TypeScript, Zustand, Vite, hand-written CSS |
| Server | Node.js with its own HTTP module, and `ws` for live messages |
| Database | SQLite in WAL mode, through Node's built-in driver |
| Encryption | libsodium: X25519, XSalsa20-Poly1305, Argon2id |
| Smaller videos | WebCodecs, with Mediabunny |
| Hosting | Docker, with Tailscale Funnel at home or Caddy on a VPS |
| Tests | Node's test runner for the server, Vitest for the web app, both on every pull request, with CodeQL and a check of the packages |

## Documentation

| Guide | For | What is in it |
|---|---|---|
| [Features](docs/features.md) | Everyone | Everything Enclave can do |
| [Phones and computers](docs/devices.md) | Everyone | Installing the app, gestures, and fixing notifications |
| [Security and privacy](docs/security.md) | Everyone | What the server can and cannot see, and the known limits |
| [Running a server](docs/server.md) | Admins | Installing, updating, backups and settings |
| [Architecture](docs/architecture.md) | Developers | Encryption, data model, API, sync and design trade-offs |
| [Contributing](CONTRIBUTING.md) | Developers | Setting up, project structure, checks and pull requests |

What changed in each version is on the [releases page](https://github.com/sananmalik/enclave/releases).

## Team

Enclave, first called Baithak, is a semester project for Web Technologies. The three of us planned, built and tested it together, as equal partners.

<table align="center">
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Zee-hub-496"><img src="docs/images/team-zeeshan.webp" width="110" alt="Zeeshan's character"></a><br>
<b>M. Zeeshan</b><br>
<sub><a href="https://github.com/Zee-hub-496">@Zee-hub-496</a></sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Nav33dCodes"><img src="docs/images/team-naveed.webp" width="110" alt="Naveed's character"></a><br>
<b>Naveed Ahmed</b><br>
<sub><a href="https://github.com/Nav33dCodes">@Nav33dCodes</a></sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/sananmalik"><img src="docs/images/team-sanan.webp" width="110" alt="Sanan's character"></a><br>
<b>Sanan Malik</b><br>
<sub><a href="https://github.com/sananmalik">@sananmalik</a></sub>
</td>
</tr>
</table>

<div align="center"><sub>In alphabetical order.</sub></div>

## License

Enclave is open source under the [MIT License](LICENSE). You may use, change and share it, as long as you keep the copyright notice.

Copyright © 2026 M. Zeeshan, Naveed Ahmed and Sanan Malik.

Some parts come from others and keep their own licenses: the [Baloo fonts](web/public/baloo-license.txt) (SIL Open Font License), the [emoji data](web/public/emoji-license.txt) (MIT), [jsPDF](https://github.com/parallax/jsPDF), [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable) and [write-excel-file](https://gitlab.com/catamphetamine/write-excel-file) (all MIT), and [Mediabunny](web/public/video-license.txt) (Mozilla Public License 2.0).
