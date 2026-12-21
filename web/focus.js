import { createPreferences, createSession, machineLabels, shellReady, watchShell } from "./runtime/kit.js";
import { matchesInstance, sameModuleDocument } from "./runtime/surfaces.js";
import { $, button, enroll, message } from "./controls.js";
import { bind, eligible, readTarget, takeIntent, valid } from "./targets.js";
import { createPicker } from "./picker.js";
import { createHost } from "./host.js";
import { createShortcuts } from "./shortcuts.js";

let info, host, picker, preferences, tab, pending, stopWatching, startup, shortcuts;
let devices = new Map();
const lifetime = new AbortController();
const hub = createSession({ onState({ phase, code }) {
  if (phase === "reconnecting") message("Checking connection…");
  if (["locked", "closed", "incompatible"].includes(phase)) {
    if (phase !== "closed") shortcuts?.(null);
    stop();
    if (phase !== "closed") {
      problem("Open Orqella again", code === "dashboard_disabled" ? "Dashboard serving is disabled here."
        : "Access changed or expired. Reconnect to this hub.", () => location.reload());
      shellReady();
    }
  }
} });
const adapter = hub.adapter;
for (const link of document.links) {
  if (adapter.documentUrl) link.href = adapter.documentUrl(link.href);
  link.onclick = () => !host?.page || confirm("Leave this page? Unsaved edits and application windows may be lost.");
}

function stop() {
  lifetime.abort();
  pending?.abort();
  stopWatching?.();
  picker?.close();
  host?.clear();
  tab?.close();
  preferences?.close();
  $("menu").disabled = true;
  $("title").textContent = "Orqella Focus";
  $("update").hidden = true;
}
function problem(heading, detail, retry, label = "Retry") {
  picker?.close();
  message("");
  $("problem").hidden = false;
  const title = $("problem").querySelector("h1");
  title.textContent = heading;
  $("problem").querySelector("p").textContent = detail;
  $("actions").replaceChildren();
  if (retry) button($("actions"), label, retry);
  if (picker && !lifetime.signal.aborted) button($("actions"), "Choose another page", showMenu);
  title.focus();
}
function setTitle(page, editing) {
  const node = editing ? page.node : devices.get(page.active) || page.node;
  const via = node.id === "local" ? "" : ` via ${info.node.name}`;
  document.title = $("title").textContent = `${page.module.name} · ${node.name}${via}${editing ? " · Settings" : ""}`;
  $("menu").title = `Switch page · ${node.label}`;
}
function remember(page, kind) {
  // If continuity is unavailable, reload must not drop a remote user at
  // the startup machine's prompt. Store only the instruction to ask.
  tab.setItem("return", page?.record ? JSON.stringify({ ...page.record, kind }) : "picker");
  shortcuts(kind === "page" ? page?.record : null);
}
function failed(owner, { type, withdrawal }) {
  if (lifetime.signal.aborted) return;
  if (type === "replaced") {
    remember();
    message("Installation changed. Copy unsaved work, then choose the page again to review.");
    return;
  }
  if (type === "timeout" || type === "error") {
    shortcuts(null);
    message("Page not responding. Open the menu to retry or choose another page.");
    return;
  }
  if (type === "closed") return;
  remember();
  host.clear();
  problem(`${owner.module.name} · ${owner.node.name}`, withdrawal ? "Machine access ended." : "The page was removed or disabled.");
}
function rememberNodes(nodes) {
  devices = new Map(nodes.map(node => [node.id, node]));
}
async function verifiedWake({ node, start }, { signal }) {
  if (!devices.has(node)) rememberNodes(machineLabels(await hub.nodes(signal)));
  const target = devices.get(node);
  if (!target || target.access_denied || !confirm(`Wake ${target.label}?`)) return false;
  signal.throwIfAborted();
  message(`Waking ${target.name}…`);
  const result = await start(signal);
  signal.throwIfAborted();
  return result?.ok === true && result.online === true && result.node === node;
}
async function wake(node, module) {
  if (!await verifiedWake({ node: node.id, start: hub.target(node.id).wake }, lifetime)) {
    return message("Machine was not woken.");
  }
  if (module) return open({ node: node.id, module });
  return picker.refresh();
}

