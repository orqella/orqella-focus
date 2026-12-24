<p align="center">
  <a href="https://orqella.io">
    <img src="logo.png" alt="Orqella" width="96">
  </a>
</p>

<h1 align="center">Orqella Focus</h1>

<p align="center">
  <a href="https://orqella.io">Website</a> ·
  <a href="https://github.com/orqella/orqella#install">Quick start</a> ·
  <a href="https://github.com/orqella/orqella#modules">Modules</a> ·
  <a href="https://github.com/orqella/orqella#desktop-client">Desktop client</a> ·
  <a href="https://orqella.io/docs/">Documentation</a>
</p>

Focus opens an Orqella app (a **module**) with just a small menu above it.
Your phone can open **Files** on your desktop while your laptop opens
**Terminal** on a server. Your browser can still use the regular dashboard.

[Quick start](#quick-start) · [Startup preferences](#choose-what-opens-at-startup) ·
[Shortcuts](#shortcuts) · [Troubleshooting](#troubleshooting) · [Installation](#install-focus-on-a-hub)

## Quick start

You’ll need a **hub** (the computer you connect to) with Focus installed
and at least one enabled module with a page. If you’re setting up the hub,
[install Focus](#install-focus-on-a-hub) first.

1. Connect to your hub as usual. Open **Shells and recovery**:
   - **Desktop:** Choose **Shells and recovery…** in the app menu or tray.
   - **Browser:** Press <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>.</kbd>
     (use <kbd>⌘</kbd> on Mac instead of Ctrl), or visit `/__orqella/recovery`
     at your hub’s address.
   - **Mobile:** Touch and hold the Orqella app icon and choose **Shells and
     recovery**. Check the hub name, then tap **Open recovery**.
2. Find **Orqella Focus** and choose **Use once**. This lets you try Focus
   until you reload, without changing anyone’s dashboard.
3. In **Find an app or machine**, search for an installed app, such as
   **Files**. Select it. If several computers have it, choose the one whose
   files you want to browse.
4. Select the **page title ▾** at the top to open the menu. Choose another
   page, or press **Esc** or tap **×** to return to Files.

Already on a module page in the official dashboard? If **Open in Focus**
appears, it opens that module on the same machine for one visit. Save your
work first: the new page starts at the module’s main screen.

## Choose what opens at startup

There are two choices. **Use on this client** tells Orqella to open Focus.
**Open at startup** tells Focus which page and machine to open.

For example, to go straight to Terminal on your server:

1. In **Shells and recovery**, choose **Use on this client** under **Orqella
   Focus**. This applies to the current app or browser profile on this hub.
2. Open **Terminal**, choose your server and check the machine name in the
   title. If you have several Terminal tabs, select the server’s tab first.
3. Select the **page title ▾ → Open at startup**. The menu now shows the
   saved module and machine IDs next to **Start**.
4. Open the hub again in the same app or browser profile to try it. A fresh
   visit uses your saved page. Reloading an existing tab can instead return
   you to the page you were using.

| To change your mind | What to choose |
| --- | --- |
| Start on a different machine | Open its page, then choose **Open at startup** again. |
| Keep Focus but pick a page each time | **Page title ▾ → Ask at startup**. |
| Use the regular dashboard just this time | **Page title ▾ → Open official UI once**. |
| Go back to the hub’s usual dashboard | **Recovery → Clear client preference**, then **Return to dashboard**. |
| Always use the official dashboard here | In **Recovery**, choose **Use on this client** under the official dashboard. |

**Make hub default** affects everyone who follows the hub default. You don’t
need it to set up your own device.

## Work with pages and machines

The title tells you **where the app runs**. For example, **Terminal · Studio
via Desk** means commands run on Studio and you’re connected through Desk.
In the menu, **Connected to** identifies the hub. `local` means the hub
itself, even when you’re using your phone.

- **Switch pages.** Search by app name, module ID or machine. Use ↓ and ↑
  to move through results and **Enter** to select. Opening the menu keeps
  your current page running. Save edits before confirming a switch.
- **Use two terminals.** In Terminal, select **＋** and choose a machine.
  Each machine keeps its own sessions. Select a tab to return to it.
  If a remote tab loses access, select another tab explicitly to continue.
- **Change module settings.** Choose **Module settings** when available.
  Save your changes, then choose **Back to page**. To install apps, review
  permissions or manage the hub, use **Open official UI once**.
- **Return from a full app.** Some modules open another application. Use
  **Close app**, browser Back or the app’s native close control, then choose
  **Reopen module** or **Choose another page**. On Desktop, an app may open
  in its own window. Save work in those windows before leaving Focus.

### On a phone or tablet

Open the title menu for **Connection settings**, **Switch hub** or
**Disconnect** when supported. Changing hubs or disconnecting ends the
current session.

Focus uses your full dashboard session. If you want a Home Screen icon
limited to a particular page, open that page and choose **Add to Home
Screen**. For modules that support it, choose **This machine only** or
**Choose machines**, review the selection and follow the preview’s prompts.
See the [Mobile guide](https://github.com/orqella/mobile#add-a-dashboard-module-or-full-app-to-the-home-screen-preview).

## Shortcuts

A Focus shortcut opens a page **once** without replacing your startup choice.
Select the machine tab you want and check the title. Use **Shortcuts** in
the top bar:

- **Browser and Connect:** Press **Ctrl+D** (**⌘D** on Mac) to bookmark
  the current address, or choose **Copy link**. The address changes when
  you switch machines. A saved bookmark stays on the original machine.
- **Desktop:** Choose **Create desktop shortcut** and confirm the location.
  On Linux you can also choose **Add to app launcher**. Keep the same hub
  selected when you use the shortcut.
- **Copy Desktop link** gives you the same destination for a launcher.
  If this is the only option in Desktop, update the client.

On a hub with Focus shortcut support, run:

```sh
orqella open --focus files
orqella open --focus terminal --node studio
orqella open --focus terminal --node studio --no-open
```

The last command prints a bookmark without creating a session.

For these examples, `desk` is the hub ID and `studio` is the machine ID as
seen by that hub. Replace both with your IDs, not the display names.

| Where to open it | Example |
| --- | --- |
| Browser, at the hub’s address | `/?focus=files` |
| Browser, Terminal on another machine | `/?focus=terminal&focusNode=studio&focusHub=desk` |
| Desktop with the same hub selected | `orqella://module/terminal?hub=desk&node=studio` |
| Connect with page-link support | `https://orqella.io/connect/?hub=https%3A%2F%2Fdesk.example.ts.net%3A9443&focus=terminal&focusHub=desk&focusNode=studio` |

For Connect, `hub` is the URL-encoded HTTPS address of the hub. The link
applies only to that hub. The older `/?module=files` shortcut opens the hub’s
own Files page in whichever dashboard you normally use.

Shortcuts open module entries. They don’t carry a folder, command, conversation
or sign-in. When Focus starts, it checks the shortcut first, then a verified
page on reload, then your saved startup choice. With none of those, it asks
you to choose. If the requested machine is unavailable, Focus won’t silently
open another machine’s copy.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| An app is missing | Choose **Refresh**. In the official UI, check that the module is installed and enabled on the intended machine. Card-only modules don’t appear in Focus. |
| A machine is offline | Choose **Wake…** if offered, or turn it on and choose **Retry**. Keep the hub online too. |
| The connection drops while you’re editing | Leave the page open. Focus keeps the draft visible and checks access before resuming. If a submission was interrupted, check its result before sending again. |
| The installation or permissions changed | Copy any unsaved work. Review the machine, publisher and permissions before choosing **Open this copy once**. Save the startup choice again if you trust the new copy. |
| **Open in Focus** is missing | Try **Shells and recovery**. The shortcut requires a compatible hub and dashboard and exactly one approved Focus installation available to this client. |
| **Use on this client** is missing | Check whether the hub allows client choices and the app or browser can save preferences. |
| A full app won’t open in a remote browser | Use Desktop, Mobile or Connect and launch the app again from its module. Focus won’t reuse a previous sign-in link. |

**If Focus won’t start**, open `/__orqella/recovery` directly on the hub.
Choose **Open official UI once** to use the bundled dashboard, or **Use
once** on an installed official version. Recovery works independently of Focus.

## Install Focus on a hub

Install [Focus](https://github.com/orqella/orqella-focus/releases)
on the computer running [Orqella](https://orqella.io/getting-started/). The hub must serve a
dashboard. Other machines supplying modules can run `orqella serve --no-dashboard`;
they don’t need Focus installed.

1. Save [focus.pub](https://raw.githubusercontent.com/orqella/orqella-focus/shell-v0.1.0/focus.pub).
   Verify the file’s SHA-256 with the publisher through a trusted channel.
   The expected fingerprint is `a5be80f82f6bcbc5e15c6929c2fa16594569971a884758a35ad10d31d2853e42`.
2. In **Shells and recovery → Install from a signed source**, enter:
   - **Product ID:** `io.orqella.focus`
   - **GitHub owner/repository:** `orqella/orqella-focus`
   - **Minisign public key:** the second line of `focus.pub`, not the file fingerprint.
3. Choose **Check signature and review**. Confirm the source, key, version,
   supported clients and Connect report.
4. Choose **Approve publisher and install**, then [try Focus once](#quick-start).
   Installation alone leaves the current dashboard selected.

Focus has full dashboard access. Each module still runs in its own sandbox
with its own permissions. Use public Connect only with mutually trusted code.

<details>
<summary>Install from the command line instead</summary>

On the hub, run these commands from the directory where you saved `focus.pub`:

```sh
set -e
printf '%s  focus.pub\n' a5be80f82f6bcbc5e15c6929c2fa16594569971a884758a35ad10d31d2853e42 | sha256sum -c -
orqella shell publisher io.orqella.focus orqella/orqella-focus "$(sed -n '2p' focus.pub)"
```

After reviewing the same details, repeat the last command with `--approve DIGEST`
using the digest printed by Orqella. Automatic updates are a separate choice
in **Shells and recovery**.

</details>

### Compatibility

The base package works with Core 0.27.2 (HTTP 1.1, adapter/SDK/broker 1).
Use Core 0.27.3 or later for Focus shortcuts and for recognizing the same
local installation after a restart. Older hubs treat a reload as a fresh
visit. Desktop links require Desktop 0.6.1 or later (0.6.2 on Windows).
Creating shortcuts requires Desktop 0.7.0 or later. **Open in Focus**
requires the separately installed official dashboard 0.8.5 or later.

Mobile clients with `pagePreference` keep the startup choice for the Serve
address, hub ID and Focus installation across connection changes. Other
clients use the current browser origin and profile. Focus saves identifiers
and a digest to check the installation, never credentials or private page URLs.

## Build and verify

For a local bundle run `sh build.sh` with `ORQELLA` set to the daemon binary.
This verifies [runtime checksums](runtime.sha256) and produces a prospective
archive **without** Connect evidence. For the reviewed candidate start with a
clean checkout on Linux x86-64, Git, GitHub CLI, GNU tar, jq, Minisign 2,
Node 22 and Chromium. Set `PLAYWRIGHT_MODULE` to the absolute path to the
pinned Playwright `index.mjs`. Use an empty input directory.

```sh
set -eu
work=$(mktemp -d)
bash scripts/inputs.sh "$work"
bash scripts/candidate.sh "$work"
bash tests/release.sh
```

[Release pins](release.json) identify the signed 0.28.1 daemon and
**Shell Kit 0.1.11**. `inputs.sh` verifies both downloads with the official
SLH-DSA key and checks the Connect fixture from the pinned Kit commit.
The seven `web/runtime/` files
are byte-for-byte copies from that archive, under [MIT](LICENSE) (see
[NOTICE](NOTICE)). `web/instance-tabs.js` adapts the MIT-licensed
[official tab host](https://github.com/orqella/orqella-shell/tree/7810963eb10e0fd3ca825464cef1919aad82a866).

The candidate runner packs twice: first to obtain Connect evidence and then
to test the attested archive. Inspect `build/matrix.json`, `build/connect.json`
and `dist/`. Native adapter simulations complement device tests. For a new
candidate, run `sh tests/conformance.sh` with the three input variables below
first, review the outputs and update both release hashes before verification.

For end-to-end checks use a Core build with `shell.focus`, the dashboard
0.8.5 archive and the updated Connect checkout:

```sh
export ORQELLA_SHELL_KIT="$work/kit"
export ORQELLA_TEST_DAEMON=/absolute/path/to/orqella
export ORQELLA_CONNECT_SITE=/absolute/path/to/orqella.io
export ORQELLA_OFFICIAL_PACKAGE=/absolute/path/to/orqella-shell-0.8.5.tar.gz
node --test tests/placement.mjs
ORQELLA_TEST_MODULES=/absolute/path/to/modules node --test tests/products.mjs
```

The second test runs real sidecars and PTYs from reviewed `terminal`, `files`
and `system` checkouts in disposable homes. The Mobile WebView and Connect
integration suites accept `ORQELLA_FOCUS_PACKAGE` pointing at the attested
archive.

## Independent releases

Only repository admins can create `shell-v*` tags. Release tags are immutable.
Run the read-only candidate workflow and review its output before creating
`shell-vVERSION` at the reviewed commit. Only the protected tag job can use
the `focus-signing` environment. Only the signing step receives its dedicated
encrypted key and password. The publisher verifies the tag, downloads the
four draft assets and checks their exact inventory, bytes and signature before
promotion. Investigate a failed draft; never reuse it or move a tag.
`tests/release.sh` uses throwaway keys and a local release simulator.

The official update key authenticates build inputs only. Focus releases
use the dedicated [Focus publisher key](focus.pub).
