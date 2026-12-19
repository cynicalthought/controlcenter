import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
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
  "income.html", "income.css", "income.js", "report.css", "report.js",
  "tavros.html", "tavros.css", "title.css"
];
const logoFiles = ["logos/claude.svg", "logos/codex.svg", "logos/antigravity.svg", "logos/cursor.svg"];
const designRoot = resolve(process.argv[3] ?? resolve(homedir(), "Documents", "apartment-3d"));
const designs = [
  { source: "boutique", target: "studio", title: "Tavros Studio Room", renders: ["overview", "desk_wardrobe", "fitted_wall"] },
  { source: "hotel", target: "hotel", title: "Tavros Whole-Apartment Hotel Suite", renders: ["overview", "galley", "bath", "fitted_wall"] }
];
const documentName = "mavrommatis-compreg.pdf";
const documentSource = resolve(dirname(resolve(reportPath)), "Mavrommatis.compreg.pdf");
const titleName = "title.html";
const titleSource = resolve(dirname(resolve(reportPath)), "title-register.html");
const allowedPaths = new Set([...files, ...logoFiles, "airbnb-report.html", "tavros", "logos", documentName, titleName]);
for (const design of designs) {
  const dir = `tavros/${design.target}`;
  allowedPaths.add(dir);
  allowedPaths.add(`${dir}/apartment.html`);
  for (const name of design.renders) allowedPaths.add(`${dir}/${name}.png`);
}
async function checkStage(directory, prefix = "") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = `${prefix}${entry.name}`;
    const expectedDirectory = name === "tavros" || name === "logos" || designs.some(design => name === `tavros/${design.target}`);
    if (!allowedPaths.has(name) || (expectedDirectory ? !entry.isDirectory() : !entry.isFile())) {
      throw new Error(`Unexpected deployment file: ${name}`);
    }
    if (expectedDirectory) await checkStage(new URL(`${entry.name}/`, directory), `${name}/`);
  }
}
await mkdir(fileURLToPath(assets), { recursive: true, mode: 0o700 });
await checkStage(assets);
await mkdir(fileURLToPath(new URL("logos/", assets)), { recursive: true, mode: 0o700 });
await Promise.all([
  ...files.map(file => copyFile(new URL(file, site), new URL(file, assets))),
  ...logoFiles.map(file => copyFile(new URL(file, site), new URL(file, assets))),
  copyFile(documentSource, new URL(documentName, assets)),
  copyFile(titleSource, new URL(titleName, assets))
]);
for (const design of designs) {
  const dir = new URL(`tavros/${design.target}/`, assets);
  const viewer = await readFile(resolve(designRoot, design.source, "apartment.html"), "utf8");
  if (!viewer.includes("<header>") || !viewer.includes("</style></head>")) {
    throw new Error(`Unexpected viewer markup for ${design.target}.`);
  }
  const linkStyle = ".back-link{border:1px solid #72807c;border-radius:8px;padding:7px 12px;background:#232c29;color:#fff;text-decoration:none}.back-link:focus-visible{outline:2px solid #e8b84a;outline-offset:3px}";
  const html = viewer.replace(/<title>[^<]*<\/title>/, `<title>${design.title} · Control Center</title>`)
    .replace("</style></head>", linkStyle + "</style></head>")
    .replace("<header>", '<header><a class="back-link" href="/tavros.html">Back to remodel</a>');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(new URL("apartment.html", dir), html, { mode: 0o600 });
  await Promise.all(design.renders.map(name => copyFile(
    resolve(designRoot, design.source, "renders", `${name}.png`),
    new URL(`${name}.png`, dir)
  )));
}
const reportHeader = `<header class="report-header">
  <div class="report-header-inner">
    <a class="report-brand" href="/"><img src="/mark.svg" alt="" width="30" height="30">Control Center</a>
    <nav aria-label="Main navigation">
      <a href="/">Overview</a>
      <a href="/income.html">Income</a>
      <a href="/airbnb-report.html" aria-current="page">Airbnb report</a>
      <a href="/title.html">Title</a>
      <a href="/tavros.html">Remodel</a>
    </nav>
    <a class="report-signout" href="/logout">Sign out</a>
  </div>
</header>`;
const reportStyles = '<link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/report.css">';
const protectedReport = report.replace(/<style id="report-styles">[\s\S]*?<\/style>/, "")
  .replace(/<script id="report-code">[\s\S]*?<\/script>/, '<script src="/report.js" defer></script>')
  .replace(opening, reportStyles + reportHeader + opening);
await writeFile(new URL("airbnb-report.html", assets), protectedReport, { mode: 0o600 });
