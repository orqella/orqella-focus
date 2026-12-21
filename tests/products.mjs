// Run only with reviewed module checkouts. These tests grant backend access
// to disposable installations, including real local PTYs on Linux.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { daemon, headers, install, launch, machine } from "./fixture.mjs";

const source = resolve(process.env.ORQELLA_TEST_MODULES);
const products = ["terminal", "files", "system"];
async function prepare(instance, node) {
  await instance.stop();
  const home = instance.home;
  const user = join(home, "user");
  await mkdir(join(user, `folder-${node}`));
  await writeFile(join(user, `folder-${node}`, `${node}.txt`), `hello ${node}`);
  for (const id of products) {
    const cwd = join(source, id);
    const dir = join(home, id);
    const files = execFileSync("git", ["ls-files", "backend", "ui", "module.toml"], { cwd, encoding: "utf8" });
    for (const file of files.trim().split("\n")) {
      await mkdir(join(dir, file, ".."), { recursive: true });
      await copyFile(join(cwd, file), join(dir, file));
    }
    execFileSync(daemon, ["module", "install", dir], {
      env: { HOME: user, ORQELLA_HOME: home, PATH: process.env.PATH }, stdio: "pipe",
    });
  }
  await instance.restart();
}

test("Terminal, Files and System in two independent installations", { timeout: 150000 }, async t => {
  const peer = await machine(t, { machineId: "studio" });
  const hub = await machine(t, { machineId: "desk", routes: [peer.routeAs("studio")] });
  await Promise.all([prepare(peer, "studio"), prepare(hub, "local")]);
  install(hub);
  const page = await (await launch(t)).newPage();
  page.setDefaultTimeout(15000);
  const sockets = new Set();
  page.on("websocket", socket => {
    const url = new URL(socket.url());
    if (!url.pathname.includes("/ws/terminal")) return;
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  const errors = [];
  page.on("pageerror", error => errors.push(error.name));
  await hub.unlock(page, "/?focus=sample");
  await page.locator("main iframe").waitFor();
  const live = await page.request.post(`${hub.origin}/api/v1/nodes/studio/probe`, { headers, data: {} });
  assert.ok((await live.json()).some(n => n.id === "studio" && n.online));
  for (const node of ["local", "studio"]) {
    const path = `${hub.origin}/api/v1/nodes/${node}/modules`;
    const modules = await (await page.request.get(path, { headers })).json();
    for (const id of products) {
      const { permissions, permission_revision } = modules.find(m => m.id === id);
      const result = await page.request.post(`${path}/${id}/permissions/reviewed`, { headers, data: {
        permissions: permissions.filter(p => p !== "agent"), permission_revision, sandbox_acknowledged: true,
      } });
      assert.ok(result.ok() && !(await result.json()).sidecar_error, `cannot start ${node}:${id}`);
    }
  }
  const open = id => page.goto(`${hub.origin}/?focus=${id}`);
  const view = page.frameLocator("main iframe:visible");
  const current = () => view.locator("body").evaluate(() => orqella.context.module.remote_node || "local");
  const choose = page.getByRole("dialog", { name: "Choose machine" });
  await open("terminal");
  await page.getByRole("tab").first().waitFor();
  await page.getByRole("button", { name: "New tab", exact: true }).click();
  const destinations = page.locator(".instance-menu button");
  await destinations.nth(1).waitFor();
  await destinations.filter({ hasText: "Peer" }).click();
  await page.getByRole("tab").nth(1).waitFor();
  await page.waitForFunction(() => document.querySelector("#title").textContent.includes("Peer"));
  assert.equal(await current(), "studio");
  assert.equal(new URL(page.url()).searchParams.get("focusNode"), "studio");
  await page.locator("#shortcuts").click();
  assert.equal(await page.locator("#desktopLink").inputValue(), "orqella://module/terminal?hub=desk&node=studio");
  await page.keyboard.press("Escape");
  await view.locator(".xterm").waitFor();
  await page.getByRole("tab").first().click();
  assert.equal(await current(), "local");
  assert.equal(new URL(page.url()).searchParams.get("focusNode"), "local");
  await page.getByRole("tab").nth(1).click();
  assert.equal(await current(), "studio");
  await page.locator("#menu").click();
  await page.getByText("Open at startup").click();
  await page.getByText("Start: terminal · studio").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("main iframe").count(), 2);
  assert.equal(sockets.size, 2);
  t.diagnostic("Two live PTY sockets, separate machine contexts and retained documents");
  const remote = `${hub.origin}/api/v1/nodes/studio/modules`;
  const terminal = (await (await page.request.get(remote, { headers })).json()).find(m => m.id === "terminal");
  const ended = Promise.race([...sockets].map(socket => new Promise(resolve => socket.once("close", () => resolve(socket)))));
  const revoked = await page.request.post(`${remote}/terminal/permissions/reviewed`, { headers, data: {
    permission_revision: terminal.permission_revision, permissions: [], sandbox_acknowledged: true,
  } });
  assert.ok(revoked.ok());
  assert.match(new URL((await ended).url()).pathname, /\/studio\//);
  assert.ok((await page.request.post(`${remote}/terminal/disable`, { headers, data: {} })).ok());
  await page.getByText(/Select a tab to continue/).waitFor();
  assert.equal(await page.locator("main iframe:visible").count(), 0);
  assert.equal(new URL(page.url()).search, "");
  assert.equal(sockets.size, 1);
  await page.getByRole("tab").click();
  assert.equal(await current(), "local");
  t.diagnostic("Live grant withdrawal closed the peer socket; disable did not reveal the local prompt");
  // A removed subframe can disappear from CDP before the socket close
  // event. Check attachment on the actual sidecar across navigation.
  const local = `${hub.origin}/api/v1/nodes/local/modules`;
  const { grant_ids, instance_id } = (await (await page.request.get(local, { headers })).json()).find(m => m.id === "terminal");
  async function attached() {
    const reply = await page.request.post(`${local}/terminal/rpc`, { headers, data: {
      grant_ids, instance_id, method: "backend.request", params: { path: "/api/status" },
    } });
    const { result } = await reply.json();
    return result.sessions.map(session => session.attached);
  }
  assert.deepEqual(await attached(), [1]);
  await page.locator("#menu").click();
  await page.locator("[data-page=files][aria-expanded=false]").click();
  page.once("dialog", dialog => dialog.accept());
  await page.locator("[data-node=local]").click();
  for (const node of ["local", "studio"]) {
    await view.getByText(`folder-${node}`, { exact: true }).first().dblclick();
    await view.getByText(`${node}.txt`, { exact: true }).first().waitFor();
    assert.equal(await current(), node);
    await view.locator(".files-machine").click();
    await (node === "local" ? choose.getByText("Peer") : choose.locator("button").first()).click();
  }
  await view.getByText("local.txt", { exact: true }).first().waitFor();
  assert.equal(await view.getByText("studio.txt", { exact: true }).count(), 0);
  assert.deepEqual(await attached(), [0]);
  t.diagnostic("Files retained independent folders; Terminal sockets closed on navigation");
  await open("system");
  await view.getByText("Compare storage").click();
  await page.getByText("Include these machines").click();
  await view.locator("#machine-summary span", { hasText: "free of" }).nth(1).waitFor();
  await view.locator("#machine-summary button").click();
  await choose.getByText("Peer").click();
  await view.locator("#node-label", { hasText: "Peer" }).waitFor();
  assert.equal(await current(), "studio");
  assert.deepEqual(errors, []);
  t.diagnostic("System queried both installations and opened the selected machine");
});
