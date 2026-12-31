# Running a server

[Documentation](README.md) / Running a server

- [Choose where to run it](#choose-where-to-run-it)
- [Install or update on a home server](#install-or-update-on-a-home-server)
- [Give your home server an address](#give-your-home-server-an-address)
- [Automatic updates from GitHub](#automatic-updates-from-github)
- [Install on a VPS with a domain](#install-on-a-vps-with-a-domain)
- [Backups](#backups)
- [Settings](#settings)
- [Email](#email)
- [Calls](#calls)
- [When something is wrong](#when-something-is-wrong)
- [The admin portal](#the-admin-portal)
- [Good to know](#good-to-know)

## Choose where to run it

| | At home | On a VPS |
|---|---|---|
| **You need** | A Linux computer that stays on, with Docker | A server with Docker, and a domain |
| **Address** | Your own domain, or a free one from Tailscale | Your own domain |
| **HTTPS** | [Cloudflare Tunnel or Tailscale Funnel](#give-your-home-server-an-address) | Caddy, set up for you |
| **Install** | `update.sh` | `docker compose` |
| **Updates** | `update.sh`, or by itself from GitHub | `git pull` and build again |
| **Backups** | A folder next to the project, with `restore.sh` | A Docker volume |

One server suits hundreds of people. See the [limits](architecture.md#limits).

## Install or update on a home server

In the main folder of the project:

```bash
sudo bash update.sh
```

Enclave now runs on port 3000, open only to this computer. To let others in, [give it an address](#give-your-home-server-an-address).

The script copies existing data to `enclave-backups` next to the project folder, then starts the new version. Accounts and messages are kept. Once data from version 1 has been converted, version 1 can no longer read it, so keep the backup.

On a first install, get the invite code for the first account, the owner, with:

```bash
sudo docker logs baithak
```

The Docker container and volume are still called `baithak`, the app's first name, so that existing data stays attached.

If the new version does not start, the script goes back to the old one and its data. Settings such as `MESSAGE_DAYS` only have to be given once; later updates keep them.

## Give your home server an address

Other people need an address with HTTPS. Both ways below make the connection from your computer outwards, so no port on your router has to be opened. `update.sh` has already set `TRUST_PROXY=1`, which both need.

| | Cloudflare Tunnel | Tailscale Funnel |
|---|---|---|
| **Address** | Your own domain | A free name ending in `ts.net` |
| **You need** | A domain added to a Cloudflare account | A Tailscale account |
| **Where HTTPS ends** | At Cloudflare | On your computer |
| **[Email codes](#email)** | Can use the same domain | Need a domain of your own as well |

> [!NOTE]
> With Cloudflare Tunnel, Cloudflare stands between your users and your server. It cannot read messages, but it sees what your server sees on the way. [What that means](security.md#encryption-and-trust).

### Cloudflare Tunnel

1. [Add your domain](https://developers.cloudflare.com/fundamentals/manage-domains/add-site/) to Cloudflare.
2. In the Cloudflare dashboard, open **Networking > Tunnels** and choose **Create a tunnel**. Give it a name.
3. Choose your operating system, and run the command it shows on your server. The command contains a secret, so do not share it.
4. When the tunnel is connected, open its **Routes** tab and choose **Add route > Published application**. Pick your domain, and enter `http://localhost:3000` as the **Service URL**.
5. In your domain's settings under **SSL/TLS > Edge Certificates**, turn on **Always Use HTTPS**. Without HTTPS nobody can log in.

Cloudflare's [own guide](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) has the same steps, in case the names in the dashboard have changed.

### Tailscale Funnel

With [Tailscale](https://tailscale.com) installed and logged in on your server:

```bash
sudo tailscale funnel --bg 3000
```

It shows the address to share. If it asks you to allow Funnel for your account first, follow the link.

### Moving to another address

Accounts and messages are on your server, so they stay. A browser keeps what it saved for one address only, so everyone:

1. logs in again at the new address, with the same username and password,
2. removes the installed app and installs it from the new address,
3. turns notifications on again.

Starred messages, reminders and archived chats are kept only in the browser, so they do not move over. If you can, let people use the old address for a few days, and ask everyone to log in at the new one before you turn it off.

## Automatic updates from GitHub

```bash
sudo bash auto-update.sh on
```

The server then looks at the `main` branch every 5 minutes. For each new version it:

1. downloads it and builds it next to the running one,
2. runs the server tests in a container without a network connection,
3. makes a backup, switches over, and checks that Enclave answers. If not, it goes back to the old version and its data.

Enclave is unreachable for a few seconds during the switch. A version that failed twice is skipped until the next push. `sudo bash auto-update.sh status` shows what happened last, `now` looks right away, and `off` stops it.

> [!CAUTION]
> **Whoever can push to `main` decides what runs on your server.** Read a pull request before it is merged, and turn on two-factor login for GitHub. If others can merge too, add a ruleset for `main` on GitHub (Settings > Rules) that requires your approval. A push can change the app inside its container, but not the scripts that run as root on your computer.

- After a change to `update.sh`, `restore.sh` or `auto-update.sh`, run `auto-update.sh on` again. **Do this once before you set up [email](#email) or [calls](#calls)**: an older copy of `update.sh` does not know their settings, so the next automatic update would switch them off again.
- The server uses the built files in `public/`. A change in `web/` only shows up after `npm run build` in `web/`, with the new `public/` in the same push.
- `public/enclave.apk` is from an old Android app. If it is still in your server's folder, delete it and run `update.sh`. The new app is fetched by the server itself, see [The Android app](#the-android-app).
- A fork must change `REPO` at the top of `auto-update.sh`.

## Install on a VPS with a domain

Point the domain's A record at the server and open ports 80 and 443. Create a `.env` file:

```
DOMAIN=chat.example.com
MESSAGE_DAYS=7
```

```bash
docker compose up -d --build
```

HTTPS is set up automatically. The invite code for the first account, the owner, is in the log:

```bash
docker compose logs app
```

To update later:

```bash
git pull
docker compose up -d --build
```

> [!WARNING]
> **Always use HTTPS with other people.** Over plain HTTP the app's code can be altered on the way, which defeats the encryption.

## Backups

The server makes a full backup when it first starts and then every day, and keeps the newest three. They are in `enclave-backups`, next to the project folder. Photos and files that have not changed are not stored twice. To make one at once, for example before a change, use **Back up now** on the portal's Server page. A second backup on the same day replaces the first. `update.sh` also keeps a copy from before each of the last three updates.

See the backups:

```bash
sudo bash restore.sh
```

Bring one back (how things were just before is saved first):

```bash
sudo bash restore.sh 2026-01-31_0310
```

> [!WARNING]
> **The backups are on the same disk as the app.** If that disk fails, both are gone. Copy the folder to another computer now and then.

- A message that was deleted stays in the backups, still encrypted, for up to three more days, and longer in the copies made by `update.sh`. To keep fewer days: `sudo BACKUP_DAYS=1 bash update.sh`. `0` turns daily backups off.
- A backup is skipped if it would leave less than 300 MB free. The reason is in `sudo docker logs baithak`.
- Keep the folder private. It holds everything the server can see.

After a restore, every device notices by itself that the server went back in time and loads its full list once.

With Docker Compose the daily backups are in the `backups` volume, and `restore.sh` does not apply.

## Settings

Settings are environment variables. On a home server, give them once in front of the command, and later updates keep them:

```bash
sudo MESSAGE_DAYS=30 bash update.sh
```

> [!IMPORTANT]
> **Behind a proxy with HTTPS, `TRUST_PROXY=1` is required.** Without it nobody can log in or send, because the server does not know that the page was opened over HTTPS. Your proxy must pass on `Host`, `X-Forwarded-Proto` and `X-Forwarded-For`. Cloudflare Tunnel, Tailscale Funnel and Caddy do this by themselves.

The owner can also change `MESSAGE_DAYS`, `MAX_STORAGE_MB`, `MAX_USER_MB` and `MAX_USERS` on the **Settings** page of [the admin portal](#the-admin-portal). A value saved there counts more than the one here.

With Docker Compose, `MESSAGE_DAYS`, `BACKUP_DAYS`, `UPDATE_CHECK`, the four email settings and the five for calls go in `.env`. The others go under `environment` in `docker-compose.yml`.

| Variable | Meaning | Default |
|---|---|---|
| `PORT` | Server port | 3000 |
| `MESSAGE_DAYS` | Days before messages and files are deleted. `0` = never | 7 |
| `DB_PATH` | Database file | `data/baithak.db` |
| `FILES_PATH` | Folder for encrypted photos and files | `files/` next to the database |
| `BACKUP_PATH` | Folder for daily backups. Not set = no backups. `update.sh` sets it | not set |
| `BACKUP_DAYS` | How many daily backups to keep. `0` = none | 3 |
| `MAX_STORAGE_MB` | Total space for files, and the same again for text | 5000 |
| `MAX_USER_MB` | Space for each person's files, and the same again for their text | 500 |
| `MAX_USERS` | Most accounts allowed | 2000 |
| `UPDATE_CHECK` | Ask GitHub which version is the newest, for Settings > About. `0` = never | 1 |
| `RESEND_API_KEY` | The key that lets the server send [email](#email) through Resend. Keep it secret | not set |
| `MAIL_FROM` | Who the emails come from, for example `Enclave <no-reply@example.com>` | not set |
| `MAIL_PER_DAY` | Most emails in a day. `0` = no limit | 100 |
| `MAIL_PER_MONTH` | Most emails in a month. `0` = no limit | 3000 |
| `TURN_KEY_ID` | The id of a Cloudflare TURN key, for [calls](#calls) that cannot connect directly | not set |
| `TURN_KEY_TOKEN` | The secret of that key. Keep it secret | not set |
| `TURN_GB` | The relay stops after this many GB in 31 days. Cloudflare's first 1,000 GB a month are free | 800 |
| `CLOUDFLARE_ACCOUNT_ID` | With the next one, the server counts with Cloudflare's own numbers | not set |
| `CLOUDFLARE_USAGE_TOKEN` | A Cloudflare API token that may only read "Account Analytics". Keep it secret | not set |
| `TRUST_PROXY` | `1` when Enclave is behind Cloudflare Tunnel, Tailscale Funnel, Caddy or nginx, and only then. `update.sh` and Docker Compose set it | off |

## Email

With email, a new account is confirmed with a code, and someone who forgets their password can set a new one. Without it everything else works, and the app does not show these parts.

Enclave sends through [Resend](https://resend.com). You need a domain of your own.

1. In Resend, open **Domains**, add your domain, and copy the DNS records it shows to where your domain's DNS is managed, for example Cloudflare. If the domain has records that say it never sends email (`v=spf1 -all`, or a DMARC record with `p=reject`), they can usually stay, but never keep two SPF records or two DKIM records with the same name.
2. Wait until Resend shows the domain as **Verified**.
3. Open **API Keys** and create a key that may only send, and only for this domain.
4. If the server [updates by itself](#automatic-updates-from-github), run `sudo bash auto-update.sh on` once in the main folder of the project, so that later updates keep the email settings.
5. In the same folder:

```bash
read -rsp "Resend key: " RESEND_API_KEY; echo; export RESEND_API_KEY
export MAIL_FROM="Enclave <no-reply@example.com>"
sudo --preserve-env=RESEND_API_KEY,MAIL_FROM bash update.sh
```

The key does not show while you paste it, and it does not stay in the command history. Later updates keep both settings. With Docker Compose, put them in `.env` instead.

> [!IMPORTANT]
> **Never put the key on GitHub or in a message.** Anyone who has it can send email in your domain's name. If it gets out, delete it in Resend, create a new one, and run the commands again.

After that:

- People who already have an account keep using it as before. The app offers them to add an email address, and until they do, they cannot reset a forgotten password.
- Everyone on the team should add an address, and turn on two-step verification for that mailbox. Whoever can read an admin's email can set a new password for the admin's account.
- An email arrives in spam at first? Mark it as "not spam". It gets better as people open them.

### How many emails

Resend's free plan allows 100 a day and 3,000 a month. The server counts them and stops before that:

- An account can get 6 codes in an hour and 12 in a day, with 30 seconds between two codes. Each internet address is limited too. An email that could not be sent does not count, and the app says at what time someone can ask again.
- The last 20 emails of a day are kept for forgotten passwords, so new accounts cannot use them all.
- When the day's emails are used up, the app says to try again tomorrow. Logging in and chatting go on as usual.
- The portal shows how many were sent. A day ends at midnight UTC, as Resend counts it.

## Calls

Voice calls work without any setup: the two devices connect directly. On some networks, often mobile internet, that is not possible, and the app says "Could not connect". A relay solves it. Enclave can use [Cloudflare's](https://developers.cloudflare.com/realtime/turn/). It passes on the locked sound and cannot listen.

Cloudflare gives 1,000 GB a month free, then charges $0.05 for each GB, and it asks for a payment method before you can use it. **It has no fixed limit of its own, so Enclave has one:** at 800 GB in 31 days the server stops giving out the relay. Direct calls go on. A voice call through the relay uses well under 0.1 GB an hour. In a group call every two people have their own connection, so 4 people count as 6 calls and 8 people as 28. Two members who are not contacts always use the relay when there is one.

1. In the Cloudflare dashboard, open **Realtime > TURN Server** and create a TURN key. Keep the page with its id and its API token open.
2. So that the server can count with Cloudflare's own numbers, create an API token under **Manage Account > Account API Tokens** with only the permission **Account Analytics: Read**, and copy your account id. Without this the server uses its own estimate, which counts every call as if it used the relay.
3. Set a budget alert of $1 under **Manage Account > Billing > Billable Usage**, as a second safety net. It sends an email and stops nothing.
4. If the server [updates by itself](#automatic-updates-from-github), run `sudo bash auto-update.sh on` once, so that later updates keep these settings.
5. In the main folder of the project:

```bash
read -rp "TURN key id: " TURN_KEY_ID; read -rsp "TURN key token: " TURN_KEY_TOKEN; echo
read -rp "Account id: " CLOUDFLARE_ACCOUNT_ID; read -rsp "Usage token: " CLOUDFLARE_USAGE_TOKEN; echo
export TURN_KEY_ID TURN_KEY_TOKEN CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_USAGE_TOKEN
sudo --preserve-env=TURN_KEY_ID,TURN_KEY_TOKEN,CLOUDFLARE_ACCOUNT_ID,CLOUDFLARE_USAGE_TOKEN bash update.sh
```

Later updates keep them. With Docker Compose, put them in `.env` instead. **Calls** on the portal's Server page shows how much was used.

> [!IMPORTANT]
> **Never put the keys on GitHub or in a message.** Whoever has the TURN key can use the relay at your cost, past Enclave's limit. If it gets out, delete it in Cloudflare at once and create a new one. Use the key for Enclave only, and keep `TURN_GB` below 1000 to stay inside the free amount.

## The Android app

Your server hands out the newest Android app at `/enclave.apk`, shows a download button on the login page and on the page for new visitors, and tells installed apps when there is a newer one. They show a notice with a **Download latest version** button, and Android then asks before it installs.

You do not have to do anything. About once an hour, when someone opens the app, your server looks for a new release on GitHub, downloads the file once, and keeps it in the `app` folder next to the database. Phones never contact GitHub, so GitHub does not see their internet addresses. `UPDATE_CHECK=0` turns this off.

To publish a new version of the app:

1. The app and the server share one version number. Raise it in `package.json`, in `mobile/pubspec.yaml` and in `mobile/lib/state/fresh.dart`.
2. Build the APK with the release key. **Always the same key**: Android refuses an update that is signed with another one.
3. Make the GitHub release as usual, for example `v7.3.0`, and attach the APK with the name `enclave.apk`. Write what is new as a short list, because people see it in the app.

A release without `enclave.apk` changes only the server, and the app stays at the version it has.

At most 30 people can download at the same time, 3 of them from one internet address. A download that stops goes on from the same place.

## When something is wrong

`check.sh` looks at the app, this computer, the home internet and the public address, and says what to do. It changes nothing. Give it your own address, without `https://`:

```bash
sudo bash check.sh chat.example.com
```

With Tailscale Funnel it finds the address by itself.

| What you see | What to do |
|---|---|
| Enclave does not open for someone | Run `check.sh` with your address on the server |
| A new version does not appear | `sudo bash auto-update.sh status` shows what happened last |
| Someone gets no notifications | Send them [these steps](devices.md#notifications-do-not-arrive) |
| The page opens, but nobody can log in or send | Open the address with `https://`. If that is not it, set `TRUST_PROXY=1`, see [Settings](#settings) |
| "The server is out of storage" | Less than 100 MB of disk is free, or a limit in [Settings](#settings) is reached. Reading, logging in and deleting still work |
| Email or the relay for calls worked, then switched itself off after an update | Run `sudo bash auto-update.sh on`, then step 5 of [Email](#email) or [Calls](#calls) again |
| Codes do not arrive | Look in the spam folder, then at **Emails** in the portal. The reason is next to each one: usually the domain is not verified in Resend, or the key is wrong |
| A call stays on "Connecting", with both people on the same Wi-Fi | Newer versions of Chrome first ask whether the site may reach devices on the local network. One of the two has to choose **Allow**. If it was blocked, allow "Local network" in the site settings of the browser |
| A call says "Could not connect" | The two networks do not allow a direct connection. Some Wi-Fi, often at universities, hotels and offices, also keeps its own devices apart. Set up the relay, see [Calls](#calls). If it is set up, look at **Calls** on the portal's Server page |
| No new backup | The reason is in **Server log** in the portal, and in `sudo docker logs baithak` |
| The security log shows the same address for everyone | A proxy such as Cloudflare Tunnel or Tailscale stands in front of the server. Set `TRUST_PROXY=1` |
| Something else | `sudo docker logs --tail 50 baithak`, then [open an issue](https://github.com/sananmalik/enclave/issues/new/choose) |

## The admin portal

The first account is the owner of the server. On a computer, open **Settings > Admin**, or go to `/admin` on your address. The page asks for your password again and locks after 10 minutes without use. It does not open on phones.

It is dark at first. **Light** at the bottom of the menu changes that, and the menu behind your picture can follow your computer. The pages are in groups: **Users** holds Accounts, Invite links and Team, **Calls** and **Messages and media** hold counts, **Reports** holds People, Bugs and Crashes, **Security** holds the two logs, **System** holds the live monitor, the server, its log and the emails, and **Settings** holds the limits and the announcement. The sign at the top says whether everything works, and opens what needs a look. The bell beside it holds [what is new for you](#notifications-for-the-team).

<img src="images/portal.webp" alt="The Overview of the admin portal, with four numbers, a graph of active people and what needs a look. The names and numbers are made up">

| Page | What it is for |
|---|---|
| Overview | The numbers that matter with their graphs, for the last 24 hours up to 12 months, and **Needs you**: the alerts, reports and problems that wait for the team. Below that, what is happening right now, the health of the server, busy hours, logins, browsers and countries. Click a number to see its graph. **Export** makes one file of all of it |
| Calls | How many calls there were, how many were answered, how long they lasted on average, how they ended, and how many needed the relay, for 7 days up to 12 months. Only [counts for each day](#what-calls-counts), never who called whom |
| Messages and media | How many messages were sent and how much space is used, the busy hours, and who uses the most space. Only counts, never what was sent |
| Accounts | Search, filter and sort every account, choose the columns, and save a search as a view. Open one for a page with its details, logins, reports, the team's notes and what the team did. Select one or more to log them out everywhere, suspend them or allow them again, or use the buttons at the end of a row for one account. Accounts are deleted one at a time |
| Reports, People | What people reported: the list on the left, and on the right who it is about, what happened before, the notes of the team and the choices. The arrow keys move through the list. **I am on it** tells the others that you are looking at a report. **Dismiss** closes it, and you can write down why. **Done** holds [the closed ones](#closed-reports) |
| Reports, Bugs | Problems with the app that people reported in **Settings > Report a problem**: what happened, the screenshot, and the version, browser and window size. **I am on it** shows the person that it is being fixed. Write an answer, mark it as fixed, or close it with a reason. The person sees it in the app. **Same as another** puts two reports about one problem together, and one answer then goes to everyone in it. |
| Reports, Crashes | The errors people sent from the screen that appears when the app stops working, without their names. Each error is there once, with how often it happened. Mark it as fixed, and it says so if it comes back |
| Invite links | Create an invite link, see and cancel the unused ones, and choose who may create an account |
| Team | Who helps you run the server, and what each role can do |
| Live monitor | How busy the server is at this moment, with graphs of the last 10 minutes or the last hour: processor, memory, requests, response time, errors and connections. A number turns red when something is wrong, with the reason above it |
| Announcement | A short message above everyone's chats, for some hours or until you remove it |
| Security log | Who logged in, when and from where, wrong passwords, and changed passwords and addresses. Click an address to see only that one, and block it for an hour up to 30 days |
| Activity log | Who did what in the portal in the last 180 days, with a search |
| Server | The last backup and **Back up now**, space used, free disk space, the version, emails sent, the relay for calls, and how long the server has been running |
| Server log | Restarts, backups, errors and warnings, with a search |
| Emails | Which email went to whom, whether it was sent, and if not, why |
| Limits | How long messages stay, the space for everyone and for each person, and how many accounts there can be. Only the owner sees it |

### Roles

| | Owner | Admin | Moderator |
|---|---|---|---|
| See accounts and the overview, and export them | Yes | Yes | Yes |
| Review, dismiss and reopen reports | Yes | Yes | Yes |
| Read and answer problems with the app | Yes | Yes | |
| Write team notes about accounts | Yes | Yes | Yes |
| Suspend accounts and log them out | Yes | Yes | Yes |
| Delete accounts | Yes | Yes | |
| Change who can join, and cancel invite links | Yes | Yes | |
| Publish announcements | Yes | Yes | |
| Start a backup | Yes | Yes | |
| Watch the live monitor | Yes | Yes | |
| See the security, server, email and activity logs | Yes | Yes | |
| Block and unblock an internet address | Yes | Yes | |
| Be told about new reports | Yes | Yes | Yes |
| Be told about bugs, crashes, security alerts and server problems | Yes | Yes | |
| See a whole email address | Yes | | |
| Change the limits of the server | Yes | | |
| Give and take away roles | Yes | | |
| Hand the server over | Yes | | |

- Nobody can act on someone with the same role or a higher one.
- There is always exactly one owner. To change it, use **Hand the server over** on the Team page, which asks for your password. You become an admin. The owner cannot delete their own account before that.
- When updating from an older version, the oldest admin account becomes the owner, and any others stay admins.

### What Calls counts

When a call ends, the server adds one to the count of that day and forgets the rest. The counting starts with the update that brought this page, and each day is kept for 400 days.

- **Answered** means that the two people were connected. **Nobody answered** also counts calls where the caller stopped ringing, and **Did not connect** calls that were answered but got no connection.
- A group call counts once, however many people join. Its length is the time with two or more people in it. If nobody joined, it counts as not answered.
- The app says at the end which way the sound went, directly or through the relay. Older versions of the app do not, so the page also says for how many calls it is known.
- The counts are for whole days. That is why Calls has no view of the last 24 hours, and the Overview shows 7 days instead.

### Closed reports

A closed report moves to **Reports > People > Done** and stays there for 180 days. It shows who closed it, when, whether the account was suspended and for how long, and the reason, if one was written. Search looks at the names, what was reported, the reason and who closed it.

- If you suspend an account from a report, every open report about that account moves to **Done** with it. If you suspend it from the Accounts page, the reports stay open.
- **Open again** puts a report back on the open list. It does not end a suspension: allow the account again for that.
- An open report shows how many earlier ones there were about the same account, and how they ended.
- Reports about someone on the team are shown only to people with a higher role, and to the owner, also when they are closed.
- Neither the person who reported nor the person it is about sees the reason you write when you dismiss a report. The reason for a suspension is shown to the person when they try to log in.

### Notifications for the team

The bell at the top of the portal lists new reports, bug reports, crashes, security alerts and server problems, such as an error, a failed backup or a disk that is almost full. A dot on it means there is something you have not seen. Click a line to open it, or use **Mark all as seen**. Seen counts only for you, and a line goes away by itself when the work is done.

The same news also reaches the Enclave app on your phone, if you [turned notifications on](devices.md#notifications-do-not-arrive) there. The notification says only what kind of news it is, for example "New report to review", never who it is about. The work itself is done in the portal, on a computer.

- Choose what you want to be told about in **Settings > Notifications** in the app, or under **On your phone** at the bottom of the bell. It counts for all your devices. The bell always shows everything.
- Several reports or bugs within 5 minutes come as one notification. For security alerts it is 15 minutes, for crashes 30, and for server problems an hour.
- Nobody is told about their own report, and a report about someone on the team goes only to people with a higher role, and to the owner.

### Using it

- **Suspend** for 1, 3, 7 or 30 days, or until someone allows the account again. It opens by itself when the time ends. The account and its messages stay, and scheduled messages wait. The reason you write is shown to the person when they try to log in. **Delete** cannot be undone, so you type the username first.
- **Log out** helps someone who lost a phone. They log in again with their password.
- The graphs of active people, messages and space start on the day you update to a version that has them. The server did not count these before. The same goes for the **24 hours** view, which fills up within a day.
- Press **Ctrl K** anywhere to find an account or a page. The Overview updates by itself as things happen.
- **Export** saves a list or a graph as PDF, Excel or CSV, and shows the file while you choose its columns. A list keeps the search and filter you have set. The file holds names and, for admins, internet addresses, so share it with care. The activity log says who saved it.
- Announcements, suspension reasons and team notes are not encrypted, so do not write anything private in them.
- **Alerts** appear after 15 wrong passwords in a day from one address, or for one account from several addresses, and when someone on the team logs in on a new device or sets a new password by email. **Seen** removes an alert for the whole team, until it happens again.
- **Blocking an address** stops logins, new accounts and codes from it. Start with a short time: on mobile internet many people can share one address.
- The security, server and email logs keep 30 days.
- **Settings** work as soon as you save them, without a restart. Keeping messages for a shorter time deletes the older ones, so the page first shows how many and asks for your password. A smaller space limit deletes nothing. It only stops new files and messages until there is room.
- What you save in **Settings** counts more than `MESSAGE_DAYS`, `MAX_STORAGE_MB`, `MAX_USER_MB` and `MAX_USERS`, also after an update. **Back to** next to a limit returns it to the value the server was started with.
- **Live monitor** shows the processor and memory of the whole computer, and next to it how much of the processor Enclave uses. The response time is measured inside the server, so the internet of a person adds to it. The history is not saved and starts again when the server restarts. If the computer is more than 90% busy or more than 95% of its memory is in use for 5 minutes, that is also written in the server log.
- The portal runs on the same server, so it cannot tell you that the server is down. An outside service that checks your address can do that.
- The portal does not show anyone's messages, contacts or groups. [Security](security.md#who-sees-whom) lists what it shows.

## Good to know

- **What a new visitor sees.** Someone who opens your address for the first time sees a page about Enclave, and gets to the login page from there. Invite links and people who have used it before go straight to the app. The page is at `/welcome`, and there is nothing to set up.
- **A forgotten password.** With [email](#email) set up, people set a new one themselves, and old messages open again on a device they have used before. Without email, or for an account without an address, the admin can only remove the account and send a new invite, and the old messages are lost. The admin cannot reset a password in either case.
- **Verify your contacts.** Tap the name at the top of a chat, open "Verify security code" and compare the code in person or on a call. If it matches, tap "mark as verified". A lock appears next to their name, and it disappears if their key ever changes.
- **See where you are logged in.** Settings > Security lists every login, and can log out one device or all the others. Logins made before this version show "Logged in earlier".
- **Log out** on computers that are not yours, and tick "This is not my device" when you log in there. The key stays in the browser, locked, while you are logged in, and so does the last list of chats (names, and the newest message of each chat, still encrypted), so that Enclave opens at once. Logging out removes both.
- When updating from version 2, everyone who was already a member stays in everyone else's contacts.
