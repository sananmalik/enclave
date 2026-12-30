<div align="center">

<img src="docs/images/hero.svg" width="100%" alt="Enclave: what you say stays with your people. End-to-end encrypted chat for families, friends and small teams, on a server you run yourself. An animated picture: a phone shows Chats, Stories, the Wall and Calls while morning turns to night">

<br><br>

[![CI](https://github.com/sananmalik/enclave/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sananmalik/enclave/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/sananmalik/enclave?label=release&color=3056d3)](https://github.com/sananmalik/enclave/releases)
![Node.js 22.20 or later](https://img.shields.io/badge/Node.js-22.20%2B-3056d3)
![TypeScript, strict](https://img.shields.io/badge/TypeScript-strict-3056d3)
![End-to-end encrypted](https://img.shields.io/badge/encryption-end--to--end-ffc83d)
[![MIT License](https://img.shields.io/badge/license-MIT-ffc83d)](LICENSE)

**[Take a look](#take-a-look)** · **[Features](#features)** · **[Quick start](#quick-start)** · **[Put it online](#put-it-online)** · **[How it works](#how-it-works)** · **[Documentation](#documentation)** · **[Contributing](CONTRIBUTING.md)**

</div>

<br>

Everything you write, send or say in Enclave is locked on your device, and only the people it is for can open it. The server passes it on without being able to read it, and the server is yours.

<table>
<tr>
<td valign="top" width="33%"><b>Yours</b><br>Runs on a computer at home or a small VPS. Accounts and messages stay on your server.</td>
<td valign="top" width="33%"><b>Private</b><br>Messages, calls, photos, files, stories and walls are end-to-end encrypted.</td>
<td valign="top" width="33%"><b>Small</b><br>One Node.js process, one SQLite file, two server dependencies.</td>
</tr>
<tr>
<td valign="top"><b>Everywhere</b><br>Any modern browser. Installs on phones and computers, with no app store.</td>
<td valign="top"><b>Offline too</b><br>Recent chats and opened files are there at once. What you write goes out when you are back.</td>
<td valign="top"><b>With a face</b><br>Everyone draws a character. It sleeps while they are away and laughs at a joke.</td>
</tr>
</table>

### New in 7.2

- **Voice calls in a group**, for up to 8 people. Join late, leave, and come back.
- **Calls has its own place in the menu**: who can talk now, what you missed, and every call with a friend.
- **Report a problem** from inside the app, and read the team's answer there.
- **A page for new visitors** that shows what Enclave is before they sign up.

Everything else is on the [releases page](https://github.com/sananmalik/enclave/releases).

## Take a look

<img src="docs/images/tour-chat.webp" alt="Chats with a face. Everyone is a character: awake while they are online, asleep while they are away. A group chat with a photo and a poll">

<br>

<img src="docs/images/tour-calls.webp" alt="Call, and just talk. With one friend, or with up to 8 in a group, and every call is end-to-end encrypted. A group call on a computer, a call between two on a phone, and the Calls page">

<br>

<img src="docs/images/tour-stories.webp" alt="Stories for one day, for the contacts you choose. Ludo inside the chat, where your character is your piece">

<br>

<img src="docs/images/tour-wall.webp" alt="A wall for what should stay: notes, photos, lists, countdowns and sealed letters that do not scroll away">

<br>

<img src="docs/images/tour-devices.webp" alt="No app store needed. It installs from the browser on Android, iPhone, Windows, Mac and Linux. The home screen on a computer, and on two phones in light and dark mode">

<br>

<img src="docs/images/tour-admin.webp" alt="A portal for whoever runs the server: accounts, reports, crashes, security alerts, a live monitor and backups. It never shows a message">

<details>
<summary><b>More screens, one by one</b></summary>
<br>
<table>
<tr>
<td width="50%"><img src="docs/images/home.webp" alt="The home screen, with new messages first on coloured cards"><br><sub>Home</sub></td>
<td width="50%"><img src="docs/images/chat.webp" alt="A group chat with a photo and a live poll"><br><sub>A group chat</sub></td>
</tr>
<tr>
<td><img src="docs/images/calls.webp" alt="The Calls page: who can talk now, a missed call, and the calls of this week"><br><sub>Calls</sub></td>
<td><img src="docs/images/group-call.webp" alt="A call with six people in a circle around a lantern"><br><sub>A call in a group</sub></td>
</tr>
<tr>
<td><img src="docs/images/stories.webp" alt="Stories as tall cards"><br><sub>Stories</sub></td>
<td><img src="docs/images/wall.webp" alt="A shared wall with notes, photos, a sealed letter, a list and countdowns"><br><sub>A wall</sub></td>
</tr>
<tr>
<td><img src="docs/images/ludo.webp" alt="A game of Ludo on the full screen"><br><sub>Ludo</sub></td>
<td><img src="docs/images/portal.webp" alt="The Overview of the admin portal"><br><sub>The admin portal</sub></td>
</tr>
</table>
</details>

<div align="center"><sub>The names, messages and numbers in these pictures are made up.</sub></div>

## Features

| Area | What you get |
|---|---|
| **Messages** | Replies, reactions, editing, voice notes, stickers, scheduled and silent messages. Forward to several chats at once, or message yourself |
| **Photos and files** | Up to 25 MB, made smaller on your device first, with a camera, albums, view-once photos and an editor that can hide a face. The location is removed from photos and videos |
| **Groups** | Up to 64 people, with polls, mentions, admins, invite links, announcements and slow mode |
| **Stories** | Text, photos and videos for 24 hours, for the contacts you choose |
| **Wall** | Notes, photos, lists, countdowns and sealed letters that stay beside a chat |
| **Voice calls** | Between two people or up to 8 in a group, end-to-end encrypted, while you keep chatting. A page of their own shows who can talk now, missed calls and your history |
| **Games** | Tic-tac-toe and Ludo inside a chat, with every move checked by each device |
| **Your account** | Confirmed with a code by email, a new password when you forget it, and old messages that open again on your own device |
| **Privacy** | Disappearing messages, app lock with a PIN, fingerprint or face, contact verification, hidden online status and logged-in devices |
| **Feels like an app** | Share into a chat from other apps, unread count on the icon, gestures, notifications, dark mode and six colour themes |
| **When something is wrong** | Report a problem from the app, with a screenshot if you like, and read the answer there. Nothing is sent by itself |
| **For whoever runs it** | An admin portal with three roles, graphs, a live monitor, security alerts, logs, PDF and Excel reports. Daily backups with restore, and automatic updates |

The [full feature list](docs/features.md) has the details.

> [!NOTE]
> There are no video calls yet. If you forget your password, a code sent to your email lets you set a new one. Old messages come back only on a device you have used before, because nobody else has the key to them. This needs [email to be set up](docs/server.md#email) on the server.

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

Other people need an address with HTTPS. There are two ways:

| | At home | On a VPS |
|---|---|---|
| **You need** | A Linux computer that stays on, with Docker | A server with Docker |
| **Address and HTTPS** | Cloudflare Tunnel with your own domain, or Tailscale Funnel without one | Your own domain. Caddy sets up HTTPS |
| **Start it** | `sudo bash update.sh` | `docker compose up -d --build` |
| **Updates** | The same command, or by itself from GitHub | `git pull`, then the same command |

At home, neither of the two opens a port on your router. On a VPS, put your domain in a `.env` file first. [Running a server](docs/server.md) goes through each step, with email, calls, backups and every setting.

## How it works

### A message on its way

<img src="docs/images/message.svg" width="100%" alt="An animated picture with three steps. One: the message is locked on Ali's device with a new random key, and that key is locked again for each person in the chat. Two: the server passes it on. It sees who writes to whom and when, but cannot open the message. Three: it is opened on Sara's device, only with her own key. A message that was changed on the way does not open">

| The server cannot open | The server can see | Stays on your device |
|---|---|---|
| Messages, reactions, polls and games | Who talks to or calls whom, and when | Your password and unlocked private key |
| Voice calls, photos, videos, voice notes and files | Who is in which group | Reminders and archived chats |
| Stories, walls and profile photos | Usernames, names, email addresses, last seen and file sizes | Which contacts you verified, and your app lock |
| Your nicknames, folders and wallpapers | How large that is, and when it changes | Starred messages |

> [!IMPORTANT]
> The code has not been audited by an outside expert, and there is no forward secrecy. Where someone's life or freedom is at risk, use Signal. [Security and privacy](docs/security.md) lists exactly what is protected, what is not, and the known limits.

Found a security problem? Please follow the [security policy](SECURITY.md) and do not post the details in public.

### What it is made of

<img src="docs/images/parts.webp" alt="On everyone's devices: the web app, the encryption and an offline copy. They talk to your server over HTTPS and WebSocket, through a tunnel or a proxy. Your server is one Docker container with one Node.js process, a SQLite database, encrypted files and daily backups. Outside, and never with a message: Resend for codes by email, push services for an empty signal, Cloudflare to pass on locked calls if needed, and GitHub for the newest version">

| Part | Technology |
|---|---|
| Web app | React 19, TypeScript, Zustand, Vite, hand-written CSS |
| Page for new visitors | Motion, Lenis, Lottie and Tailwind CSS, in files of its own that the app never loads |
| Server | Node.js with its own HTTP module, and `ws` for live messages |
| Database | SQLite in WAL mode, through Node's built-in driver |
| Encryption | libsodium: X25519, XSalsa20-Poly1305, Argon2id |
| Voice calls | WebRTC, directly between two devices, with Cloudflare's relay for networks that do not allow it |
| Tests | Node's test runner for the server and Vitest for the web app, on every pull request, with CodeQL and a check of the packages |

[Architecture](docs/architecture.md) explains the encryption, the data model, sync, and what we gave up for a small server.

## Documentation

| Guide | For | What is in it |
|---|---|---|
| [Features](docs/features.md) | Everyone | Everything Enclave can do |
| [Phones and computers](docs/devices.md) | Everyone | Installing the app, finding your way, and fixing notifications and calls |
| [Security and privacy](docs/security.md) | Everyone | What the server can and cannot see, and the known limits |
| [Running a server](docs/server.md) | Admins | Installing, going online, updating, backups, email, calls and the admin portal |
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

Some parts come from others and keep their own licenses: the [Baloo fonts](web/public/baloo-license.txt) and the [Geist font](web/public/geist-license.txt) (SIL Open Font License), the [emoji data](web/public/emoji-license.txt) (MIT), [jsPDF](https://github.com/parallax/jsPDF), [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable) and [write-excel-file](https://gitlab.com/catamphetamine/write-excel-file) (all MIT), [Motion](https://github.com/motiondivision/motion), [Lenis](https://github.com/darkroomengineering/lenis), [Lottie](https://github.com/airbnb/lottie-web) and [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) for the page for new visitors (all MIT), and [Mediabunny](web/public/video-license.txt) (Mozilla Public License 2.0).
