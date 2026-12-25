# Security and privacy

## Who sees whom

- Anyone can create an account. To allow invited people only, open **Settings > Admin** and turn off "Anyone can create an account".
- Each person sees only their own contacts. There is no public member list: finding someone needs their exact username.
- Two people become contacts when one accepts the other's request, or when one opens the other's invite link. Only contacts can message each other or be added to a group. People in the same group see each other's names.
- Blocking or removing a contact closes the chat for both. A person who is blocked is not told.
- Reports reach the admin with the text the reporter wrote. The admin cannot read messages, but can delete an account.

## What is and is not protected

| Data | Protection |
|---|---|
| Messages, photos, videos, voice notes, files, reactions | The server cannot open them (X25519 + XSalsa20-Poly1305, libsodium) |
| Group names and photos, profile photos, the About text, your mood and birthday | The server cannot open them. Your contacts and people in your groups can see your mood and birthday (day and month, no year) |
| Poll questions, answers and votes | The server cannot open them. It sees who voted, not for what, and **when the poll closes**, because it refuses later votes |
| Games (Tic-tac-toe, Ludo) | The server cannot open them. It sees who made a move and when, not which game or what the move was. The dice are made from secret numbers of all players, and every device checks each move |
| Stories | The server cannot open them. It sees who posted one, **which contacts it is for**, who watched it and when, and it deletes the story and its file after 24 hours. Someone you remove or block loses access at once |
| Notes, photos, lists and countdowns on a wall | The server cannot open them. It sees who put one up, when, and who changed something on it (a tick, a reaction, a new place), not what. Only the writer can change the words. **They have no time limit**: they stay on the server until someone takes them down. Someone who joins a group later does not see what was already up |
| Sealed letters on a wall | The server cannot read them, but it sees when each one opens. **The server is what keeps a letter back until then**: nobody else's app has it before that time, so a changed app cannot open it early. Someone who runs the server and is also in the chat could. Only the writer can read or change it while it is sealed, and nobody can change it once it has opened |
| Who you hide stories from | Kept only on your device, so set it again on each device. The server is not told who you left out, but sees which contacts a story is for |
| View-once photos | The server cannot open them. It sees that a photo is view-once and who opened it, refuses to give it out again, and deletes it once everyone has opened it. Older versions of the app, which would show it like any other photo, do not get it at all |
| Chat folders | Kept only on your device, **not encrypted** there. The server does not know about them |
| Download automatically (photos, videos, voice notes, files) | Kept only on your device. Files that load by themselves are still encrypted on the way and opened on your device. The server sees each download, as it does when you tap |
| Chat exports | Made on your device. The file is **not encrypted**: anyone who gets it can read it |
| Scheduled messages | Locked on your device when you schedule them. The server cannot open them, but sees **when** they will be sent |
| Disappearing message timers, group admins | **Visible to the server**, which enforces them |
| Earlier versions of edited messages | Kept on the server, locked the same way as the message. The server cannot open them |
| Group invite links and join requests | **Visible to the server**: which group a link belongs to, and who asked to join |
| Messages sent without sound | **Visible to the server**: that a message is silent, so that it does not notify anyone |
| Nicknames, wallpapers, reminders, unread marks | Kept only on your device |
| Which contacts you verified | Kept only on your device, with the key you checked. The server is not told |
| App lock PIN | A hash of the PIN is kept on the device. It hides the screen, it does not add encryption: anyone who can read the device's storage can get past it |
| Messages deleted for everyone | The text, file, reactions and votes are erased from the server. Only an empty placeholder stays, so the chat shows "This message was deleted". A reply that quoted it keeps its short quote |
| Starred messages | Kept only on your device, locked with your own key. The server does not know about them |
| Recent messages and unsent messages on your device | Kept so the app opens without internet: the last 50 messages of up to 40 chats, still locked, and anything not sent yet, locked with your own key. Logging out deletes them. A message deleted for everyone is removed the next time the device connects |
| Change log | **Visible to the server**: a number for the latest change to each chat and account, with no time and no content, so that a device coming back gets only what is new. A deleted chat leaves the log within 10 minutes |
| Link cards | Made on your device from the link's own text. No website is contacted |
| Logged-in devices | **Visible to the server**: for each login, when it started and the browser's own description of itself (for example "Chrome on Windows"). It is kept until the login ends or expires, and shown only to you in Settings > Privacy |
| Message links | Made on your device. A link holds only the chat's id and the message's id, no text. For a direct chat the id is the two usernames, so whoever you send the link to can see them. It opens only for members of that chat. The part after `#` is never sent to the server |
| Version check | When someone opens Settings > About, your server asks GitHub for the list of versions, at most about once an hour. GitHub sees your server's internet address, and nothing about the people who use it. `UPDATE_CHECK=0` turns it off |
| Passwords | Never sent to the server; keys are derived with Argon2id |
| Contact lists, requests, blocks and reports | **Visible to the server** |
| Who messaged whom, when, which messages are pinned and by whom, and when it was seen | **Visible to the server** until deleted |
| Names, usernames, group membership, last seen, file sizes | **Visible to the server** |
| IP addresses | Not saved by the app; network and hosting providers may have them |

## SQL injection

Nothing a person types becomes part of a database command. Every value is sent separately from the command, so a name like `Robert'); DROP TABLE users;--` is stored as plain text.

`test/injection.test.js` keeps it that way on every pull request. It sends hostile input to every field of every request, and it fails if `server.js` builds a command from anything but a short list of fixed words.

## Known limits

- One server process and one database file. This suits hundreds of people on a home connection, not many thousands. Photos and videos use the home connection's upload speed.
- If strangers can join, you are the operator of a public service. You handle reports and any legal requests about it.
- Someone removed from a group cannot read new messages, but may keep what they already saw.
- Anyone holding an unlocked phone or a logged-in browser can read the chats there.
- **In a browser**, the app's code comes from the server. Someone who takes over the server could change that code to capture **future** messages.
- There is no forward secrecy: if a key is stolen, old messages still on the server can be opened with it. Signal is stronger here.
- A view-once photo can still be copied with a screenshot, another camera or a changed app. A photo that someone never opens stays on the server until messages are deleted, and backups may keep the encrypted file for some days.
- Disappearing messages are cleared from the server every 10 minutes, so one can stay up to 10 minutes longer than its timer. Someone may also have copied, exported or starred it before then.
- Stories are cleared from the server every 10 minutes, but stop being shown as soon as 24 hours are over. If you or the viewer turned off read receipts, you do not see that they watched. A story can still be copied with a screenshot, and backups may keep the encrypted copy for some days.
- Hiding your online status does not hide everything: contacts still see when you are typing, and a message they send you still turns to "delivered" when it reaches your device.
- Backups keep (encrypted) messages for some days after they were deleted. See [Backups](server.md#backups).
- This code has not been audited by an outside security expert. Where someone's life or freedom is at risk, use Signal.
