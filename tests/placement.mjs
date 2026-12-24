import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { archive, headers, install, launch, machine, manifest, sample, verifyConnect } from "./fixture.mjs";

test("chooser, node-only peer, restart, changed grants and independent profiles", { timeout: 120000 }, async t => {
  const peer = await machine(t, { machineId: "remote", version: "2.0.0", permissions: ["storage"] });
  const config = join(peer.home, "config/config.toml");
  const text = await readFile(config, "utf8");
  await writeFile(config, /^dashboard = true$/m.test(text) ? text.replace(/^dashboard = true$/m, "dashboard = false")
    : text.replace("[server]", "[server]\ndashboard = false"));
  await peer.restart();
  assert.equal((await (await fetch(peer.origin)).json()).code, "dashboard_disabled");
  const hub = await machine(t, { peer, machineId: "desk", secondCard: true, permissions: ["storage"] });
  const browser = await launch(t);
  const context = await browser.newContext({ viewport: { width: 390, height: 840 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.name));
  const recovery = "/__orqella/recovery";
  const remote = "/?focus=sample&focusNode=peer&focusHub=desk";
  const official = p => p.waitForFunction(() => window.OrqellaShell?.installation === "official");
  const choice = page.locator("article", { hasText: "io.orqella.focus" });
  const goto = path => page.goto(hub.origin + path);
  await hub.unlock(page, remote);
  await page.getByText(/Could not open Focus/).waitFor();
  install(hub);
  await goto(remote);
  await sample(page, 2);
  assert.equal(page.url(), hub.origin + remote);
  await page.locator("#shortcuts").click();
  assert.equal(await page.getByLabel("Browser bookmark").inputValue(), page.url());
  assert.match(await page.locator("#options").innerText(), /Share menu.*bookmark/);
  assert.doesNotMatch(await page.locator("#options").innerText(), /Ctrl\+D/);
  assert.equal(await page.locator("#options a").getAttribute("href"), "https://orqella.io/docs/#/guides/home-screen");
  assert.equal(await page.locator("#desktopLink").inputValue(), "orqella://module/sample?hub=desk&node=peer");
  await page.getByRole("button", { name: "Copy link", exact: true }).click();
  await page.locator("#linkStatus").filter({ hasText: /copied|selected/ }).waitFor();
  await page.keyboard.press("Escape");
  const fresh = await page.context().newPage();
  await fresh.goto(page.url());
  await sample(fresh, 2);
  await fresh.locator("#menu").click();
  fresh.once("dialog", dialog => dialog.accept());
  await fresh.locator("#usual").click();
  await official(fresh);
  await fresh.close();
  await page.reload();
  await sample(page, 2);
  await goto("/");
  await official(page);
  for (const query of ["focus=sample&focus=unknown", "focus=sample&focusNode=peer",
    "focus=sample&focusHub=other", "focus=sample&path=private"]) {
    await goto("/?" + query);
    await page.getByText(/Could not open Focus/).waitFor();
    assert.equal(new URL(page.url()).pathname, recovery);
    assert.equal(await page.locator("iframe").count(), 0);
  }
  await goto(recovery);
  await choice.getByRole("button", { name: "Use on this client", exact: true }).click();
  await page.locator("[data-page=sample][aria-expanded=false]").waitFor();
  assert.equal(await page.locator("[data-page=second]").count(), 0);
  await page.locator("#search").fill("sample");
  await page.locator("#search").press("Enter");
  await page.locator("[data-node=local]").click();
  await sample(page, 1);
  await page.locator("#menu").click();
  await page.getByText("Open at startup").click();
  await page.getByText("Start: sample · local").waitFor();
  await page.keyboard.press("Escape");
  await goto(remote);
  await sample(page, 2);
  await page.reload();
  await sample(page, 2);
  await goto("/");
  await sample(page, 1);
  await page.goto("about:blank");
  await hub.restart();
  await hub.unlock(page, "/");
  await sample(page, 1);
  t.diagnostic("Verified remote reload, local startup after daemon restart and no fallback on invalid hints");
  const bookmark = page.url();
  assert.equal(new URL(bookmark).searchParams.get("focusNode"), "local");
  // Change access while this tab isn't watching. Its stored binding must
  // survive the chooser even when the address contains a complete intent.
  await page.goto("about:blank");
  const path = hub.origin + "/api/v1/nodes/local/modules";
  const current = (await (await page.request.get(path, { headers })).json()).find(m => m.id === "sample");
  const granted = await page.request.post(path + "/sample/permissions/reviewed", { headers, data: {
    permission_revision: current.permission_revision, permissions: [], sandbox_acknowledged: true,
  } });
  assert.ok(granted.ok());
  await page.goto(bookmark);
  await page.getByText(/Installation, publisher or permissions changed/).waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  await goto("/");
  await page.getByText(/Installation, publisher or permissions changed/).waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  await page.getByText("Open this copy once").click();
  await sample(page, 1);
  await goto(remote);
  await sample(page, 2);
  const draft = page.frameLocator("main iframe").locator("body");
  await draft.evaluate(body => body.dataset.draft = "unsent");
  let writes = 0;
  page.on("request", request => {
    if (request.method() === "POST" && request.url().endsWith("/sample/rpc") &&
        request.postDataJSON().method === "storage.set") writes++;
  });
  await draft.evaluate(() => orqella.call("storage.set", { key: "sample", value: "once" }));
  assert.equal(writes, 1);
  await peer.stop();
  await page.getByText(/disconnected.*Keeping/).waitFor({ timeout: 30000 });
  await page.locator("#shortcuts").waitFor({ state: "hidden" });
  assert.equal(await draft.getAttribute("data-draft"), "unsent");
  t.diagnostic("Grant change required review; peer outage preserved the draft");
  await peer.restart();
  await page.waitForFunction(() => document.querySelector("#status").textContent === "", null, { timeout: 30000 });
  assert.equal(await draft.getAttribute("data-draft"), "unsent");
  assert.equal(writes, 1);
  await page.locator("#menu").click();
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#switcher").getByText("Open official UI once").click();
  await official(page);
  const other = await browser.newPage();
  await hub.unlock(other);
  await official(other);
  assert.equal(JSON.parse(hub.shell("list")).default, "embedded");
  assert.deepEqual(errors, []);
});

test("checked settings, trusted folder selection and same-version replacement", { timeout: 45000 }, async t => {
  const hub = await machine(t, { machineId: "desk", permissions: ["fs.pick"] });
  install(hub);
  const page = await (await launch(t)).newPage();
  page.setDefaultTimeout(9000);
  await hub.unlock(page, "/__orqella/recovery");
  await page.locator("article", { hasText: "io.orqella.focus" }).getByText("Use on this client").click();
  await page.locator("[data-page=sample]").click();
  await sample(page, 1);
  const path = hub.origin + "/api/v1/nodes/local/modules";
  const [initial] = await (await page.request.get(path, { headers })).json();
  const grant = await page.request.post(`${path}/sample/permissions/reviewed`, { headers, data: {
    permissions: ["fs.pick"], permission_revision: initial.permission_revision,
  } });
  assert.ok(grant.ok());
  await page.goto(hub.origin + "/?module=sample");
  await sample(page, 1);
  const view = page.frameLocator("main iframe:visible").locator("body");
  const folder = view.evaluate((_, start) => orqella.call("system.pick_directory", { start }), hub.folders);
  await page.getByText("only-1.0.0", { exact: true }).click();
  await page.getByText("Choose this folder").click();
  assert.deepEqual(await folder, { path: join(hub.folders, "only-1.0.0") });
  await view.evaluate(body => body.dataset.draft = "preserved");
  await page.locator("#menu").click();
  await page.getByText("Open at startup").click();
  await page.getByText("Start: sample · local").waitFor();
  await page.getByText("Module settings").click();
  await page.getByLabel("Caption").fill("Updated");
  await page.getByText("Save settings").click();
  await page.getByText("Settings saved.").waitFor();
  await page.getByText("Back to page").click();
  assert.equal(await view.getAttribute("data-draft"), "preserved");
  assert.equal(await view.evaluate(() => orqella.context.config.caption), "Updated");
  assert.ok((await page.request.post(`${path}/install`, { headers, data: { path: join(hub.home, "sample") } })).ok());
  await page.getByText(/Installation changed/).waitFor();
  await page.locator("#shortcuts").waitFor({ state: "hidden" });
  assert.equal(await view.getAttribute("data-draft"), "preserved");
  await page.goto(hub.origin);
  await page.getByText(/Installation, publisher or permissions changed/).waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
});

test("closing a pending sign-in cancels delivery; reload and session loss never replay it", { timeout: 45000 }, async t => {
  const paths = [];
  let received;
  const waiting = new Promise(resolve => { received = resolve; });
  const app = createServer((req, res) => {
    paths.push(req.url);
    if (req.url === "/one-time") received(res);
    else res.end("Unexpected destination");
  });
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(() => { app.closeAllConnections(); app.close(); });
  const hub = await machine(t, { machineId: "desk", apps: app.address().port, permissions: ["app.open"] });
  install(hub);
  const page = await (await launch(t)).newPage();
  page.setDefaultTimeout(9000);
  await hub.unlock(page, "/__orqella/recovery");
  await page.locator("#install").waitFor();
  const path = hub.origin + "/api/v1/nodes/local/modules";
  const [{ permission_revision }] = await (await page.request.get(path, { headers })).json();
  assert.ok((await page.request.post(`${path}/sample/permissions/reviewed`, { headers, data: {
    permissions: ["app.open"], permission_revision,
  } })).ok());
  await page.locator("article", { hasText: "io.orqella.focus" }).getByText("Use on this client").click();
  await page.locator("[data-page=sample]").click();
  await sample(page, 1);
  const calls = [];
  page.on("request", req => {
    const url = new URL(req.url());
    if (url.pathname.startsWith("/api/v1/apps/")) calls.push(url.pathname);
  });
  await page.frameLocator("main iframe").locator("body").evaluate(() => {
    void orqella.call("app.open", { mount: "demo", handoff: "/one-time", path: "/private" }).catch(() => {});
  });
  const response = await waiting;
  assert.equal(new URL(page.url()).search, "");
  await page.locator("#shortcuts").waitFor({ state: "hidden" });
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#closeApp").click();
  await page.getByText("Application closed").waitFor();
  response.end("Late response");
  const state = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state, location.href]));
  assert.doesNotMatch(state, /one-time|\/private|__orqella_access|demo\.orqella/);
  const chooser = (await (await page.request.get(`${hub.origin}/healthz`)).json()).focus_entry === 1;
  await page.reload();
  // Older choosers cannot distinguish a reload from a fresh visit.
  const reopen = chooser ? page.getByText("Reopen module") : page.locator("[data-page=sample]");
  await reopen.waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  await reopen.click();
  await sample(page, 1);
  await page.context().clearCookies();
  await page.evaluate(() => dispatchEvent(new Event("focus")));
  await page.getByText("Open Orqella again").waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  assert.deepEqual(paths, ["/one-time"]);
  assert.deepEqual(calls, ["/api/v1/apps/access"]);
});

