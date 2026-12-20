import { settingsFields, saveModuleSettings } from "./runtime/admin.js";
import { openExternal, reviewInstances } from "./runtime/surfaces.js";

export const $ = id => document.getElementById(id);
export function add(parent, tag, text = "", className = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  parent.append(el);
  return el;
}
export function button(parent, text, run) {
  const el = add(parent, "button", text);
  el.type = "button";
  el.onclick = async () => {
    if (el.disabled) return;
    el.disabled = true;
    try { await run(); }
    catch (error) {
      if (error.name !== "AbortError") message("Action unavailable. Check the connection and permissions.");
    } finally { el.disabled = false; }
  };
  return el;
}
export function message(text) {
  $($("switcher").open ? "progress" : "status").textContent = text;
}
export function external(url, signal, frame) {
  return openExternal(url, { signal, frame, offer(prompt) {
    const modal = add(document.body, "dialog");
    add(modal, "p", `Open a link to ${prompt.host}?`);
    const actions = add(modal, "div", "", "row");
    button(actions, "Dismiss", prompt.dismiss);
    button(actions, "Open", () => {
      if (!prompt.open()) message("Allow pop-ups to open this link.");
    });
    modal.oncancel = prompt.dismiss;
    modal.showModal();
    return () => { modal.close(); modal.remove(); };
  } });
}

export function folderPicker(hub, owner, { node, title, start, verify }, { signal }) {
  signal.throwIfAborted();
  if (node !== owner.id || document.querySelector("#folders")) throw new Error("Unavailable");
  return new Promise(resolve => {
    const modal = add(document.body, "dialog");
    modal.id = "folders";
    add(modal, "h1", `Choose folder · ${owner.name}`);
    if (title) add(modal, "p", title.slice(0, 160));
    const path = add(modal, "p");
    const contents = add(modal, "div", "", "folders");
    const row = add(modal, "div", "", "row");
    let cursor, pending;
    function finish(value) {
      signal.removeEventListener("abort", cancel);
      pending?.abort();
      modal.close();
      modal.remove();
      resolve(value);
    }
    const cancel = () => finish({ cancelled: true });
    const up = button(row, "Up", () => browse(cursor.parent));
    button(row, "Cancel", cancel);
    const choose = button(row, "Choose this folder", () => finish({ path: cursor.path }));
    async function browse(value) {
      pending?.abort();
      pending = new AbortController();
      const child = pending.signal;
      choose.disabled = up.disabled = true;
      contents.replaceChildren();
      path.textContent = "Loading…";
      try {
        await verify(child);
        child.throwIfAborted();
        const prefix = node === "local" ? "" : `/nodes/${encodeURIComponent(node)}`;
        const reply = await hub.request(`/api/v1${prefix}/fs/dirs?${new URLSearchParams(value ? { path: value } : {})}`, { signal: child });
        child.throwIfAborted();
        cursor = reply;
        path.textContent = reply.path;
        for (const entry of reply.entries) button(contents, entry.name, () => browse(entry.path));
        up.disabled = !reply.parent;
        choose.disabled = !reply.path;
      } catch {
        if (!child.aborted) path.textContent = "Folder unavailable. Check access on this machine.";
      }
    }
    // browse owns the button state, including when the root has no parent.
    up.onclick = () => browse(cursor.parent);
    modal.oncancel = cancel;
    signal.addEventListener("abort", cancel, { once: true });
    modal.showModal();
    void browse(start);
  });
}

export function settings(root, hub, page, signal, changed) {
  const fields = settingsFields(page.module);
  if (!fields.length) return;
  const form = add(root, "form", "", "settings");
  const readers = fields.map(field => {
    const label = add(form, "label", field.label);
    const input = add(label, field.type === "select" ? "select" : "input");
    input.name = field.key;
    if (field.type === "select") {
      for (const option of field.options) input.add(new Option(option.label, option.value));
    } else {
      input.type = field.type === "boolean" ? "checkbox" : field.type;
      if (field.type === "number") {
        input.min = field.min ?? "";
        input.max = field.max ?? "";
        input.step = field.step ?? "any";
        input.required = true;
      }
    }
    const value = page.module.config[field.key] ?? field.default;
    if (field.type === "boolean") input.checked = value;
    else input.value = value;
    if (field.help) add(label, "small", field.help);
    const read = () => field.type === "boolean" ? input.checked : field.type === "number" ? input.valueAsNumber : input.value;
    return { key: field.key, read, initial: read() };
  });
  const save = add(form, "button", "Save settings");
  const status = add(form, "p");
  status.setAttribute("role", "status");
  if (!page.module.config_revision) {
    save.disabled = true;
    status.textContent = "Update this machine to edit settings.";
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled || signal.aborted) return;
    const values = readers.map(item => [item, item.read()]);
    const edits = Object.fromEntries(values.filter(([item, value]) => item.initial !== value).map(([item, value]) => [item.key, value]));
    if (!Object.keys(edits).length) return;
    save.disabled = true;
    try {
      const result = await saveModuleSettings(hub.target(page.node.id), page.module, edits, signal);
      signal.throwIfAborted();
      for (const [item, value] of values) item.initial = value;
      changed(result.module);
      status.textContent = result.sidecar_error ? "Saved. Check the sidecar in the official UI." : "Settings saved.";
      save.disabled = false;
    } catch {
      status.textContent = "Save not confirmed. Reopen settings and check the result before trying again.";
    }
  };
}

export async function enroll(hub, info, page, signal) {
  const target = { machine: info.config.machine_id, node: page.node.id, module: page.module.id };
  const choice = page.module.instances?.navigation === 1 && info.platform.features.includes("instances.home")
    ? await reviewInstances(hub.request, target, signal) : "single";
  if (!choice) return;
  signal.throwIfAborted();
  const grant = choice.grant || await hub.request("/api/v1/pages/access", { method: "POST", body: target, signal });
  const host = new URL(grant.origin).hostname;
  if (grant.origin !== `http://${host}` || !/^[a-f0-9]{48}\.pages\.orqella\.invalid$/.test(host) ||
      !/^[a-f0-9]{32}$/.test(grant.code)) throw new Error("Invalid page");
  const lease = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
  const base = await hub.adapter.resolveApp({ host, node: choice.grant ? "local" : target.node, mount: choice.mount || target.module }, lease);
  lease.throwIfAborted();
  if (!await hub.adapter.openApp({ title: choice.grant ? page.module.name : `${grant.title} · ${page.node.name}`,
    url: `${base}/?__orqella_access=${grant.code}` }, lease)) throw new Error("Page unavailable");
}
