import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const site = new URL("../", import.meta.url);
const assets = new URL(".worker-assets/", site);
const reportPath = process.argv[2];
if (!reportPath) {
  throw new Error("Provide the path to the private Airbnb report HTML.");
}

const report = await readFile(resolve(reportPath), "utf8");
const opening = "<main>";
if (!report.includes(opening)) {
  throw new Error("The Airbnb report must contain a <main> element.");
}

const files = [
  "index.html", "styles.css", "app.js", "mark.svg", "lake.webp",
  "income.html", "income.css", "income.js"
];
await mkdir(fileURLToPath(assets), { recursive: true, mode: 0o700 });
const allowedFiles = new Set([...files, "airbnb-report.html"]);
for (const existing of await readdir(assets, { withFileTypes: true })) {
  if (!existing.isFile() || !allowedFiles.has(existing.name)) {
    throw new Error(`Unexpected deployment file: ${existing.name}`);
  }
}
await Promise.all(files.map(file => copyFile(new URL(file, site), new URL(file, assets))));
const reportNavigation = `<nav aria-label="Main navigation"><a href="/income.html">Back to income ledger</a><a href="/">Overview</a><a href="/logout">Sign out</a></nav>`;
const reportStyles = `<link rel="icon" href="/mark.svg"><style>
main{width:min(950px,calc(100% - 2rem));padding-block:1.75rem}
nav{display:flex;flex-wrap:wrap;gap:1.25rem;margin-bottom:1.25rem;color:#20553f}
html{background:#f5f5ee}
</style>`;
const protectedReport = report.replace(opening, reportStyles + opening + reportNavigation);
await writeFile(new URL("airbnb-report.html", assets), protectedReport, { mode: 0o600 });