async function resolve(link, signal) {
  if (!valid(link.node) || !valid(link.module)) throw new Error();
  const target = hub.target(link.node);
  let node = devices.get(link.node);
  let woke = false;
  if (link.node !== "local") {
    const nodes = machineLabels(await target.probe(signal));
    signal.throwIfAborted();
    rememberNodes(nodes);
    node = devices.get(link.node);
    if (!node || node.access_denied) throw new Error();
    if (!node.online) {
      if (!link.wake || !node.wake || !await verifiedWake({ node: node.id, start: target.wake }, { signal })) {
        return { offline: node };
      }
      node = { ...node, online: true };
      woke = true;
    }
  }
  const caps = link.node === "local" ? info.platform.local : await target.capabilities(signal).then(result =>
    result.node === link.node && result.state === "known" ? result.support : null);
  if (caps?.sdk !== 1 || caps.broker !== 1 || !/^1(?:\.\d+)*$/.test(caps.api) ||
      !caps.features?.includes("modules.surfaces") || !caps.features.includes("modules.permissions.watch")) {
    return { reason: "Cannot verify page and permission support. Check the connection and update this machine." };
  }
  const modules = await target.modules(signal);
  const module = modules.find(m => m.id === link.module);
  if (!module) return { reason: "This module is not installed on the requested machine." };
  if (!module.enabled) return { reason: "This module is disabled. Review it in the official UI." };
  if (!eligible(module, link.node)) return { reason: "This installation has no page available on the requested machine." };
  if (!matchesInstance(module, link.expected)) throw new Error();
  if (link.node !== "local" && !caps.features.includes("modules.surfaces.resume")) delete module.resume_id;
  if (link.node === "local" && info.platform.features.includes("modules.page-continuity")) {
    const detail = await target.detail(module.id, signal);
    if (detail.instance_id !== module.instance_id) throw new Error();
    module.page_continuity = detail.page_continuity ?? null;
  }
  const record = await bind(info.config.machine_id, node.id, module);
  signal.throwIfAborted();
  return { node, module, record, woke };
}

async function open(link, caller, editing = false) {
  pending?.abort();
  pending = new AbortController();
  const signal = AbortSignal.any([lifetime.signal, pending.signal, ...(caller ? [caller.signal] : [])]);
  const key = { node: link.node, module: link.module };
  const label = `${link.module} · ${link.node}`;
  message(`Checking ${label}…`);
  try {
    const target = await resolve(link, signal);
    signal.throwIfAborted();
    if (target.reason) {
      if (caller) throw new Error();
      if (host.page) return message(`${label}: ${target.reason}`);
      return problem(label, target.reason, () => open(link));
    }
    if (target.offline) {
      if (caller) throw new Error();
      if (host.page) return message("Machine offline. Open the switcher to wake it.");
      const canWake = target.offline.wake;
      return problem(label, "Machine offline.", () => open({ ...link, wake: !!canWake }), canWake ? "Wake…" : "Retry");
    }
    if (link.binding && target.record?.binding !== link.binding) {
      const { module, record, node } = target;
      const publisher = module.instance_signer || module.git_signer || "unverified publisher";
      const grants = module.granted_permissions.join(", ") || "none";
      return problem(label, record
        ? `Installation, publisher or permissions changed. ${module.name} ${module.version} on ${node.label} · ${publisher}. Grants: ${grants}.`
        : "Cannot verify this installation. Choose a page explicitly.",
        record && (() => open(record)), "Open this copy once");
    }
    if (editing && !sameModuleDocument(host.page?.module, target.module)) throw new Error();
    if (!editing && host.page && !caller && !confirm(`Switch to ${label}? Unsaved work on the current page may be lost.`)) {
      return message("");
    }
    signal.throwIfAborted();
    $("problem").hidden = true;
    picker.close();
    host.show(target, editing ? "settings" : "page", link.path || "/");
    return { ok: true, ...key, path: link.path || "/", woke: link.woke || target.woke };
  } catch (error) {
    if (caller) throw error;
    if (signal.aborted) return;
    if (host.page) return message("Cannot open this page. Refresh and check the installation.");
    problem(label, "Page unavailable. Check the connection, installation and permissions.", () => open(link));
  }
}

async function nativePreference(value) {
  return adapter.pagePreference(info.config.machine_id, window.OrqellaShell.installation, value, lifetime.signal);
}
async function saveStartup(value) {
  const next = value ? JSON.stringify(value) : null;
  if (adapter.pagePreference) {
    if (await nativePreference({ expected: startup, value: next }) !== next) throw new Error();
  } else {
    const ok = next ? preferences.setItem("startup", next) : preferences.removeItem("startup");
    if (!ok) message("Storage unavailable. This choice lasts only for the current document.");
  }
  startup = next;
  describeStartup();
}
function describeStartup() {
  const target = readTarget(startup);
  $("startup").textContent = target?.invalid ? "Invalid saved page" : target ? `Start: ${target.module} · ${target.node}` : "Start: picker";
  $("forget").disabled = !startup;
}
function showMenu() {
  pending?.abort();
  const actions = $("selection");
  actions.replaceChildren();
  const page = host.page;
  if (page && !host.busy) {
    const node = page.active || page.node.id;
    const link = { node, module: page.module.id };
    const record = page.active ? page.activeRecord : page.record;
    if (record && !page.paused && !page.activePaused) {
      button(actions, "Open at startup", async () => {
        const fresh = await resolve(link, page.life.signal);
        if (fresh.record?.binding !== record.binding) throw new Error();
        await saveStartup(record);
      });
    }
    if (!host.editing && node === page.node.id && !page.paused) {
      if (page.module.has_settings || page.module.config_schema?.fields?.length) {
        button(actions, "Module settings", () => open(link, null, true));
      }
      if (adapter.resolveApp && adapter.openApp && info.platform.features.includes("modules.home")) {
        button(actions, "Add to Home Screen", () => {
          picker.close();
          return enroll(hub, info, page, page.life.signal);
        });
      }
    }
    button(actions, "Reopen page", () => open(link));
  }
  describeStartup();
  picker.show();
}

