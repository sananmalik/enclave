# Security policy

## Supported versions

Only the [latest release](https://github.com/sananmalik/enclave/releases/latest) gets fixes. If you run a server, keep it [up to date](docs/server.md#automatic-updates-from-github).

## Reporting a problem

**Please do not post the details in a public issue.** Someone could use them before a fix is out.

1. [Open an issue](https://github.com/sananmalik/enclave/issues/new) that says only that you found a security problem and would like to report it in private.
2. A maintainer will reply with a private way to send the details.
3. Then send what you found, the steps to repeat it, the version from **Settings > About**, and what someone could do with it.

This is a student project run by volunteers, so there is no fixed response time and no reward. We will credit you in the release notes if you would like that.

Please test only on a server of your own. [Quick start](README.md#quick-start) sets one up on your computer.

## What counts

| Please report | Already known |
|---|---|
| Reading messages, files or stories meant for someone else, or listening to their call | The server sees who talks to whom, and when |
| Getting into another person's account, or doing more in the admin portal than a role allows | There is no forward secrecy |
| Making the server hand out keys, passwords, sessions or email codes | Whoever controls the server can change the app's code in the browser |
| Running code in another person's browser | A screenshot can copy a view-once photo or a story |

[Security and privacy](docs/security.md) describes how Enclave protects its users, and lists every [known limit](docs/security.md#known-limits).
