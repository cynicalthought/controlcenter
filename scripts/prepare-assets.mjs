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
  "income.html", "income.css", "income.js", "report.css", "report.js"
];
await mkdir(fileURLToPath(assets), { recursive: true, mode: 0o700 });
const allowedFiles = new Set([...files, "airbnb-report.html"]);
for (const existing of await readdir(assets, { withFileTypes: true })) {
  if (!existing.isFile() || !allowedFiles.has(existing.name)) {
    throw new Error(`Unexpected deployment file: ${existing.name}`);
  }
}
await Promise.all(files.map(file => copyFile(new URL(file, site), new URL(file, assets))));
const reportHeader = `<header class="report-header">
  <div class="report-header-inner">
    <a class="report-brand" href="/"><img src="/mark.svg" alt="" width="31" height="31">Control Center</a>
    <nav aria-label="Main navigation">
      <a href="/">Overview</a>
      <a href="/income.html">Income</a>
      <a href="/airbnb-report.html" aria-current="page">Airbnb report</a>
      <a href="/logout">Sign out</a>
    </nav>
  </div>
</header>`;
const reportStyles = '<link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/report.css">';
const protectedReport = report.replace(/<style id="report-styles">[\s\S]*?<\/style>/, "")
  .replace(/<script id="report-code">[\s\S]*?<\/script>/, '<script src="/report.js" defer></script>')
  .replace(opening, reportStyles + reportHeader + opening);
await writeFile(new URL("airbnb-report.html", assets), protectedReport, { mode: 0o600 });
