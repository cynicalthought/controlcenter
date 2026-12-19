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
const designRoot = resolve(process.argv[3] ?? resolve(homedir(), "Documents", "apartment-3d"));
const designs = [
  { source: "boutique", target: "studio", title: "Tavros Studio Room", renders: ["overview", "desk_wardrobe", "fitted_wall"] },
  { source: "hotel", target: "hotel", title: "Tavros Whole-Apartment Hotel Suite", renders: ["overview", "galley", "bath", "fitted_wall"] }
];
const documentName = "mavrommatis-compreg.pdf";
const documentSource = resolve(dirname(resolve(reportPath)), "Mavrommatis.compreg.pdf");
const titleName = "title.html";
const titleSource = resolve(dirname(resolve(reportPath)), "title-register.html");
const saxonRoot = resolve(process.argv[4] ?? resolve(dirname(resolve(reportPath)), "saxon-drive"));
const saxonName = "saxon.html";
const saxonStyle = "saxon.css";
const saxonRenders = ["overview", "upstairs", "exterior", "street", "plan", "walk", "onebed", "premium", "executive", "garden", "cutaway"];
const saxonFlats = ["onebed", "premium", "executive", "outside"];
const saxonPhotos = (await readdir(resolve(saxonRoot, "thumbs"))).filter(name => name.endsWith(".jpg")).sort();
const saxonViews = (await readdir(resolve(saxonRoot, "views"))).filter(name => name.endsWith(".jpg")).sort();
if (!saxonPhotos.length || saxonPhotos.join() !== saxonViews.join()) {
  throw new Error("Saxon Drive needs matching thumbnail and photograph files.");
}
const allowedPaths = new Set([...files, "airbnb-report.html", "tavros", documentName, titleName, saxonName, saxonStyle, "saxon"]);
for (const design of designs) {
  const dir = `tavros/${design.target}`;
  allowedPaths.add(dir);
  allowedPaths.add(`${dir}/apartment.html`);
  for (const name of design.renders) allowedPaths.add(`${dir}/${name}.png`);
}
allowedPaths.add("saxon/apartment.html");
allowedPaths.add("saxon/photos.html");
allowedPaths.add("saxon/catalog.json");
allowedPaths.add("saxon/flats");
allowedPaths.add("saxon/renders");
allowedPaths.add("saxon/thumbs");
allowedPaths.add("saxon/views");
for (const name of saxonFlats) allowedPaths.add(`saxon/flats/${name}.js`);
for (const name of saxonRenders) allowedPaths.add(`saxon/renders/${name}.jpg`);
for (const name of saxonPhotos) {
  allowedPaths.add(`saxon/thumbs/${name}`);
  allowedPaths.add(`saxon/views/${name}`);
}
const saxonDirectories = new Set(["tavros", "saxon", "saxon/flats", "saxon/renders", "saxon/thumbs", "saxon/views", ...designs.map(design => `tavros/${design.target}`)]);
async function checkStage(directory, prefix = "") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = `${prefix}${entry.name}`;
    const expectedDirectory = saxonDirectories.has(name);
    if (!allowedPaths.has(name) || (expectedDirectory ? !entry.isDirectory() : !entry.isFile())) {
      throw new Error(`Unexpected deployment file: ${name}`);
    }
    if (expectedDirectory) await checkStage(new URL(`${entry.name}/`, directory), `${name}/`);
  }
}
await mkdir(fileURLToPath(assets), { recursive: true, mode: 0o700 });
await checkStage(assets);
await Promise.all([
  ...files.map(file => copyFile(new URL(file, site), new URL(file, assets))),
  copyFile(documentSource, new URL(documentName, assets)),
  copyFile(titleSource, new URL(titleName, assets)),
  copyFile(resolve(saxonRoot, saxonName), new URL(saxonName, assets)),
  copyFile(resolve(saxonRoot, saxonStyle), new URL(saxonStyle, assets))
]);
{
  const dir = new URL("saxon/", assets);
  const viewer = await readFile(resolve(saxonRoot, "apartment.html"), "utf8");
  if (!viewer.includes("<header>") || !viewer.includes("</style></head>")) {
    throw new Error("Unexpected Saxon Drive viewer markup.");
  }
  const linkStyle = ".back-link{border:1px solid #72807c;border-radius:8px;padding:7px 12px;background:#232c29;color:#fff;text-decoration:none}.back-link:focus-visible{outline:2px solid #e8b84a;outline-offset:3px}";
  const html = viewer.replace(/<title>[^<]*<\/title>/, "<title>72 Saxon Drive · Control Center</title>")
    .replace("</style></head>", linkStyle + "</style></head>")
    .replace("<header>", '<header><a class="back-link" href="/saxon.html">Back to Saxon Drive</a>');
  await mkdir(new URL("flats/", dir), { recursive: true, mode: 0o700 });
  await mkdir(new URL("renders/", dir), { recursive: true, mode: 0o700 });
  await mkdir(new URL("thumbs/", dir), { recursive: true, mode: 0o700 });
  await mkdir(new URL("views/", dir), { recursive: true, mode: 0o700 });
  await writeFile(new URL("apartment.html", dir), html, { mode: 0o600 });
  await copyFile(resolve(saxonRoot, "photos.html"), new URL("photos.html", dir));
  await copyFile(resolve(saxonRoot, "catalog.json"), new URL("catalog.json", dir));
  await Promise.all([
    ...saxonFlats.map(name => copyFile(resolve(saxonRoot, "flats", `${name}.js`), new URL(`flats/${name}.js`, dir))),
    ...saxonRenders.map(name => copyFile(resolve(saxonRoot, "renders", `${name}.jpg`), new URL(`renders/${name}.jpg`, dir))),
    ...saxonPhotos.map(name => copyFile(resolve(saxonRoot, "thumbs", name), new URL(`thumbs/${name}`, dir))),
    ...saxonViews.map(name => copyFile(resolve(saxonRoot, "views", name), new URL(`views/${name}`, dir)))
  ]);
}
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
    <a class="report-brand" href="/"><img src="/mark.svg" alt="" width="31" height="31">Control Center</a>
    <nav aria-label="Main navigation">
      <a href="/">Overview</a>
      <a href="/income.html">Income</a>
      <a href="/airbnb-report.html" aria-current="page">Airbnb report</a>
      <a href="/title.html">Title</a>
      <a href="/tavros.html">Remodel</a>
      <a href="/saxon.html">Saxon</a>
      <a href="/logout">Sign out</a>
    </nav>
  </div>
</header>`;
const reportStyles = '<link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/report.css">';
const protectedReport = report.replace(/<style id="report-styles">[\s\S]*?<\/style>/, "")
  .replace(/<script id="report-code">[\s\S]*?<\/script>/, '<script src="/report.js" defer></script>')
  .replace(opening, reportStyles + reportHeader + opening);
await writeFile(new URL("airbnb-report.html", assets), protectedReport, { mode: 0o600 });