test("official dashboard opens a page in the independent shell", {
  skip: !process.env.ORQELLA_OFFICIAL_PACKAGE, timeout: 45000,
}, async t => {
  const hub = await machine(t, { machineId: "desk" });
  install(hub);
  install(hub, process.env.ORQELLA_OFFICIAL_PACKAGE);
  const page = await (await launch(t)).newPage();
  await hub.unlock(page, "/__orqella/recovery");
  await page.locator("article", { hasText: "io.orqella.shell" }).getByText("Use once", { exact: true }).click();
  await page.locator("[data-module=sample]").first().click();
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#focusModule").click();
  await sample(page, 1);
  assert.equal(await page.evaluate(() => OrqellaShell.descriptor.product.id), "io.orqella.focus");
});

test("Desktop without native creation can copy a bound link without exposing its gateway", { timeout: 30000 }, async t => {
  const hub = await machine(t, { machineId: "desk" });
  install(hub);
  const page = await (await launch(t)).newPage();
  await hub.unlock(page, "/__orqella/recovery");
  await page.locator("#install").waitFor();
  await page.addInitScript(() => {
    if (window === top) Object.defineProperty(window, "OrqellaClient", {
      value: Object.freeze({ version: 1, client: "desktop" }),
    });
  });
  await page.goto(hub.origin + "/?focus=sample");
  await sample(page, 1);
  await page.locator("#shortcuts").click();
  assert.equal(await page.locator("#desktopLink").inputValue(), "orqella://module/sample?hub=desk&node=local");
  assert.equal(await page.locator("#bookmark").count(), 0);
  await page.getByText(/Update Desktop to create/).waitFor();
});

