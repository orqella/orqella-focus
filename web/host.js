import { createDownload, createFullscreen, createInstanceHost, createMicrophone, mount } from "./runtime/surfaces.js";
import { presentApp } from "./runtime/apps.js";
import { createInstanceTabs } from "./instance-tabs.js";
import { $, add, button, external, folderPicker, message, settings } from "./controls.js";

// There is one owner per mounted page. A settings visit hides the page but
// does not tear down its document, editor, instance tabs or sockets.
export function createHost(hub, info, { navigate, wake, nodeFor, resolveTarget, title, failed, remember, pick, shortcuts }) {
  const main = document.querySelector("main");
  const adapter = hub.adapter;
  const theme = { ...info.themes.find(t => t.id === info.config.theme), stamp: info.theme_stamp };
  const microphone = createMicrophone();
  let page, editor, application;
  const visible = () => editor || page;
  const pull = (atTop = false) => adapter.setPullToRefresh?.({ refreshable: !application && !editor && !page, atTop });

  function closeApp() {
    const previous = application;
    application = null;
    previous?.controller.abort();
    previous?.root.remove();
    $("closeApp").hidden = true;
    pull();
  }
  function returnFromApp(app) {
    if (app !== application) return;
    closeApp();
    const owner = visible();
    if (!owner) return;
    // Never re-create an auto-launching module on browser Back or native Close.
    const root = add(main, "section", "", "settings");
    add(root, "h1", "Application closed");
    const actions = add(root, "div", "", "row");
    button(actions, "Reopen module", () => {
      root.remove();
      owner.root.hidden = false;
      owner.view?.frame.focus();
      remember(page, "page");
      message("");
    });
    button(actions, "Choose another page", pick).focus();
    owner.returnScreen = root;
    title(page, !!editor);
  }
  $("closeApp").onclick = () => {
    if (application && confirm("Close this application? Unsaved edits may be lost.")) returnFromApp(application);
  };

  async function launch(owner, payload, caller) {
    caller.signal.throwIfAborted();
    if (visible() !== owner || application || owner.launching || owner.root.hidden || owner.view?.frame.hidden) throw new Error();
    if (adapter.client === "browser" && !["localhost", "orqella.localhost", "127.0.0.1"].includes(location.hostname)) {
      message("Full apps need Desktop, Mobile or Connect. Open the app again there.");
      const link = add(owner.root, "a", "Open Connect");
      link.href = "https://orqella.io/connect/";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      throw new Error();
    }
    owner.launching = true;
    remember(page, "app");
    const windows = adapter.appWindows && adapter.openApp;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    caller.signal.addEventListener("abort", cancel, { once: true });
    owner.life.signal.addEventListener("abort", cancel, { once: true });
    const app = { controller };
    if (!windows) {
      application = app;
      app.root = add(main, "div", "", "surface");
      owner.root.hidden = true;
      $("closeApp").hidden = false;
      message("Opening application…");
    }
    try {
      await presentApp(payload, {
        hub, info, adapter, signal: controller.signal,
        ...!windows && {
          show: () => add(app.root, "iframe"),
          onReturn: () => returnFromApp(app),
          onNative: () => message("Close the application to return."),
        },
      });
      if (app === application && !adapter.openApp) message("");
    } catch {
      cancel();
      if (application === app) {
        closeApp();
        owner.root.hidden = false;
      }
      if (visible() === owner) message("Application did not open. Check the result before trying again.");
      throw new Error();
    } finally {
      owner.launching = false;
      caller.signal.removeEventListener("abort", cancel);
    }
  }

  function dispose(owner) {
    if (!owner) return;
    owner.life.abort();
    owner.tabs?.abort();
    owner.fullscreen.dispose();
    owner.view?.dispose();
    owner.returnScreen?.remove();
    owner.root.remove();
  }
  function clear() {
    closeApp();
    const old = [editor, page];
    page = editor = null;
    old.forEach(dispose);
    microphone.cancelAll();
    $("return").hidden = true;
    main.replaceChildren();
    pull(true);
  }
  function back() {
    if (!editor) return;
    closeApp();
    const old = editor;
    editor = null;
    dispose(old);
    page.root.hidden = false;
    if (page.returnScreen) page.returnScreen.remove();
    $("return").hidden = true;
    title(page, false);
    message("");
    page.view.frame.focus();
  }
  $("return").onclick = back;

  function tabs(owner) {
    const { signal } = owner.life;
    window.addEventListener("message", event => {
      const frame = owner.view?.frame;
      if (!frame || event.source !== frame.contentWindow || !event.ports[0] ||
          event.data?.type !== "orqella:instance-tabs" || owner.paused || owner.tabs ||
          hub.state.phase !== "authorized") return;
      const url = new URL(frame.src);
      const nonce = new URLSearchParams(url.hash.slice(1)).get("__orqella_frame");
      const origin = frame.sandbox.contains("allow-same-origin") ? url.origin : "null";
      if (event.origin !== origin || !nonce || event.data.nonce !== nonce) return;
      const channel = owner.tabs = new AbortController();
      const current = () => !channel.signal.aborted && page === owner && !owner.paused && hub.state.phase === "authorized";
      createInstanceTabs(hub).attach({
        frame, channel: { signal: channel.signal, nonce }, port: event.ports[0],
        source: () => owner.module, node: nodeFor, theme: () => theme,
        toast: (heading, detail) => message(`${heading}. ${detail}`), current, openExternalUrl: external,
        resolveTarget,
        selected(id, target, record, paused) {
          if (owner.active === id && owner.activePaused === !!paused) return;
          if (owner.activePaused && !paused) message("");
          owner.active = id;
          owner.activePaused = !!paused;
          owner.activeRecord = target ? record : owner.record;
          if (visible() === owner) title(owner, false);
          if (!application && owner.activeRecord) remember({ record: owner.activeRecord }, paused ? "private" : "page");
          else if (!application) remember({}, "page");
        },
      });
    }, { signal });
  }

  function show(target, surface = "page", path = "/") {
    const editing = surface === "settings";
    if (editing) {
      if (!page || application || editor) throw new Error();
      page.root.hidden = true;
      if (page.returnScreen) page.returnScreen.hidden = true;
      $("return").hidden = false;
    } else clear();
    const owner = {
      ...target, root: add(main, "div", "", "surface"), life: new AbortController(), fullscreen: createFullscreen(),
    };
    if (editing) editor = owner;
    else page = owner;
    const { node, module, life, root } = owner;
    title(page, editing);
    pull();
    const instances = !editing && module.instances?.navigation === 1 && info.platform.features.includes("modules.instances");
    const onLink = (link, caller) => {
      if (visible() !== owner || application || owner.root.hidden || owner.view?.frame.hidden || owner.paused) throw new Error();
      return navigate(link, caller);
    };
    const openApp = (payload, caller) => launch(owner, payload, caller);
    const openLink = ({ url }, caller) => external(url, caller.signal, owner.view.frame);
    if (!editing) remember(owner, path === "/" ? "page" : "private");
    if (instances) tabs(owner);
    if (editing) {
      settings(root, hub, owner, life.signal, next => {
        owner.module = next;
        page.module = next;
        page.view.update({ module: next });
        owner.view?.update({ module: next });
      });
      if (!module.has_settings) return message("");
    }
    owner.view = mount(root, {
      hub, node, module, surface, path, theme, microphone, instanceTabs: instances,
      handlers: {
        instances: instances ? createInstanceHost(hub.request, onLink) : undefined,
        download: createDownload(),
        "external.open": openLink,
        "shell.fullscreen": owner.fullscreen.request,
        "system.pick_directory": (params, caller) => folderPicker(hub, node, params, caller),
        "module.open": ({ path }, caller) => onLink({ node: node.id, module: module.id, path }, caller),
        "modules.open": onLink,
        "modules.wake": wake,
        "app.open": openApp,
        "hook.open": async (intent, caller) => {
          if (intent.external) return openLink(intent, caller);
          if (intent.app) return openApp(intent.app, caller);
          if (!intent.module) return false;
          await onLink({ node: intent.node || node.id, module: intent.module, path: intent.path }, caller);
          return true;
        },
      },
      onEvent(event) {
        if (life.signal.aborted) return;
        if (event.type === "loading") {
          owner.tabs?.abort();
          owner.tabs = null;
          message("Opening page…");
        }
        if (event.type === "scroll") pull(event.atTop);
        if (event.type === "paused") {
          owner.paused = true;
          shortcuts(null);
          message(`${node.name} disconnected. Keeping the page open.`);
        }
        if (["ready", "resumed"].includes(event.type)) {
          owner.paused = false;
          if (event.type === "resumed" && !editing && !application && !owner.activePaused && path === "/") {
            shortcuts(owner.active ? owner.activeRecord : owner.record);
          }
          if (!application) message("");
        }
        if (["replaced", "unavailable", "closed", "timeout", "error"].includes(event.type)) {
          owner.tabs?.abort();
          if (event.type === "replaced") owner.paused = true;
          failed(owner, event);
        }
      },
    });
  }
  return { clear, show, back, get page() { return page; }, get editing() { return !!editor; },
    get busy() { return !!application; } };
}
