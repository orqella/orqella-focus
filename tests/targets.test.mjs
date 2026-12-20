import assert from "node:assert/strict";
import test from "node:test";
import { bind, eligible, groupPages, readTarget, takeIntent } from "../web/targets.js";

test("one-time shortcuts retain transport but cannot retarget a local or remote link", () => {
  const parse = query => {
    const url = new URL(`https://test.invalid/?__orqella_transport=tab&${query}`);
    const result = takeIntent(url, "desk");
    assert.equal(url.search, "?__orqella_transport=tab");
    assert.equal(takeIntent(url, "desk"), null);
    return result;
  };
  assert.deepEqual(parse("focus=files&focusHub=desk&focusNode=studio"), { module: "files", node: "studio" });
  assert.deepEqual(parse("module=terminal"), { module: "terminal", node: "local" });
  for (const bad of ["focus=files&focusNode=studio", "module=x&focusHub=desk&focusNode=studio",
    "focus=x&focus=y", "module=x&focus=x", "focusHub=desk", "focus=x&focusHub=other", "focus=x%2Fy"]) {
    assert.equal(parse(bad).invalid, true);
  }
});

const page = { id: "demo", name: "App", enabled: true, has_page: true, version: "1", permissions: ["storage"],
  granted_permissions: ["storage"], instance_id: "live", permission_revision: "1" };
test("only safe locators survive; restart is distinct from replacement or a grant change", async () => {
  const remote = { ...page, resume_id: "a".repeat(64), remote_node: "studio", ws_token: "private" };
  const save = changes => bind("desk", "studio", { ...remote, ...changes });
  const record = await save();
  assert.deepEqual(readTarget(JSON.stringify(record)), record);
  assert.equal(readTarget(JSON.stringify({ ...record, path: "/private" })).invalid, true);
  assert.equal(JSON.stringify(record).includes("private"), false);
  assert.deepEqual(await save({ instance_id: "restart", permission_revision: "2" }), record);
  assert.equal(await save({ resume_id: null }), null);
  for (const change of [{ backend_sandbox_effective: false }, { resume_id: "b".repeat(64) },
    { granted_permissions: [] }, { instance_signer: "changed" }]) {
    assert.notEqual((await save(change)).binding, record.binding);
  }
  const local = changes => bind("desk", "local", { ...page, page_continuity: "c".repeat(64), ...changes });
  assert.deepEqual(await local(), await local({ instance_id: "restart" }));
  assert.equal(await local({ page_continuity: null }), null);
});

test("do not merge namesakes, include cards or open a hub-scoped page through a peer", () => {
  assert.equal(eligible({ ...page, has_page: false }, "local"), false);
  assert.equal(eligible({ ...page, remote_node: "peer", node_scope: "hub" }, "peer"), false);
  const machines = [{ node: { name: "Desk", id: "local" }, pages: [page, { ...page, id: "other" }] },
    { node: { name: "Lab", id: "studio" }, pages: [page] }];
  assert.deepEqual(groupPages(machines, "app").map(group => group.length), [2, 1]);
  assert.equal(groupPages(machines, "studio")[0][0].node.name, "Lab");
});