test("Connect binds the page, SDK and recovery to one live tab", {
  skip: !process.env.ORQELLA_CONNECT_SITE || !manifest.connect_report, timeout: 90000,
}, async t => {
  const browser = await launch(t);
  const peer = await machine(t, { machineId: "remote", version: "2.0.0" });
  await verifyConnect({ machine: (t, options) => machine(t, { ...options, peer }), browser, manifest,
    fixture: t, site: process.env.ORQELLA_CONNECT_SITE,
    path: archive, scenario(name, run) { t.diagnostic(name); return run(); },
    async recover(shell) {
      await shell.locator("button[data-page=sample]").click();
      await shell.locator("[data-node=peer]").click();
      await sample(shell, 2);
      const page = shell.locator("body").page();
      const bookmarks = await shell.locator("body").evaluate(() => !!OrqellaClient.setFocusTarget);
      if (bookmarks) {
        const url = new URL(page.url());
        assert.equal(url.pathname, "/connect/");
        assert.deepEqual(Object.fromEntries(url.searchParams), {
          hub: "https://studio:9443", focus: "sample", focusHub: "studio", focusNode: "peer",
        });
        await shell.locator("#shortcuts").click();
        assert.equal(await shell.locator("#bookmark").inputValue(), url.href);
        await page.keyboard.press("Escape");
        const transport = await shell.locator("body").evaluate(() => OrqellaClient.transportId);
        await page.reload();
        await sample(shell, 2);
        assert.equal(page.url(), url.href);
        assert.notEqual(await shell.locator("body").evaluate(() => OrqellaClient.transportId), transport);
        url.searchParams.set("hub", "https://studio:11443");
        await page.goto(url.href);
        await sample(shell, 2);
        assert.equal(page.url(), url.href);
        await shell.locator("body").evaluate(() => {
          parent.previousTarget = OrqellaClient.setFocusTarget;
        });
      }
      await shell.locator("#menu").click();
      const link = shell.locator("#switcher a[href*='/__orqella/recovery']");
      link.page().once("dialog", dialog => dialog.accept());
      await link.click();
      await shell.locator("#products").waitFor();
      if (bookmarks) assert.equal(await page.evaluate(() =>
        window.previousTarget({ hub: "studio", node: "local", module: "sample" })), null);
      assert.equal(new URL(page.url()).search, "");
    },
  });
});
