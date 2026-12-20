import { $, add, button, message } from "./controls.js";
import { eligible, groupPages } from "./targets.js";
import { machineLabels } from "./runtime/kit.js";

// Keep only presentation data. Selection always fetches a new inventory.
export function createPicker(hub, open, wake, remember, cancelNavigation) {
  const cache = new Map();
  const modal = $("switcher");
  const list = $("list");
  let expanded, discovery, previous;
  const rows = new Map();

  function draw() {
    const groups = groupPages(rows.values(), $("search").value);
    const active = document.activeElement;
    const focus = active?.dataset.key;
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const group of groups) {
      const { page } = group[0];
      const item = add(list, "div");
      const many = group.length > 1;
      function choose({ node }) {
        return node.online ? open({ module: page.id, node: node.id }) : wake(node, page.id);
      }
      const pick = button(item, page.name, () => {
        if (!many) return choose(group[0]);
        expanded = expanded === page.id ? null : page.id;
        draw();
      });
      pick.dataset.key = `app:${page.id}`;
      pick.dataset.page = page.id;
      const target = group[0].node;
      const suffix = many ? `${group.length} machines ›` : target.online ? target.name : `Offline · ${target.name}`;
      const namesake = groups.some(([other]) => other.page.id !== page.id && other.page.name === page.name);
      add(pick, "small", namesake ? `${page.id} · ${suffix}` : suffix);
      if (!many) pick.disabled = !target.online && !target.wake;
      if (many) pick.setAttribute("aria-expanded", String(expanded === page.id));
      if (many && expanded === page.id) {
        const members = add(item, "div", "", "members");
        for (const entry of group) {
          const { node } = entry;
          const member = button(members, node.label, () => choose(entry));
          member.dataset.key = `${page.id}:${node.id}`;
          member.dataset.node = node.id;
          if (!node.online) {
            add(member, "small", node.wake ? "Wake…" : "Offline");
            member.disabled = !node.wake;
          }
        }
      }
    }
    if (!groups.length) add(list, "small", $("search").value ? "No matching pages." : "No enabled pages found.");
    $("machines").replaceChildren();
    for (const { node, failed } of rows.values()) {
      if (node.online && !failed) continue;
      const reason = node.access_denied ? "Access denied" : failed ? "Could not load pages" : "Offline";
      if (node.wake && !node.online && !node.access_denied) {
        button($("machines"), `Wake ${node.label}…`, () => wake(node));
      } else add($("machines"), "p", `${node.label} · ${reason}`);
    }
    list.scrollTop = scroll;
    if (focus) ([...list.querySelectorAll("button")].find(b => b.dataset.key === focus) || $("search")).focus({ preventScroll: true });
  }

  async function refresh() {
    discovery?.abort();
    discovery = new AbortController();
    const { signal } = discovery;
    message("Checking machines…");
    try {
      const nodes = machineLabels(await hub.nodes(signal));
      signal.throwIfAborted();
      rows.clear();
      remember(nodes);
      for (const node of nodes) {
        if (node.access_denied) cache.delete(node.id);
        rows.set(node.id, { node, pages: node.online ? [] : cache.get(node.id) || [] });
      }
      draw();
      const queue = nodes.filter(n => n.online && !n.access_denied);
      async function load() {
        while (!signal.aborted && queue.length) {
          const node = queue.shift();
          try {
            const modules = await hub.target(node.id).modules(signal);
            if (signal.aborted) return;
            const pages = modules.filter(m => eligible(m, node.id)).map(({ id, name }) => ({ id, name }));
            cache.set(node.id, pages);
            rows.set(node.id, { node, pages });
          } catch {
            if (signal.aborted) return;
            rows.set(node.id, { node, pages: [], failed: true });
          }
          draw();
        }
      }
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, load));
      if (!signal.aborted && $("progress").textContent === "Checking machines…") message("");
    } catch {
      if (!signal.aborted) message("Cannot load machines. Check the hub connection.");
    }
  }
  function close() {
    discovery?.abort();
    if (modal.open) modal.close();
    if (previous?.isConnected) previous.focus({ preventScroll: true });
  }
  function show() {
    if (!modal.open) {
      previous = document.activeElement;
      expanded = null;
      $("search").value = "";
      modal.showModal();
      $("search").focus();
    }
    void refresh();
  }
  function dismiss() {
    cancelNavigation();
    close();
  }
  modal.oncancel = event => { event.preventDefault(); dismiss(); };
  $("dismiss").onclick = dismiss;
  $("refresh").onclick = refresh;
  $("search").oninput = draw;
  $("search").onkeydown = event => {
    if (event.key === "Enter") list.querySelector("button:not(:disabled)")?.click();
    if (event.key === "ArrowDown") list.querySelector("button:not(:disabled)")?.focus();
  };
  list.onkeydown = event => {
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...list.querySelectorAll("button:not(:disabled)")];
    const next = buttons.indexOf(event.target) + (event.key === "ArrowUp" ? -1 : 1);
    (buttons[next] || $("search")).focus();
  };
  return { close, show, refresh };
}
