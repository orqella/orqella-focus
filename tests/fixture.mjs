import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const kit = resolve(process.env.ORQELLA_SHELL_KIT, "conformance");
export const { machine, daemon } = await import(resolve(kit, "fleet.mjs"));
export const { verifyConnect } = await import(resolve(kit, "connect.mjs"));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
export const manifest = JSON.parse(await readFile(resolve(dist, "ORQELLA_SHELL_V2.json")));
export const archive = resolve(dist, `orqella-shell-${manifest.version}.tar.gz`);
export function install(hub, file = archive) {
  const review = JSON.parse(hub.shell("install", file));
  const evidence = review.manifest.connect_report;
  const result = JSON.parse(hub.shell("install", file, "--approve", review.digest,
    ...evidence ? ["--reviewed-connect", evidence.tree_sha256] : []));
  assert.ok(result.installed);
}
export async function launch(t) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  return browser;
}
export const headers = { "X-Orqella": "1" };
export const sample = (page, version) =>
  page.frameLocator("main iframe:visible").getByText(`local:page:sample:${version}.0.0`, { exact: true }).waitFor();
