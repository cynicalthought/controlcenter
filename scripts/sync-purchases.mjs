// plan:         prints the page and expression to run for each store, in a signed-in browser tab.
// apply <file>: saves the results, a JSON object of { source: { ok, rows } }.
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { SOURCES, mergePurchase, planFor, toPurchase } from "./purchase-stores.mjs";

const envFile = process.env.CONTROLCENTER_SYNC_ENV || resolve(homedir(), "Control Center Private", "ai-usage-sync.env");
const env = Object.fromEntries((await readFile(envFile, "utf8")).split(/\r?\n/).filter(line => /^\w+=/.test(line))
  .map(line => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).trim().replace(/^(['"])(.*)\1$/, "$2")]));
const origin = new URL(env.SITE_URL || "https://controlcenter.mavrommatis.workers.dev").origin;

const login = await fetch(`${origin}/login`, {
  method: "POST", redirect: "manual", headers: { Origin: origin }, body: new URLSearchParams({ password: env.SITE_PASSWORD }),
});
if (login.status !== 303) throw new Error(`Control Center sign-in failed (${login.status}).`);
const Cookie = login.headers.get("set-cookie").split(";")[0];

async function api(path, method = "GET", body) {
  const response = await fetch(origin + path, {
    method, headers: { Cookie, Origin: origin, ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path} failed (${response.status}).`);
  return response.json();
}

const [command, file] = process.argv.slice(2);
const { purchases } = await api("/api/purchases");
if (command === "plan") {
  for (const { source, url, expression } of planFor(purchases)) console.log(`## ${source}\n${url}\n${expression}\n`);
} else if (command === "apply" && file) {
  const results = JSON.parse(await readFile(file, "utf8"));
  const unknown = Object.keys(results).filter(name => !SOURCES.some(({ source }) => source === name));
  if (unknown.length) throw new Error(`Unknown sources: ${unknown.join(", ")}`);
  for (const [source, result] of Object.entries(results)) {
    const rows = Array.isArray(result?.rows) ? result.rows : [];
    let problems = 0;
    for (const row of rows) {
      const found = toPurchase(source, row);
      if (!found) {
        problems += 1;
        console.log(`${source}: could not read order ${row?.n ?? "?"}`);
        continue;
      }
      const change = mergePurchase(purchases, found);
      if (!change) continue;
      const { purchase } = await api(`/api/purchases${change.id ? `/${change.id}` : ""}`, change.method, change.body);
      if (!change.id) purchases.push(purchase);
      console.log(`${source}: ${change.id ? "updated" : "added"} ${purchase.item} (${purchase.status})`);
    }
    const ok = result?.ok === true && !problems;
    await api("/api/purchase-sync", "POST", { source, ok });
    console.log(`${source}: ${ok ? "checked" : result?.ok === true ? "some orders could not be read" : "needs sign-in"}, ${rows.length} open or new`);
  }
} else {
  throw new Error("Use: sync-purchases.mjs plan | apply <file>");
}
