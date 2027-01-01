# Security and privacy

[Documentation](README.md) / Security and privacy

What Enclave protects, what it does not, and how. To report a problem, see the [security policy](../SECURITY.md).

- [In short](#in-short)
- [How it is protected](#how-it-is-protected)
- [Who sees whom](#who-sees-whom)
- [In detail](#in-detail): [messages](#messages), [stories](#stories), [walls](#walls), [calls](#calls), [groups, polls and games](#groups-polls-and-games), [photos and videos you send](#photos-and-videos-you-send), [profile and account](#profile-and-account), [a forgotten password](#a-forgotten-password), [kept on your device](#kept-on-your-device), [visible to the server](#visible-to-the-server)
- [SQL injection](#sql-injection)
- [Known limits](#known-limits)

> [!IMPORTANT]
> This code has not been audited by an outside security expert. Where someone's life or freedom is at risk, use Signal.

## In short

| The server cannot open | The server can see | Stays on your device |
|---|---|---|
| Messages, reactions, polls and games | Who talks to or calls whom, and when | Your password and unlocked private key |
| Voice calls, photos, videos, voice notes and files | Who is in which group, and its admins | Reminders, archived chats and unread marks |
| Stories, and everything on a wall | Contacts, requests, blocks and reports | Who you hide stories from |
| Group names, profile photos, mood and birthday | Names, usernames, email addresses, last seen and file sizes | Which contacts you verified |

## How it is protected

| Part | How |
|---|---|
| Messages | A new random key for each message (XSalsa20-Poly1305), locked separately for each person in the chat (X25519). A changed or forged message does not open |
| Files | Each has its own key, which travels inside the message |
| Password | Argon2id, on your device, turns it into two separate keys. One proves who you are, the other unlocks your private key. The server stores a hash of the first, and your private key only in locked form, so that you can log in on another device. Choose a long password: whoever copies the database could try to guess it |
| Login | A random cookie that lasts 30 days. The page's own code cannot read it, other websites cannot use it, and the server stores only its hash. Over HTTPS it is never sent without encryption |
| Codes by email | Six digits that work for 10 minutes, once, and stop working after 5 wrong tries. The server keeps only a keyed hash, and a code works only in the browser that asked for it |
| Guessing | Logins, sign-ups, codes, invites and searches for a person are limited in number. Only wrong passwords count. A device that has logged in before is counted on its own, so someone else's wrong guesses cannot keep you out of your account |
| The page | A strict content security policy: code, styles and connections only from your own server, and no other website can put Enclave in a frame |
| Requests | Requests that change something are refused if they come from another website |
| Transport | After a browser connects over HTTPS, HSTS makes future visits use HTTPS for a year |

[Architecture](architecture.md#encryption) shows the steps of sending a message.

## Who sees whom

- Anyone can create an account. To allow invited people only, open **Settings > Admin > Invite links** and choose "Only people with an invite link".
- Each person sees only their own contacts. There is no public member list: finding someone needs their exact username.
- Two people become contacts when one accepts the other's request, or when one opens the other's invite link. Only contacts can message each other or be added to a group. People in the same group see each other's names.
- Blocking or removing a contact closes the chat for both. A person who is blocked is not told.
- Reports reach the owner, admins and moderators with the text the reporter wrote. A report about one of them is shown only to someone with a higher role, and the owner sees every report. A closed report is kept for 180 days, with who closed it, how and why, under the same rule, and is then deleted.
- **Report a problem** in Settings is not end-to-end encrypted: the owner and admins read what you write, the screenshot you add, and the device details you see in the form. Messages and contacts are never added, and nothing is sent by itself. If the last error is among the details, everything quoted in it, links and addresses are taken out first, because those can contain a name or a piece of a message. You can delete a report at any time, and finished ones are deleted after 90 days.
- **Send report**, on the screen that appears when the app stops working, sends only the error, cleaned in the same way, and the version. The server adds one to the count for that error and does not write down who sent it.
- The admin portal lists every account: name, username, when it was created, how much space its files take, roughly when it was last active (this week, this month, or longer ago), and whether it has an email address. For someone who hides their last seen, it shows only that it is hidden. It does not show messages, contacts or groups.
- The owner and admins also see a security log: logins, wrong passwords, and changes of a password or an address, each with the time, the internet address and the browser. Moderators do not see it. Everyone can see the entries about their own account in **Settings > Security**, without the internet address of whoever typed a wrong password.
- Admins see an email address only as a hint, like `n•••d@gmail.com`. Only the owner can open the whole address, one account at a time, and each time is written in the activity log.
- An admin can block an internet address for an hour up to 30 days. Nobody can log in, create an account or ask for a code from it until then. People who are already logged in there are not affected. Nobody can block their own address, or one that someone with the same role or a higher one logs in from.
- Profile photos in the portal are only of people whose photo the viewer can already see in their own chats. They arrive encrypted and are opened in the viewer's browser. Everyone else is shown with initials.
- The graphs in the portal are counts for a whole day, and for each hour of the last few days: how many people were active, how many messages were sent, and how much space was used. The server does not write down who they were. People who hide their last seen are in the count, without a name. The busy hours graph counts the messages the server still holds by weekday and hour, for everyone together. It does not say who sent them or in which chat.
- The live monitor counts requests, errors and response times for everyone together. It does not record who asked for what, and it is only kept in memory, for an hour.
- Only the owner can change how long messages stay, the space limits and the number of accounts. A shorter time deletes older messages for everyone, so it asks for the password again. Each change is written in the activity log.
- The team can save what the portal shows them as a PDF, Excel or CSV file. It holds nothing they cannot already see: moderators get no internet addresses, and email addresses stay hints. The file is made in the browser, and the activity log says who saved what. After that the file is outside Enclave, so keep it somewhere safe.
- An announcement is not encrypted. The server stores its text and sends it to everyone who is logged in.
- Being logged in is not enough to use the portal, even with a role. It asks for the password again, and the server refuses every admin request until then. The page locks after 10 minutes without use, and the server stops accepting its requests 15 minutes after the last one. The password itself is never sent, as with logging in.
- Moderators can log an account out everywhere or suspend it. Admins can also delete it. Nobody can do this to someone with the same role or a higher one, except the owner, who is above everyone. [Roles](server.md#roles) has the full table. The activity log shows the owner and admins who did what.
- A suspended account cannot log in until its time ends or it is allowed again. Its unused invite links stop working, and nothing else is deleted. The time and the reason are shown to the person only after the correct password, so nobody else can find out that an account is suspended.
- The team can write notes about an account. They are not encrypted, and the portal hides them from the person they are about and from anyone with the same role as that person or a lower one. They are deleted with the account.
- Notifications for the team follow the roles: a moderator is told only about reports they may see. The push itself is empty, like every push. The app then asks the server, and gets the kind of news and a number, never a name, a reason or an address, because a locked phone can show it to anyone nearby.
- The portal shows who made each unused invite link and when it ends, but never the link itself. It also shows which team members have it open now, except those who hide their online status.

## In detail

### Messages

| Data | Protection |
|---|---|
| Messages, photos, videos, voice notes, files, reactions | The server cannot open them (X25519 + XSalsa20-Poly1305, libsodium) |
| Message yourself | Locked like every other chat, with a key only for you. Other people cannot see that the chat exists. The server sees when you write there |
| View-once photos | The server cannot open them. It sees that a photo is view-once and who opened it, refuses to give it out again, and deletes it once everyone has opened it. Older versions of the app, which would show it like any other photo, do not get it at all |
| Messages deleted for everyone | The text, file, reactions and votes are erased from the server. Only an empty placeholder stays, so the chat shows "This message was deleted". A reply that quoted it keeps its short quote |
| Earlier versions of edited messages | Kept on the server, locked the same way as the message. The server cannot open them |
| Scheduled messages | Locked on your device when you schedule them. The server cannot open them, but sees **when** they will be sent |
| Disappearing message timers, group admins | **Visible to the server**, which enforces them |
| Messages sent without sound | **Visible to the server**: that a message is silent, so that it does not notify anyone |
| Recent messages and unsent messages on your device | Kept so the app opens without internet: the last 50 messages of up to 40 chats, still locked, and anything not sent yet, locked with your own key. Logging out deletes them. A message deleted for everyone is removed the next time the device connects |

### Stories

| Data | Protection |
|---|---|
| Stories | The server cannot open them. It sees who posted one, **which contacts it is for**, who watched it and when, and it deletes the story and its file after 24 hours. Someone you remove or block loses access at once |
| Who you hide stories from | Kept only on your device, so set it again on each device. The server is not told who you left out, but sees which contacts a story is for |

### Walls

| Data | Protection |
|---|---|
| Notes, photos, lists and countdowns on a wall | The server cannot open them. It sees who put one up, when, and who changed something on it (a tick, a reaction, a new place), not what. Only the writer can change the words. **They have no time limit**: they stay on the server until someone takes them down. Someone who joins a group later does not see what was already up |
| Sealed letters on a wall | The server cannot read them, but it sees when each one opens. **The server is what keeps a letter back until then**: nobody else's app has it before that time, so a changed app cannot open it early. Someone who runs the server and is also in the chat could. Only the writer can read or change it while it is sealed, and nobody can change it once it has opened |

### Calls

| Data | Protection |
|---|---|
| The sound of a call | Encrypted between the two devices (WebRTC, DTLS-SRTP). It never passes through the Enclave server. The keys are checked with fingerprints that travel locked like a message, so nobody in between can listen or take someone's place |
| Internet addresses | A direct call shows the two people's internet addresses to each other, which says roughly where they are. Nothing is shown before someone answers. If the server has a relay, **Settings > Privacy > Hide my internet address in calls** always sends your side through it |
| Cloudflare | Helps each device find its own address, for every call. If the server has the relay and a direct connection is not possible, the locked sound goes through it. Cloudflare then sees the two addresses, when, and how much. It gets no names and cannot listen |
| A group call | Every two people in it have their own encrypted connection. No server mixes the sound or could listen to it. If someone's security key has changed, you are not connected to that person until you accept the new key |
| Internet addresses in a group call | Your contacts in the call can see yours, as in a call between two. If the server has a relay, members who are **not** your contacts, or whom you blocked, are connected to you only through it and see no address. **Without a relay**, members who are not your contacts do see it, and someone you blocked is not connected to you at all |
| Who called whom, and who is in a group's call | **Visible to the server** while the call lasts, and only kept in memory. The members of the group see who is in it. When a call ends, the server only adds it to a [count for the day](#visible-to-the-server), without names or a time. The line in the chat, with the length of the call, is a locked message like any other |
| How much the relay was used | **Visible to the server**: one number for each day, for everyone together, kept for 31 days |

### Groups, polls and games

| Data | Protection |
|---|---|
| Who runs a group | Each device accepts group changes only from the owner and the admins the owner chose. When the owner deletes their account, the server names a new one, and each device checks that choice: the old owner must be gone, and the new one must be an admin the old owner chose or, if no admin is left, someone who was already a member |
| Poll questions, answers and votes | The server cannot open them. It sees who voted, not for what, and **when the poll closes**, because it refuses later votes |
| Games (Tic-tac-toe, Ludo) | The server cannot open them. It sees who made a move and when, not which game or what the move was. The dice are made from secret numbers of all players, and every device checks each move |
| Owner of a group | **Visible to the server**. If the owner's account is deleted, the group goes to its first admin, or to the member who has been in it longest if there is no admin. If nobody is left, the group and its files are deleted |
| Group invite links and join requests | **Visible to the server**: which group a link belongs to, and who asked to join |

### Photos and videos you send

| Data | Protection |
|---|---|
| Location and other details saved inside a photo | Removed on your device before the photo is locked. A GIF is sent as it is. If a photo cannot be opened, the app asks before sending it as a plain file with those details |
| Location and other details saved inside a video | Removed on your device before the video is locked, also when the device cannot make the video smaller and sends the original. If they cannot be removed, the video is not sent. Text that a camera draws into the picture itself stays |
| Other files | Sent exactly as they are, with everything inside them |

### Profile and account

| Data | Protection |
|---|---|
| Group names and photos, profile photos, the About text, your mood and birthday | The server cannot open them. Your contacts and people in your groups can see your mood and birthday (day and month, no year) |
| Passwords | Never sent to the server; keys are derived with Argon2id |
| Login cookie for known devices | After a login the server gives the browser a second cookie, which the page's own code cannot read and which is only sent with a login. It holds a random number and a seal, not your name, stays after you log out, and gives no access by itself. It only shows that this device has logged in to this account before |
| Logged-in devices | **Visible to the server**: for each login, when it started and the browser's own description of itself (for example "Chrome on Windows"). It is kept until the login ends or expires, and shown only to you in Settings > Security |
| App lock PIN | A hash of the PIN and its length are kept on the device. It hides the screen, it does not add encryption: anyone who can read the device's storage can get past it |
| Unlocking with a fingerprint or face | Optional, on top of the PIN. The device does the check (WebAuthn) and only answers yes or no. Enclave never gets the fingerprint, and the server is not told. The device may also accept its own screen lock instead. It needs HTTPS |

### A forgotten password

Your messages are locked with a key that the server does not have. A new password alone cannot bring them back, so the email code does two separate things:

| Where you are | What a code from your email gives you |
|---|---|
| A phone or browser where you have logged in before | Your account and your old messages |
| Anywhere else | Your account, with empty chats. The app says so before you choose the new password |

| Part | How |
|---|---|
| "My device" | After you log in, the browser keeps your key locked, also after you log out. The other half needed to open it is on the server, which gives it out only after a correct code from your email. The browser alone cannot open it, and neither can the server alone. Ticking "This is not my device" keeps nothing there |
| Lost device | Settings > Security, Where you are logged in: logging it out also deletes the server's half for it, so an email code does not open anything there any more. Changing your password does this for all your other devices |
| After a new password | All other devices are logged out, and an email says that the password changed |
| When the old messages cannot come back | The account gets a new key. Your contacts see that your key changed and should check with you before they accept it, and groups let you back in once someone in charge approves it. Contacts keep their own copy of the old chat |
| Asking for a code | The answer is the same whether or not the account exists or has an address |
| What the emails contain | The code or the news, and your username. No name, no messages, and no links to click, so an email that asks you to click is not from Enclave |

**Your email account protects your Enclave account.** Whoever can read your email can set a new password and take over the account. They cannot read old messages without one of your devices, but they can write as you until your contacts notice the changed key. Turn on two-step verification for your email, above all if you help to run the server.

### Kept on your device

When you log out, everything in this table that belongs to your account is either removed or locked with your own key, so the next person at that browser cannot read your nicknames, folders or reminders. They come back when you log in there again. Deleting your account from that device removes them. Your key also stays, locked, unless you ticked "This is not my device": see [a forgotten password](#a-forgotten-password). Settings of the browser itself, such as the theme, what downloads automatically and your recent emoji, stay, and so do chats you exported. An account that logged out before this was added is locked the next time it logs in and out there.

| Data | Where it is |
|---|---|
| Your private key while you are logged in | Kept so that you do not type your password each time. It is locked (AES-GCM), and the browser holds the key to that lock without giving it out, not even to Enclave's own code. A copy of the page's saved data alone does not open it. Someone using your unlocked browser, or code running inside the page, can still use it. Logging out deletes both. A login from an older version is locked the first time Enclave opens. Without HTTPS the browser offers no such lock, and the protection is weaker |
| Photos, videos, voice notes and files you have opened or sent | Kept so that they open at once and use no data again: up to 200 MB, then the oldest are removed. They stay encrypted exactly as on the server, and the key is only inside the message. Next to each one the device keeps, **not encrypted**, which chat and message it belongs to, its size and when it was saved. A file is removed when its message is deleted or disappears; if the device was offline then, a disappearing one goes the next time Enclave opens, and a deleted one when you next open that chat. Logging out removes them all, and you can clear them in Settings. View-once photos, stories and wall photos are never kept |
| In the Android app, for notifications while it is closed | Your login, the names of your chats and which ones are muted, locked with a key from the phone's Keystore. Not the keys to your messages, so a notification can say who wrote, never what. With an app lock turned on it does not say who. Logging out removes it |
| Reminders, unread marks, archived and muted chats | Kept only on your device. The server is told which chats are muted, so that it does not send notifications for them |
| Nicknames, chat folders and wallpapers | On your device, **not encrypted** there while you are logged in. A copy locked with your own key is on the server, so that all your devices show the same. The server cannot open it: it sees its size, and when it changes |
| Something shared from another app | Held in memory by Enclave's service worker until the app has opened, for a minute at most. It is not saved on the device or sent anywhere until you choose a chat and press Send. The Android app copies it into its own private folder, **not encrypted**, until you have sent it or gone back. If the app was closed before that, the copy is removed the next time it opens |
| A message you have not finished typing | When the page reloads, kept for that tab, locked with your own key. Logging out removes it |
| Starred messages | Kept only on your device, locked with your own key. The server does not know about them. In the Android app they stay, locked, when you log out, and are removed when someone else logs in there or you delete your account |
| Reminders in the Android app | Kept only on your phone, locked with your own key, like starred messages. So that the phone can remind you while the app is closed, the time, the chat's name and which message it is are kept a second time, locked with a key from the phone's Keystore. That copy never holds what the message says, and neither does the notification. With an app lock turned on the notification does not name the chat either. Logging out removes the copy |
| Which logins you said are yours | Kept only on your device. The Security page uses it to ask about new ones. The server is not told |
| Which contacts you verified | Kept only on your device, with the key you checked. The server is not told |
| Download automatically (photos, videos, voice notes, files) | Kept only on your device. Files that load by themselves are still encrypted on the way and opened on your device. The server sees each download, as it does when you tap |
| Chat exports | Made on your device. The file is **not encrypted**: anyone who gets it can read it. The Android app puts it in Downloads, in the folder Enclave, where other apps and a connected computer can find it |
| Links of a chat | Found on your device, by opening the chat's messages there. The server cannot read messages, so it does not know which ones have a link |
| Link cards | Made on your device from the link's own text. No website is contacted |
| Message links | Made on your device. A link holds only the chat's id and the message's id, no text. For a direct chat the id is the two usernames, so whoever you send the link to can see them. It opens only for members of that chat. The part after `#` is never sent to the server |

### Visible to the server

| Data | Detail |
|---|---|
| Contact lists, requests, blocks and reports | **Visible to the server**. A report is deleted 180 days after it was closed, or with the account it is about |
| How many calls there are | **Visible to the server**, and in the admin portal: one count for each day, with how many were answered, declined or missed, their total length, how many were in a group and how many went through the relay. Never who took part or at what time. Kept for 400 days |
| Crashes you send with **Send report** | **Visible to the server**: the error, the version, how often and when. Not who sent it. Deleted 90 days after it was fixed or last happened |
| Problems you report with the app | **Visible to the server**: your text, the screenshot and the device details you chose to send. The owner and admins see them. Deleted 90 days after they are finished, with your account, or when you delete them. Backups keep them for as long as the backup exists |
| Who messaged whom, when, which messages are pinned and by whom, and when it was seen | **Visible to the server** until deleted |
| When an account was created, and whether it is suspended | **Visible to the server**, and in the admin portal. Accounts made before this was added have no date |
| Why an account is suspended and until when, team notes, and who is looking at a report | **Visible to the server**, and in the admin portal. A reason is erased when the suspension ends, and stays in the activity log and in the reports it closed |
| Roles and announcements | **Visible to the server**. Roles are shown in the admin portal, and an announcement to everyone |
| Activity log of the admin portal | **Visible to the server**: who did what, to which account, and when. Kept for 180 days, and shown to the owner and admins. Internet addresses in it are erased after 30 days |
| Daily numbers for the graphs | **Visible to the server**: people active, messages sent and space used on each day, without names. Kept for 400 days. The same for each hour, kept for 3 days |
| Names, usernames, group membership, last seen, file sizes | **Visible to the server**. It also knows which message a file belongs to, and adds up the sizes for the "Photos and files" page. It does not know a file's name or whether it is a photo |
| Change log | **Visible to the server**: a number for the latest change to each chat and account, with no time and no content, so that a device coming back gets only what is new. A deleted chat leaves the log within 10 minutes |
| Email addresses | **Visible to the server**, not to your contacts. Admins see a hint, and only the owner can open the whole address. An address typed for an account that was never finished is deleted after a day. Backups contain addresses too |
| Emails | [Resend](https://resend.com) delivers them, so it sees the address, the code and the username in each one. It gets nothing else from Enclave. The server counts how many it sent each day for 40 days. For 30 days it also keeps which kind went to which account, a hint of the address, and whether Resend accepted it, but never the code |
| Internet (IP) addresses and browsers | **Visible to the server**, and saved only when something happens to a login: logging in, a wrong password or code, a new account, a changed password or address, and opening the admin portal. Sending messages, reading and being online save nothing. Of an IPv6 address only the first half is kept. Behind Cloudflare the country is saved too, which Cloudflare works out. The owner and admins see them. Deleted after 30 days, or with the account. Backups contain them for as long as they are kept. Network and hosting providers may have them too |
| Usernames that do not exist | A login with such a username is saved without the username, because people sometimes type their password there |
| Server log | Restarts, backups and errors, for 30 days, without messages or addresses. The owner and admins see it |
| Notifications | Apple, Google, Mozilla or Microsoft carry them, for the Android app always Google. They get an empty signal: no name, no text, no chat. They can see that your server woke that device, and when. The server keeps the address of each device until you log out there |
| Version check | When someone opens Settings > About, your server asks GitHub for the list of versions, at most about once an hour. GitHub sees your server's internet address, and nothing about the people who use it. `UPDATE_CHECK=0` turns it off |
| Android app | When someone opens the app, your server looks on GitHub for a newer one, at most about once an hour, and keeps the file. Phones get it from your server and never contact GitHub. Android installs it only if it is signed with the same key as the app already on the phone, so a server cannot swap in another app |

## SQL injection

Nothing a person types becomes part of a database command. Every value is sent separately from the command, so a name like `Robert'); DROP TABLE users;--` is stored as plain text.

`test/injection.test.js` keeps it that way on every pull request. It sends hostile input to every field of every request, and it fails if `server.js` builds a command from anything but a short list of fixed words.

## Known limits

### Encryption and trust

- This code has not been audited by an outside security expert. Where someone's life or freedom is at risk, use Signal.
- **In a browser**, the app's code comes from the server. Someone who takes over the server could change that code to capture **future** messages.
- **With Cloudflare Tunnel**, or another service that ends HTTPS before your server, that service can see what the server sees while it passes by: who connects, and when. It cannot read messages. It could also change the app's code on the way, so it needs the same trust as the server. With Tailscale Funnel or Caddy, HTTPS ends on your own server.
- There is no forward secrecy: if a key is stolen, old messages still on the server can be opened with it. Signal is stronger here.
- Anyone holding an unlocked phone or a logged-in browser can read the chats there.

### What other people can keep

- Someone removed from a group cannot read new messages, but may keep what they already saw.
- A view-once photo can still be copied with a screenshot, another camera or a changed app. A photo that someone never opens stays on the server until messages are deleted, and backups may keep the encrypted file for some days.
- Hiding your online status does not hide everything: contacts still see when you are typing, and a message they send you still turns to "delivered" when it reaches your device.

### How long things stay

- Disappearing messages are deleted from the server when their time is up. If the server is off at that moment, they go when it starts again. Someone may have copied, exported or starred one before then.
- Stories are cleared from the server every 10 minutes, but stop being shown as soon as 24 hours are over. If you or the viewer turned off read receipts, you do not see that they watched. A story can still be copied with a screenshot, and backups may keep the encrypted copy for some days.
- Backups keep (encrypted) messages for some days after they were deleted. See [Backups](server.md#backups).

### Running a server

- Every account has a limit on how much it can store, and the server refuses new messages and files before its disk is full. Many accounts together can still fill the total, so turn off open sign-up on a server that strangers can reach.
- One server process and one database file. This suits hundreds of people on a home connection, not many thousands. Photos and videos use the home connection's upload speed.
- If strangers can join, you are the operator of a public service. You handle reports and any legal requests about it.