function clientActions() {
  const row = $("device");
  if (adapter.settings) button(row, "Desktop settings", () => {
    if (!host.page || confirm("Open Desktop settings? Application windows and unsaved work may be lost.")) return adapter.settings(lifetime.signal);
  });
  if (adapter.openConnectionSettings) button(row, "Connection settings", () => adapter.openConnectionSettings());
  function leave(label, action) {
    if (action) button(row, label, () => {
      if (!confirm(`${label}? Unsaved work may be lost.`)) return;
      stop();
      hub.close();
      action();
    });
  }
  leave("Switch hub", adapter.switchHub);
  leave("Disconnect", adapter.disconnect);
  function deviceToggle(label, event, get, set) {
    if (!set) return;
    const toggle = button(row, label, () => { set(!get()); sync(); });
    const sync = () => toggle.setAttribute("aria-pressed", String(!!get()));
    sync();
    window.addEventListener(event, sync, { signal: lifetime.signal });
  }
  deviceToggle("Keep screen on", "orqella-keep-screen-on", () => adapter.keepScreenOn, adapter.setKeepScreenOn);
  deviceToggle("Keep alive in background", "orqella-background-keep-alive", () => adapter.backgroundKeepAlive, adapter.setBackgroundKeepAlive);
}

async function start() {
  const session = await hub.connect();
  if (session.phase !== "authorized") throw new Error();
  info = await hub.describe();
  const machine = info.config.machine_id;
  const url = new URL(location.href);
  const intent = takeIntent(url, machine);
  const reload = url.searchParams.get("__orqella_reload") === "1" ||
    performance.getEntriesByType("navigation")[0]?.type === "reload";
  url.searchParams.delete("__orqella_reload");
  if (url.href !== location.href) history.replaceState(history.state, "", url);
  if ((await hub.availability({ profile: "modules" })).state !== "available") throw new Error();
  const scope = { product: "io.orqella.focus", hub: machine, target: adapter.client };
  preferences = createPreferences(scope);
  tab = createPreferences({ ...scope, area: "session" });
  rememberNodes(machineLabels([{ ...info.node, online: true, local: true }]));
  picker = createPicker(hub, open, wake, rememberNodes, () => pending?.abort());
  shortcuts = createShortcuts(adapter, info, resolve);
  host = createHost(hub, info, { navigate: open, wake: verifiedWake, nodeFor: id => devices.get(id),
    resolveTarget: resolve, shortcuts,
    title: setTitle, failed, remember, pick: showMenu });
  $("hub").textContent = `Connected to ${info.node.name}`;
  $("menu").disabled = false;
  $("menu").onclick = showMenu;
  $("forget").onclick = () => saveStartup(null).catch(() => message("Could not clear the saved page. Reload to check your choice."));
  clientActions();
  message("");
  shellReady();
  stopWatching = watchShell(hub, info, notice => {
    $("update").hidden = !notice;
    if (!notice) return;
    $("update").textContent = "Dashboard changed";
    $("update").onclick = async () => {
      if (!confirm(`Reload into ${notice.label}? Unsaved work may be lost.`)) return notice.later();
      if (!await notice.reload()) message("Could not verify this dashboard. Open recovery.");
    };
  });
  if (info.onboarding?.completed === false) {
    return problem("Finish setting up this hub", "Open the official UI once for setup. Reload to use Focus.", showMenu, "Continue to picker");
  }
  if (adapter.pagePreference) {
    try { startup = await nativePreference(); }
    catch { startup = undefined; message("Startup preference unavailable. Reconnect to change it."); }
  } else startup = preferences.getItem("startup");
  lifetime.signal.throwIfAborted();
  const last = tab.getItem("return");
  if (!intent && reload && last === "picker") return showMenu();
  const previous = readTarget(last);
  // A bookmark in the address bar passes through the chooser again on
  // reload. Retain this tab's installation check only for that exact page.
  const samePage = intent && !intent.invalid && previous?.kind === "page" &&
    previous.module === intent.module && previous.node === intent.node;
  const requested = samePage ? previous : intent || (reload && previous) || readTarget(startup);
  remember();
  if (!requested) return showMenu();
  if (requested.invalid) return problem("Invalid page request", "Check the hub, machine and module, or choose another page.");
  if (requested.kind && requested.kind !== "page") {
    return problem("Return to the launcher", "Private locations and application sign-ins are not replayed.",
      () => open(requested), "Reopen module");
  }
  await open(requested);
}
function recheck() {
  if (!document.hidden && ["authorized", "reconnecting"].includes(hub.state.phase)) void hub.check();
}
window.addEventListener("focus", recheck);
window.addEventListener("online", recheck);
document.addEventListener("visibilitychange", recheck);
window.addEventListener("pagehide", () => { stop(); hub.close(); }, { once: true });
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
start().catch(() => {
  if (lifetime.signal.aborted) return;
  problem("Cannot start Focus", "Check your connection and hub compatibility, or open recovery.", () => location.reload());
  shellReady();
});
