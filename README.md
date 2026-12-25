<div align="center">

<img src="public/icon.svg" width="112" alt="Enclave logo">

# Enclave

**Private, end-to-end encrypted chat that runs on your own server.**

Messages, photos, voice notes and stories are locked on the sender's device.<br>Only the people they are meant for can open them. The server cannot.

[![Version 6.1.1](https://img.shields.io/badge/Version-6.1.1-ffc83d)](https://github.com/sananmalik/enclave/releases) ![Node.js 22.20+](https://img.shields.io/badge/Node.js-22.20%2B-1e2547?logo=nodedotjs&logoColor=white) ![React 19](https://img.shields.io/badge/React-19-1e2547?logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-1e2547?logo=typescript&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-built%20in-1e2547?logo=sqlite&logoColor=white) ![End-to-end encrypted](https://img.shields.io/badge/Encryption-end--to--end-ffc83d)

[Features](#features) · [Quick start](#quick-start) · [Put it online](#put-it-online) · [How it works](#how-it-works) · [Documentation](#documentation)

<img src="docs/images/home.webp" alt="The home screen: every person and group is a character, and new messages appear as speech bubbles">

</div>

Everyone in Enclave is a character. It is awake while that person is online, asleep while they are away, and speaks up when there is a new message.

## Why Enclave

- **Yours.** It runs on a computer at home or a small VPS. Accounts and messages stay on your server.
- **Private.** Everything you write or send in a chat is encrypted before it leaves your device.
- **Small.** One Node.js process, one SQLite file, two server dependencies.
- **On every device.** Any modern browser, installable on phones and computers from the browser.
- **Offline too.** Recent chats open without internet, and what you write is sent when you are back.

## A look inside

| Stories | A story in the sender's own voice |
|---|---|
| ![Stories as pentagon windows, with a lit segment for each new story](docs/images/stories.webp) | ![A text story, spoken by the sender's character](docs/images/story.webp) |
| **Group chat with a poll** | **Dark mode** |
| ![A group chat with a poll and its votes](docs/images/chat.webp) | ![The same chat in dark mode](docs/images/dark.webp) |
| **Stickers** | **Login** |
| ![The sticker tray](docs/images/stickers.webp) | ![The login page](docs/images/login.webp) |
| **Tic-tac-toe in a chat** | **Ludo for 2 to 4 players** |
| ![Tic-tac-toe with each player's character as their piece](docs/images/tictactoe.webp) | ![A finished Ludo game on the full screen](docs/images/ludo.webp) |

<div align="center">

**On a phone**

<img src="docs/images/phone-home.webp" width="24%" alt="Chats on a phone"> <img src="docs/images/phone-stories.webp" width="24%" alt="Stories on a phone"> <img src="docs/images/phone-story.webp" width="24%" alt="A photo story on a phone"> <img src="docs/images/phone.webp" width="24%" alt="A group chat on a phone">

<sub>The names and messages in these pictures are made up.</sub>

</div>

## Features

### Messages

- Direct chats and groups with replies, reactions, forwarding and editing. Earlier versions of an edited message are kept
- React with any of 1,849 emoji, and find them by name. Tap a reaction to see who gave it
- Photos, videos and files up to 25 MB, with progress, time left and cancel
- Photos and videos are made smaller on your device before they are encrypted, so a large video from a phone can still be sent. Choose the quality: data saver, standard, high or original. The size is shown before sending, and the location is removed
- Take a photo from the message bar: switch camera, zoom, turn on the light where the phone allows it, and add more photos before sending
- Photos and videos sent together show as one album. On a phone, swipe between them, pinch to zoom and pull down to close
- Voice notes: one click or tap to record, then pause, listen or send. On a phone you can also hold the button and let go to send. Drag along the wave to move, and play at 1x, 1.5x or 2x
- View-once photos, which the server deletes once everyone has opened them
- Sixteen stickers, text hidden as a spoiler, silent messages and scheduled messages
- Typing, online and last seen, with sent, delivered and seen ticks

### Stories

- Text on a colour, a photo or a video, in a tab of their own, for 24 hours
- One lit segment on a person's window for each story you have not seen
- A new question every day to help you start, and one button that plays every new story
- Contacts without a story sit in their own windows, asleep when they are offline; tap one to open the chat
- Choose who can see them, see who watched and what they reacted with, and reply or react in the chat

### Wall

- A shared wall for every chat and group, for the things that should not scroll away: notes, photos, lists and countdowns
- Seal a letter in an envelope and choose when it opens. Until then the server gives it to no one but its writer
- Anyone can tick a list or add to it, and each tick shows the face of whoever did it
- Hold a note and move it; everyone sees the new order at once
- React to a note, change your own, or take it down

### Groups

- `@name` and `@everyone`, with a button that jumps to the message that mentions you
- Live polls with up to ten answers, more than one choice if you allow it, and a closing time
- Admins, a description, and up to three pinned messages (in direct chats too)
- Invite links with a QR code, where admins approve each request
- Announcement groups where only admins send, and slow mode

<details>
<summary><b>Finding things and keeping order</b></summary>
<br>

- Search in one chat or in all of them, and `Ctrl K` to go anywhere
- Copy a link to one message. Whoever is in that chat taps it and lands on the message
- A large or a compact chat list
- Folders such as Family, Uni or Work, starred messages, an archive, and chats kept at the front
- Nicknames, a wallpaper per chat, unread marks and reminders on messages
- A button that jumps to the first unread message
- Export a chat as a text file

</details>

<details>
<summary><b>Privacy controls</b></summary>
<br>

- Disappearing messages: 1 hour, 1 day or 7 days, set per chat
- Hide your online status, last seen, read receipts or "typing…". If you hide your online status, last seen or read receipts, you cannot see them for others either
- App lock with a PIN
- Verify a contact by comparing a security code or a QR code, and a mark shows who you have verified
- See every device that is logged in to your account, and log out one or all of the others
- Delete for yourself or for everyone, one message or many. Deleting for everyone erases the content from the server and leaves "This message was deleted"
- Contacts by username, invite link or QR code, with requests, block and report. There is no public member list
- Link cards are made from the link itself, so no website is contacted

</details>

<details>
<summary><b>On every device</b></summary>
<br>

- Light and dark mode, six colour themes, a pure black mode for AMOLED screens and four text sizes, and notifications
- A few words about yourself on your profile
- Set a mood: happy, tired, busy, chai break or rainy day. Your character shows it to your contacts for as long as you choose
- Characters react: they look up while typing, talk with a voice note and laugh at a joke. They wear a party hat on a birthday, and a moon and star appear on Eid
- Play Tic-tac-toe or Ludo inside a chat. Ludo is for 2 to 4 players, and every device checks each move and dice roll
- Snow and a snowman on the home screen in winter, and stars in dark mode. Both can be turned off
- An About page with the installed version and whether a newer one is out
- Draw your own character: eyes, mouths, hats and colours. It is encrypted like the rest of your profile
- See how much space saved chats take on the device, and clear them
- A Notifications page that shows what is switched off on this device, with a button to fix it and a test sent by your server
- Choose what downloads by itself: photos, videos, voice notes, and documents and other files. Photos and voice notes are on at first
- A setting to use less data: nothing loads until you tap it
- Drop files straight into a chat on a computer

</details>

<details>
<summary><b>For whoever runs the server</b></summary>
<br>

- An admin page, open or invite-only sign-up, and reports
- Daily backups with restore, and automatic message deletion
- One command to install and update, or automatic updates from GitHub

</details>

**What it does not do:** there are no voice or video calls, and a forgotten password cannot be reset, because the password is what unlocks your messages.

## Quick start

You need [Node.js](https://nodejs.org) 22.20 or later.

```bash
git clone https://github.com/sananmalik/enclave.git
cd enclave
npm install
npm start
```

Open http://localhost:3000 and create an account with the invite code shown in the terminal. The first account is the admin. To see both sides of a chat, open a private window and create a second account.

## Put it online

**At home**, with Docker and Tailscale Funnel:

```bash
sudo bash update.sh
sudo tailscale funnel --bg 3000
```

`update.sh` also installs later versions. It makes a backup first, keeps all accounts and messages, and goes back to the old version if the new one does not start.

To let the server test and install every push to `main` by itself ([how it works](docs/server.md#automatic-updates-from-github)):

```bash
sudo bash auto-update.sh on
```

**On a VPS**, with Docker Compose and your own domain. HTTPS is set up for you:

```bash
echo "DOMAIN=chat.example.com" > .env
docker compose up -d --build
```

[Running a server](docs/server.md) covers the first login, backups, restoring and every setting.

## How it works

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

- **Files** are encrypted with their own key, which travels inside the message.
- **Passwords** never leave the device. Argon2id turns a password into two separate keys: one proves who you are to the server, the other unlocks your private key.
- **The server does see** who talks to whom, when, and who is in which group.

> [!IMPORTANT]
> The code has not been audited by an outside expert. [Security and privacy](docs/security.md) lists exactly what is protected, what is not, and the known limits.

### Built with

| Part | Technology |
|---|---|
| Web app | React 19, TypeScript, Zustand, Vite, hand-written CSS |
| Server | Node.js with its own HTTP module, and `ws` for live messages |
| Database | SQLite in WAL mode, through Node's built-in driver |
| Encryption | libsodium: X25519, XSalsa20-Poly1305, Argon2id |
| Smaller videos | WebCodecs, with Mediabunny |
| Hosting | Docker, with Tailscale Funnel at home or Caddy on a VPS |
| Tests | Node's test runner for the server, Vitest for the web app |

## Development

Keep the server running with `npm start`. In a second terminal, start the web app with live reload and open the address it prints:

```bash
cd web
npm install
npm run dev
```

| Command | Where | What it does |
|---|---|---|
| `npm test` | main folder | Tests the server |
| `npm test` | `web/` | Tests the web app |
| `npm run build` | `web/` | Checks types, runs the web tests and rebuilds `public/` |

<details>
<summary><b>Project structure</b></summary>

```
server.js        HTTP, WebSocket, accounts, chats, stories, files
updates.js       Version check for Settings > About
db.js            Database tables and upgrades from older versions
backup.js        Daily backups
push.js          Notifications for the web app
web/src/
  lib/           Encryption, media, network, animations
  state/         App data, sync, sending, stories, notifications
  screens/       Login, chat list, stories, chat, composer
  dialogs/       Settings, contacts, groups, photos, story viewer
  ui/            Characters, buttons, icons, dialogs
public/          What web/ builds into. Not edited by hand
test/, web/test/ Tests
```

</details>

Comments and test names in the code are in Roman Urdu.

## Documentation

| Guide | What is in it |
|---|---|
| [Architecture](docs/architecture.md) | The parts, encryption, data model, API, sync and design trade-offs |
| [Running a server](docs/server.md) | Installing, updating, backups and settings |
| [Phones and computers](docs/devices.md) | Installing the app, and notifications |
| [Security and privacy](docs/security.md) | What the server can and cannot see, and the known limits |

## Team

Enclave is a semester project for Web Technologies by **Sanan Malik**, **M. Zeeshan** and **Naveed Ahmed**.

The commit history holds every version, from 1.0 (then called Baithak) to today.
