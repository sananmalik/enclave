# Phones and computers

[Documentation](README.md) / Phones and computers

<img src="images/tour-devices.webp" alt="The home screen on a computer, and on two phones in light and dark mode">

- [Installing Enclave](#installing-enclave)
- [Finding your way](#finding-your-way)
- [Getting around on a phone](#getting-around-on-a-phone)
- [Sharing from other apps](#sharing-from-other-apps)
- [New versions](#new-versions)
- [Notifications do not arrive](#notifications-do-not-arrive)
- [A call does not connect](#a-call-does-not-connect)
- [The Android app](#the-android-app)
- [Moving from the old Android app](#moving-from-the-old-android-app)

## Installing Enclave

Enclave installs from the browser, without an app store. On Android there is also [an app of its own](#the-android-app).

| Device | Browser | What to do |
|---|---|---|
| **Android** | Chrome | Tap Install Enclave on the login page, or choose Install app in the browser's menu |
| **iPhone and iPad** (iOS 16.4 or later) | Safari | Tap Share, then Add to Home Screen. Open Enclave from there |
| **Windows, Mac, Linux** | Chrome or Edge | Choose Install, or simply use it in the browser |

If a page about Enclave opens first, choose **Open Enclave** there to reach the login page. It is only for a browser that has never used Enclave.

Then log in, and turn notifications on in **Settings > Notifications**.

## Finding your way

| You want | On a computer | On a phone |
|---|---|---|
| Chats, Stories, Calls and Wall | The menu at the left | The menu at the bottom |
| A new contact, a new group, or a message to yourself | **+** in the menu | **+** in the menu |
| Settings and your profile | Your own character, at the bottom of the menu | Your own character, at the top right |
| Search | The search box, or `Ctrl K` from anywhere | The search button above your chats |
| A chat's options | **⋮** in the chat, or right-click the chat in the list | **⋮** in the chat, or hold the chat in the list |
| To call a contact or a group | The phone button at the top of the chat | The phone button at the top of the chat |
| A chat's photos, files, wallpaper and nickname | The name at the top of the chat | The name at the top of the chat |

## Getting around on a phone

| To | Do this |
|---|---|
| Go back from a chat | Slide right from the left edge or from the bar at the top |
| Switch between Chats, Stories, Calls and Wall | Slide left or right |
| Go back one step in Settings | Slide right |
| Close a sheet at the bottom | Flick it down |
| Refresh the chat list | Pull it down |

A quick flick is enough. On phones that allow it, touches come with a light vibration. Turn it off in **Settings > Appearance > Vibrate on touch**. Web apps cannot vibrate on an iPhone, so the setting is not shown there.

## Sharing from other apps

On Android, and on a computer with Chrome or Edge, the installed app appears in the Share list of other apps. Pick a photo, file or link there, tap Share, choose Enclave, then the chat. You see everything once more before it is sent. An iPhone does not let web apps into its Share list.

The [Android app](#the-android-app) is in the list too. It takes up to ten photos, videos or files at once, or a text or a link. Choose the chat, and crop, draw on or hide something in a photo before you send it.

If Enclave was installed from the browser before this was added, it can take a day or two of using it until it appears in the list. Removing the app and installing it again does it at once.

## New versions

The installed app always follows the version your server runs. It looks for a new one when you come back to it or when it reconnects, and never changes over while you are writing or recording.

If **New version ready** appears on the home screen, tap **Update**.

## Notifications do not arrive

1. Open **Settings > Notifications** on that device. The page shows what is switched off.
2. Fix what it lists, then send a test. The test comes from your server, the same way a real message does.
3. On Android, look at battery saving, the most common reason. Allow the Enclave app to run in the background. If you installed Enclave from a browser, allow that browser, usually Chrome.
4. On Xiaomi, Oppo, Vivo, Infinix, Tecno and some other phones, also turn on Autostart for the same app. These phones close apps on their own.

**What others can see:** notifications pass through Apple, Google, Mozilla or Microsoft, because browsers allow no other way. The server sends them an empty signal: no name, no text. They can still see that your server woke that device, and when.

## A call does not connect

| What you see | What to do |
|---|---|
| "Microphone access is blocked" | Allow the microphone for Enclave in the settings of your phone or browser |
| It stays on "Connecting" | Chrome may ask whether Enclave can reach devices on your local network. Choose **Allow**. If you blocked it before, allow "Local network" in the site's settings and call again |
| "Could not connect" | The two networks do not allow a direct call. Try another Wi-Fi or mobile data. If it happens often, ask whoever runs your server about [the relay](server.md#calls) |
| It does not ring on the other phone | Turn notifications on there. The Android app then rings, and Enclave from the browser shows a notification. See [the steps above](#notifications-do-not-arrive) |
| In a group call, one person is "not connected" | Your two networks do not allow a direct connection, or you have not accepted that person's new security key yet. The others are not affected |
| A group did not ring | Groups with more than 8 people do not ring by themselves, and muted groups never do. Open the group and choose **Join** |

## The Android app

For phones with Android 8 or later and a 64-bit processor, which is nearly every phone of the last years. It uses the same account and shows the same chats as the website.

1. Open your Enclave address in Chrome on the phone and tap **Download the Android app**. The button is only there when your server has the app.
2. Open the downloaded file. The first time, Android asks whether Chrome may install apps: allow it, go back, and tap **Install**.
3. Open Enclave and log in with your username and password.

When there is a newer version, a notice appears above your chats. Tap **Download latest version**, then **Install**. The first time, Android asks for the same permission again, this time for Enclave. Your login and chats stay.

### Photos, files and stars in the app

| To | Do this |
|---|---|
| See all photos, videos, files, voice notes and links of a chat | Tap the name at the top of the chat, then **Photos, files and links** |
| Save or delete several at once | Hold one there, then tap the others |
| Edit a photo before sending | Choose it, then use the buttons for crop, draw, hide, text and emoji |
| Star a message | Hold it, tap **More**, then **Star message** |
| Find your starred messages | **Settings > Starred messages** |

### Reminders, later and without sound in the app

| To | Do this |
|---|---|
| Get a reminder about a message | Hold it, tap **More**, then **Remind me**. Your phone tells you at that time, also when Enclave is closed or the phone was restarted |
| See or cancel your reminders | **Settings > Reminders** |
| Send a message later | Write it, hold the send button and choose **Schedule message**. Or tap the paper clip, then **Schedule a message** |
| See or cancel what is waiting | Tap the name at the top of the chat, then **Scheduled messages** |
| Send without sound | Hold the send button for one message. For everything you send in a chat, tap the paper clip, then **Send without sound** |
| Answer someone from a group in private | Hold their message, tap **More**, then **Reply privately**. They must be one of your contacts |
| Give a chat its own wallpaper, or save it as a text file | Tap the name at the top of the chat |
| Copy a link to one message | Hold it, tap **More**, then **Copy message link**. Tapped inside the app, it opens the message there. Tapped in another app, it opens the website |

Newer Android versions ask for a permission of their own before an app may use exact times. Without it a reminder can come late, and some phones hold it back until Enclave is opened again. While it is missing, **Remind me** shows **Allow exact times**. Reminders do not need Google Play services.

### Notifications and calls in the app

The app tells you about messages, requests and calls while it is closed. Android asks for permission once: tap **Turn on** above your chats, or open **Settings > Notifications**.

- A notification says who wrote, never what. With an app lock turned on, it does not say who either.
- A call rings with **Answer** and **Decline**. On a locked phone the call opens over the lock screen, and only the call: your chats stay behind the lock. On some phones you have to allow this first, and the page in Settings says so.
- Tapping a notification opens that chat. Once you have read a chat, here or on another device, its notification goes away the next time the app looks.
- If you also have Enclave installed from the browser on the same phone, turn notifications off in one of the two, or everything arrives twice.

This needs Google Play services, which nearly every Android phone has. Without them the app can only tell you while it is open.

Get the app only from your own Enclave address or from the releases of this project on GitHub.

## Moving from the old Android app

Up to version 6.0 there was a different Android app. It is no longer developed. An installed copy keeps working for now, but gets no new features, and newer kinds of messages may not open in it. The new app does not replace it by itself.

1. Install the new app or Enclave from the browser, as described above, and log in with the same username and password.
2. Turn on notifications and send yourself a test.
3. Uninstall the old app.

Messages still on the server appear after logging in. Starred messages, folders, archived chats, nicknames and app lock are kept on each device, so they do not move over.

Its code is still in the repository's history, under the tag `v6.0`.
