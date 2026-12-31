# Enclave for Android

The Android app, written in Flutter. It talks to the same server as the website and uses the same encryption, so an account, its friends and its messages are the same in both.

## What is where

| Folder | What it holds |
| --- | --- |
| `lib/crypto/` | Encryption. A thin bridge to libsodium, and the same steps as `web/src/lib/crypto.ts` |
| `lib/net/` | Requests and the live connection |
| `lib/native/` | What only Android can do: make photos and videos smaller, record the voice, save a file (`Phone.kt`, `Film.kt`), keep a call going in the background (`Talk.kt`, `CallService.kt`), install a new version (`Update.kt`) |
| `lib/state/` | The app's memory: account, chats, messages, the encrypted copy kept on the phone |
| `lib/look/` | Colours, type, the logo, the characters |
| `lib/screens/` | The screens |
| `android/` | The Android side. libsodium is built here from its released source |
| `test/` | Tests. `test/tools/` starts a real Enclave server for them |

## Run it

You need Flutter, and an Android phone with USB debugging turned on.

```sh
flutter pub get
flutter run                                              # uses https://enclaveweb.app
flutter run --dart-define=SERVER=http://10.0.2.2:3000    # your own server, from the Android emulator
```

A release build only accepts a server with `https`.

A debug or profile build is an app of its own, called **Enclave test**. It sits next to the real one on a phone and cannot touch its chats. **Log in there only with an account made for testing.**

## Build a release

```sh
flutter build apk --release --target-platform android-arm64
```

`tool/key.ps1` makes the signing key, once. Without `android/key.properties` a release is signed with the test key, which is fine on your own phone but not for sharing. The version is in `pubspec.yaml` and `lib/state/fresh.dart`, and is always the same as in the server's `package.json`; a test compares the three. How the file reaches people is in [the server guide](../docs/server.md#the-android-app).

## Test it

The tests need libsodium for your computer ([download](https://download.libsodium.org/libsodium/releases/)) and Node 22 for the server. Install the server's packages first, with `npm ci` in the main folder.

```sh
export SODIUM=/path/to/libsodium.so    # .dll on Windows, .dylib on a Mac
flutter analyze
flutter test
```

| Variable | When |
| --- | --- |
| `SODIUM` | Always: where libsodium is |
| `NODE22` | If `node` on your computer is not version 22 |
| `ENCLAVE_ROOT`, `ENCLAVE_MODULES` | If the server or its `node_modules` are in another folder |
| `PICTURES`, `DATA` | Only for `pictures_test.dart`, which saves a picture of every screen |

`test/vectors.json` holds messages locked by the website's code. `crypt_test.dart` opens them with the app's code, so the two cannot drift apart. `node --experimental-strip-types test/tools/vectors.mjs make > test/vectors.json` writes the file again.

## Security

- The login and the keys are in Android's Keystore. Messages kept on the phone are encrypted, and logging out removes them.
- Photos and videos are written again on the phone before they are sent, so the place they were taken never goes along.
- The app lock uses the phone's own fingerprint or PIN. Enclave never sees either.
- Nothing goes into a phone backup, and the app makes no unencrypted connection.
- A friend's changed key is never accepted by itself: the app says so first.
- The key that signs releases (`android/key.properties` and the `.jks` file) never goes on GitHub.

## Other people's work

[libsodium](https://github.com/jedisct1/libsodium) (ISC licence, in `LICENSE-libsodium.txt`) and the font [Baloo Bhaijaan 2](https://github.com/EkType/Baloo2) (SIL Open Font License, in `fonts/OFL.txt`). Videos are made smaller with [Media3](https://github.com/androidx/media) (Apache License 2.0).
