const identifier = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;
const digest = /^[a-f0-9]{64}$/;
export const valid = value => typeof value === "string" && identifier.test(value);
export const eligible = (module, node) => module.enabled && module.has_page &&
  (module.remote_node || "local") === node && (node === "local" || module.node_scope !== "hub");

export function shortcutLinks({ hub, module, node }, browserOrigin) {
  if (![hub, module, node].every(valid)) return null;
  const desktop = `orqella://module/${module}?hub=${hub}&node=${node}`;
  if (!browserOrigin) return { desktop };
  const url = new URL("/", browserOrigin);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  url.search = new URLSearchParams({ focus: module, focusNode: node, focusHub: hub });
  return { desktop, browser: url.href };
}

// An entry is a hint, never authority. Consume only our own fields.
export function takeIntent(url, hub) {
  const params = url.searchParams;
  const keys = ["focus", "module", "focusNode", "focusHub"];
  if (!keys.some(k => params.has(k))) return null;
  const ids = [...params.getAll("focus"), ...params.getAll("module")];
  const node = params.get("focusNode") ?? "local";
  const owner = params.get("focusHub");
  const ok = ids.length === 1 && valid(ids[0]) && valid(node) &&
    keys.every(k => params.getAll(k).length <= 1) && (owner === null || (valid(owner) && owner === hub)) &&
    (!params.has("focusNode") || owner === hub) &&
    (!params.has("module") || (!params.has("focusNode") && !params.has("focusHub")));
  for (const key of keys) params.delete(key);
  return ok ? { module: ids[0], node } : { invalid: true };
}

export function readTarget(text) {
  if (text == null) return null;
  try {
    const data = JSON.parse(text);
    const { node, module, binding, kind } = data;
    if (Object.keys(data).length === 4 && valid(node) && valid(module) && typeof binding === "string" &&
        digest.test(binding) && ["page", "private", "app"].includes(kind)) {
      return { node, module, binding, kind };
    }
  } catch { /* Never substitute a different target for corrupt storage. */ }
  return { invalid: true };
}

export async function bind(hub, node, module, kind = "page") {
  if (!hub || !valid(node) || !valid(module.id) || !module.instance_id || !eligible(module, node)) return null;
  // The peer digest includes machine identity, installation epoch, provenance
  // and code. Older local hubs fall back to the live installation generation.
  const legacy = node === "local" && !Object.hasOwn(module, "page_continuity");
  const continuity = node !== "local" ? module.resume_id : legacy ? module.instance_id : module.page_continuity;
  if (!continuity || (!legacy && !digest.test(continuity))) return null;
  // permission_revision and grant IDs rotate on every boot. Compare the
  // effective policy, then mount only with this session's live grant IDs.
  const source = JSON.stringify([1, hub, node, module.id, continuity, module.instance_signer || module.git_signer,
    module.version, module.backend_sandbox_effective, [...module.permissions].sort(),
    [...module.granted_permissions].sort(), [...(module.pending_permissions || [])].sort()]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  const binding = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  return { node, module: module.id, binding, kind };
}

export function groupPages(machines, query) {
  const groups = new Map();
  const term = query.trim().toLowerCase();
  for (const { node, pages } of machines) {
    for (const page of pages) {
      if (![page.id, page.name, node.name, node.id].some(value => value.toLowerCase().includes(term))) continue;
      if (!groups.has(page.id)) groups.set(page.id, []);
      groups.get(page.id).push({ node, page });
    }
  }
  return [...groups.values()].sort(([a], [b]) => a.page.name.localeCompare(b.page.name) || a.page.id.localeCompare(b.page.id));
}
