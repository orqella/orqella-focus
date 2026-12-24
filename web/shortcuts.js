import { $, add, button } from "./controls.js";
import { shortcutLinks } from "./targets.js";

export function createShortcuts(adapter, info, resolve) {
  const dialog = $("links");
  const options = $("options");
  const report = text => { $("linkStatus").textContent = text; };
  const direct = adapter.client === "browser" && window === top && location.pathname === "/";
  const supported = info.platform.features.includes("shell.focus") &&
    (direct || ["desktop", "connect"].includes(adapter.client));
  let current;
  let check;
  $("closeLinks").onclick = () => dialog.close();
  dialog.onclose = () => check?.abort();

  function copyField(id, label, value, action) {
    add(options, "label", label).htmlFor = id;
    const row = add(options, "div", "", "row");
    const input = add(row, "input");
    input.id = id;
    input.readOnly = true;
    input.value = value;
    input.onclick = () => input.select();
    button(row, action, async () => {
      try {
        await navigator.clipboard.writeText(value);
        report(`${label} copied.`);
      } catch {
        input.focus();
        input.select();
        report("Link selected. Use Copy on your device.");
      }
    });
  }

  $("shortcuts").onclick = async () => {
    const entry = current;
    if (!entry) return;
    const { target, links, label, record } = entry;
    const { signal } = check = new AbortController();
    options.replaceChildren();
    $("destination").textContent = `${label} · Opens the module’s main page without changing startup.`;
    report("Checking this installation…");
    dialog.showModal();
    try {
      const fresh = await resolve(target, signal);
      if (current !== entry || signal.aborted || !dialog.open) return;
      if (fresh.record?.binding !== record.binding) throw new Error();
    } catch {
      if (!signal.aborted) report("Cannot verify this page. Check the connection or reopen the module to review it.");
      return;
    }
    report("");
    const touch = matchMedia("(pointer: coarse), (max-width: 540px)").matches;
    if (links.browser) {
      if (touch) {
        add(options, "p", "Use the browser’s Share menu to add a bookmark, or copy this link. Open it in a signed-in browser.");
        add(options, "p", "For a separate Home Screen icon, open this app on the same computer in Orqella Mobile and choose Add to Home Screen. Review the label before approving.");
        const guide = add(options, "a", "Mobile icon setup and recovery");
        guide.href = "https://orqella.io/docs/#/guides/home-screen";
        guide.target = "_blank";
        guide.rel = "noopener noreferrer";
      }
      copyField("bookmark", "Browser bookmark", links.browser, "Copy link");
      if (!touch) add(options, "p", "Bookmark the address bar with Ctrl+D or ⌘D on Mac.");
    } else if (adapter.client === "connect") {
      add(options, "p", "Reconnect with the latest Connect and an HTTPS Serve address to get a browser bookmark.");
    }
    if (adapter.client === "desktop" && adapter.createFocusShortcut) {
      const row = add(options, "div", "", "row");
      function create(launcher) {
        button(row, launcher ? "Add to app launcher" : "Create desktop shortcut", async () => {
          if (current !== entry || signal.aborted) return;
          try {
            const saved = await adapter.createFocusShortcut({ ...target, label, launcher }, signal);
            if (!signal.aborted) report(!saved ? "Cancelled." : launcher ? "Added to app launcher." : "Shortcut created on your desktop.");
          } catch {
            if (!signal.aborted) report("Could not confirm creation. Check the destination or copy the Desktop link.");
          }
        });
      }
      create(false);
      if (adapter.appLauncher) create(true);
    }
    copyField("desktopLink", "Desktop link", links.desktop, "Copy Desktop link");
    add(options, "p", `Select ${info.node.name} in Orqella Desktop before opening this link.` +
      (adapter.client === "desktop" && !adapter.createFocusShortcut ? " Update Desktop to create a shortcut here." : ""));
  };

  return function update(record) {
    if (!supported) return;
    check?.abort();
    dialog.close();
    const target = record && { hub: info.config.machine_id, node: record.node, module: record.module };
    const links = target && shortcutLinks(target, direct ? location.origin : null);
    const previous = current;
    current = links && { target, links, label: document.title, record };
    $("shortcuts").hidden = !current;
    try {
      if (direct && (previous || current)) {
        history.replaceState(history.state, "", links?.browser || "/");
      } else if (adapter.client === "connect" && adapter.setFocusTarget) {
        const href = adapter.setFocusTarget(current?.target || null);
        if (current) links.browser = href;
      }
    } catch {
      // A restricted history API must not prevent the page from opening.
      if (current) links.browser = null;
    }
  };
}
