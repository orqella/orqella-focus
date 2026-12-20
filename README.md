# Orqella Focus

Focus opens a module page on one machine, using the existing Orqella connection.
It is an independent dashboard product (`io.orqella.focus`), with its own
version, publisher and release channel. Install it on the **serving hub**.
That hub needs dashboard serving enabled; a peer supplying pages can run
`orqella serve --no-dashboard`.

Focus has full dashboard authority. The Kit mounts each module in its normal
sandbox with that installation's grants. For an icon that can access **only**
a reviewed page or group, use **Add to Home Screen** on a supported Mobile
client. Public Connect's shared origin is for mutually trusted code.

## Try the candidate

Use a dashboard-enabled test hub. Build the candidate as described below, then
review the archive on the hub:

```sh
orqella shell install dist/orqella-shell-0.1.0.tar.gz
```

Check the publisher/source, version, content and Connect evidence. Repeat with
`--approve DIGEST` from the review and `--reviewed-connect TREE_SHA256` from
the matching report. This does not change the hub default. Open
`/__orqella/recovery` and choose **Use once** or **Use on this client**.
The latter keeps Focus selected on future visits to this hub.

Search by page, module ID or machine. Use **Enter** or the arrow keys; a
page with multiple installations expands into machine choices. Select the
page title to switch, change startup, open module settings or use the native
connection controls. **Escape** dismisses the switcher without unloading the
page. **Open at startup** remembers the selected installation; **Ask at
startup** clears it. Terminal tabs on different machines retain independent
documents and connections.

For onboarding, permissions, installation and administration choose **Open
official UI once** (`/__orqella/ui/embedded`). To select the installed official
release, repair a shell or change defaults use **Shells and recovery**
(`/__orqella/recovery`) or Ctrl/⌘+Shift+Period. Leaving
the shell replaces its document and can close app windows and lose edits.

## Shortcuts

The base package works with Core 0.27.2 (HTTP 1.1, adapter/SDK/broker 1).
The one-time chooser, CLI and cross-restart local continuity require the
[Core/desktop changes](https://github.com/orqella/orqella/commit/b15131f76ee9f70248e8490cb374d0109d10b56d).
Older choosers treat a reload like a fresh visit. Check for `shell.focus`
before offering a shortcut. The official dashboard
0.8.5 candidate offers **Open in Focus** when one approved, compatible
installation is available. Examples using hub ID `desk` and peer ID `studio`:

| Entry | Example |
| --- | --- |
| Selected dashboard, local module | `/?module=files` |
| Browser, Focus once | `/?focus=terminal&focusNode=studio&focusHub=desk` |
| Local CLI | `orqella open --focus terminal --node studio` (add `--no-open` to print the bookmark) |
| Desktop with the same hub selected | `orqella://module/terminal?hub=desk&node=studio` |
| Connect with page-link support | `/connect/?hub=https%3A%2F%2Fdesk.example.ts.net%3A9443&focus=terminal&focusHub=desk&focusNode=studio` |

Use IDs, not display names or private paths. Connect consumes the link for
one matching HTTPS hub and keeps its own tab binding. An explicit target wins
over a verified reload, then the saved startup choice, then the picker.
A missing, disabled, ambiguous or changed destination needs user action.
Wake is explicit. A one-time shell selection ends on reload.

Focus stores a scoped locator and comparison digest, never a credential,
application URL or private page path. On clients with `pagePreference`, native
storage binds the startup choice to the Serve address, hub ID and Focus
installation. Other clients use their current origin and profile. A temporary
outage pauses the document; reconnect rechecks access before resuming. If an
app needs a fresh sign-in, return to its launcher. Focus does not replay a
handoff or resubmit work. Raw remote browser sessions need Connect or a native
client for full apps.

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

[Release pins](release.json) distinguish the signed 0.27.2 daemon from the
reviewed source snapshot of **Shell Kit 0.1.9**. The Kit is not a published
release. `inputs.sh` checks the official SLH-DSA inventory and daemon archive,
checks out the exact Kit commit, builds its deterministic archive, verifies
its SHA-256 and checks the Connect fixture. The seven `web/runtime/` files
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

Once a signed release is available from the repository, verify the
[publisher key](focus.pub) fingerprint through a trusted channel, then review:

```sh
set -e
printf '%s  focus.pub\n' a5be80f82f6bcbc5e15c6929c2fa16594569971a884758a35ad10d31d2853e42 | sha256sum -c -
orqella shell publisher io.orqella.focus orqella/orqella-focus "$(sed -n '2p' focus.pub)"
```

Repeat with `--approve DIGEST` for the reviewed release. The official update
key authenticates build inputs only. Automatic installation of future releases
is a separate choice in recovery.
