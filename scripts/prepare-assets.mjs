import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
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

const reportData = /<script type="application\/json" id="report-data">([\s\S]*?)<\/script>/.exec(report)?.[1];
if (!reportData) throw new Error("The Airbnb report must contain its report-data block.");
JSON.parse(reportData);

const files = [
  "index.html", "cv.html", "cv.css", "cv.js", "styles.css", "app.js", "mark.svg", "lake.webp",
  "airbnb.js", "overview-airbnb.js", "report.css", "report.js",
  "tavros.html", "tavros.css", "title.css",
  "passwords.html", "passwords.css", "passwords.js",
  "purchases.html", "purchases.css", "purchases.js"
];
const cvPage = await readFile(new URL("cv.html", site), "utf8");
const cvIds = [...cvPage.matchAll(/class="cv-export" href="\/cv-files\/([a-z0-9-]+)-en\.pdf"/g)].map(match => match[1]);
if (!cvIds.length || new Set(cvIds).size !== cvIds.length) {
  throw new Error("The CV page needs a distinct PDF for each role.");
}
const cvLanguages = ["en", "el"];
const cvNames = cvIds.flatMap(id => [`${id}.pdf`, ...cvLanguages.map(lang => `${id}-${lang}.pdf`)]);
const cvPortraitName = "portrait-insurance.jpg";
const cvSource = resolve(dirname(resolve(reportPath)), "cvs");
const cvDirectory = new URL("cv-files/", assets);
const cvDataName = "cv-documents.json";
const cvDocuments = JSON.parse(await readFile(resolve(cvSource, cvDataName), "utf8"));
const cvRegions = new Set(["header", "sidebar", "main", "skip"]);
const cvRoles = new Set(["name", "subtitle"]);
const cvText = Object.fromEntries(cvLanguages.map(lang => [lang, Object.fromEntries(cvIds.map(id => {
  const blocks = cvDocuments?.[lang]?.[id];
  if (!Array.isArray(blocks) || !blocks.length || blocks.some(block =>
    !block || !["heading", "paragraph", "bullet"].includes(block.type) ||
    typeof block.text !== "string" || !block.text.trim() ||
    /[▁⁇�\p{Co}]/u.test(block.text)
  )) {
    throw new Error(`Missing or invalid HTML text for CV: ${id} (${lang})`);
  }
  if (blocks.some(block =>
    (block.region !== undefined && !cvRegions.has(block.region)) ||
    (block.role !== undefined && !cvRoles.has(block.role))
  )) {
    throw new Error(`Invalid CV layout metadata: ${id} (${lang})`);
  }
  return [id, blocks.map(({ type, text, region, role }) => ({
    type,
    text,
    ...(region ? { region } : {}),
    ...(role ? { role } : {}),
  }))];
}))]));
const cvPdfs = await Promise.all(cvNames.map(async name => {
  const contents = await readFile(resolve(cvSource, name));
  if (!contents.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    throw new Error(`Invalid CV PDF: ${name}`);
  }
  return { name, contents };
}));
const cvPortrait = await readFile(resolve(cvSource, cvPortraitName));
async function privatePage(source, destination) {
  const html = await readFile(source, "utf8");
  const marker = '<a href="/passwords.html">Passwords</a>';
  if (!html.includes(marker)) throw new Error("Private page is missing its navigation: " + source);
  let updated = html.includes('href="/cv.html"') ? html :
    html.replace(marker, marker + '\n        <a href="/cv.html">CVs</a>');
  if (!updated.includes('href="/purchases.html"')) {
    updated = updated.replace('<a href="/cv.html">CVs</a>', '<a href="/cv.html">CVs</a>\n        <a href="/purchases.html">Purchases</a>');
  }
  await writeFile(destination, updated, { mode: 0o600 });
}
const logoFiles = [
  "logos/claude.svg", "logos/codex.svg", "logos/antigravity.svg", "logos/cursor.svg",
  "logos/amazon.svg", "logos/ebay.svg", "logos/skroutz.svg", "logos/kotsovolos.svg"
];
const designRoot = resolve(process.argv[3] ?? resolve(homedir(), "Documents", "apartment-3d"));
const designs = [
  { source: "current", target: "current", title: "Tavros As It Is Now", renders: ["overview", "arrival", "east_wall", "west_wall"] },
  // Point this at the newest design folder when the remodel changes; the page only shows the latest one.
  { source: "fitted", target: "remodel", title: "Tavros Planned Remodel", renders: ["overview", "arrival", "bed_wall", "tv_wall"], materials: true },
  // The same remodel mirrored, with the bed and sofa on the other side of the room, so they can be compared.
  { source: "flipped", target: "alternative", title: "Tavros Alternative Remodel", renders: ["overview", "arrival", "bed_wall", "tv_wall"], materials: true },
  // The planned remodel with the TV as the computer screen and the desk out in the room facing it.
  { source: "tvdesk", target: "tv-desk", title: "Tavros Remodel With the TV as the Screen", renders: ["overview", "arrival", "desk_view", "from_desk"], materials: true }
];
const documentName = "mavrommatis-compreg.pdf";
const documentSource = resolve(dirname(resolve(reportPath)), "Mavrommatis.compreg.pdf");
const titleName = "title.html";
const titleSource = resolve(dirname(resolve(reportPath)), "title-register.html");
const saxonRoot = resolve(process.argv[4] ?? resolve(dirname(resolve(reportPath)), "saxon-drive"));
const saxonName = "saxon.html";
const saxonStyle = "saxon.css";
const saxonRenders = ["overview", "upstairs", "exterior", "street", "plan", "walk", "onebed", "premium", "executive", "garden", "cutaway"];
const saxonPhotos = (await readdir(resolve(saxonRoot, "thumbs"))).filter(name => name.endsWith(".jpg")).sort();
const saxonViews = (await readdir(resolve(saxonRoot, "views"))).filter(name => name.endsWith(".jpg")).sort();
if (!saxonPhotos.length || saxonPhotos.join() !== saxonViews.join()) {
  throw new Error("Saxon Drive needs matching thumbnail and photograph files.");
}
const allowedPaths = new Set(["cv-files", cvDataName, `cv-files/${cvPortraitName}`, ...cvNames.map(name => `cv-files/${name}`), ...files, ...logoFiles, "logos", "airbnb-report.html", "airbnb-data.json", "tavros", documentName, titleName, saxonName, saxonStyle, "saxon"]);
for (const design of designs) {
  const dir = `tavros/${design.target}`;
  allowedPaths.add(dir);
  allowedPaths.add(`${dir}/apartment.html`);
  // Each remodel has a list of the materials to buy, made from its own model.
  if (design.materials) allowedPaths.add(`${dir}/materials.html`);
  for (const name of design.renders) allowedPaths.add(`${dir}/${name}.png`);
  // Pictures shown inside the walkthrough.
  design.photos = (await readdir(resolve(designRoot, design.source, "photos"))).filter(name => name.endsWith(".jpg")).sort();
  if (!design.photos.length) throw new Error(`The ${design.target} walkthrough needs its pictures.`);
  allowedPaths.add(`${dir}/photos`);
  for (const name of design.photos) allowedPaths.add(`${dir}/photos/${name}`);
}
allowedPaths.add("saxon/photos.html");
allowedPaths.add("saxon/catalog.json");
allowedPaths.add("saxon/renders");
allowedPaths.add("saxon/thumbs");
allowedPaths.add("saxon/views");
for (const name of saxonRenders) allowedPaths.add(`saxon/renders/${name}.jpg`);
for (const name of saxonPhotos) {
  allowedPaths.add(`saxon/thumbs/${name}`);
  allowedPaths.add(`saxon/views/${name}`);
}
const saxonDirectories = new Set(["cv-files", "tavros", "logos", "saxon", "saxon/renders", "saxon/thumbs", "saxon/views", ...designs.flatMap(design => [`tavros/${design.target}`, `tavros/${design.target}/photos`])]);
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
// The walkthrough now lives in its own repository: clear copies staged by earlier versions.
await rm(new URL("saxon/apartment.html", assets), { force: true });
await rm(new URL("saxon/flats/", assets), { recursive: true, force: true });
// Superseded remodel concepts staged by earlier versions.
for (const name of ["studio", "hotel"]) await rm(new URL(`tavros/${name}/`, assets), { recursive: true, force: true });
// Each walkthrough folder is rebuilt from scratch, so pictures a design no longer uses are not left behind.
for (const design of designs) await rm(new URL(`tavros/${design.target}/`, assets), { recursive: true, force: true });
// The income ledger and tax-year summary were removed from the site.
for (const name of ["income.html", "income.css", "income.js", "tax.html", "tax.css", "tax.js", "tax-data.js", "overview-money.js"]) {
  await rm(new URL(name, assets), { force: true });
}
await rm(cvDirectory, { recursive: true, force: true });
await checkStage(assets);
await mkdir(cvDirectory, { mode: 0o700 });
await writeFile(new URL(cvDataName, assets), JSON.stringify(cvText), { mode: 0o600 });
await writeFile(new URL(cvPortraitName, cvDirectory), cvPortrait, { mode: 0o600 });
await Promise.all(cvPdfs.map(({ name, contents }) =>
  writeFile(new URL(name, cvDirectory), contents, { mode: 0o600 })
));
await mkdir(fileURLToPath(new URL("logos/", assets)), { recursive: true, mode: 0o700 });
await Promise.all([
  ...files.map(file => copyFile(new URL(file, site), new URL(file, assets))),
  ...logoFiles.map(file => copyFile(new URL(file, site), new URL(file, assets))),
  copyFile(documentSource, new URL(documentName, assets)),
  privatePage(titleSource, new URL(titleName, assets)),
  privatePage(resolve(saxonRoot, saxonName), new URL(saxonName, assets)),
  copyFile(resolve(saxonRoot, saxonStyle), new URL(saxonStyle, assets))
]);
{
  const dir = new URL("saxon/", assets);
  await mkdir(new URL("renders/", dir), { recursive: true, mode: 0o700 });
  await mkdir(new URL("thumbs/", dir), { recursive: true, mode: 0o700 });
  await mkdir(new URL("views/", dir), { recursive: true, mode: 0o700 });
  await privatePage(resolve(saxonRoot, "photos.html"), new URL("photos.html", dir));
  await copyFile(resolve(saxonRoot, "catalog.json"), new URL("catalog.json", dir));
  await Promise.all([
    ...saxonRenders.map(name => copyFile(resolve(saxonRoot, "renders", `${name}.jpg`), new URL(`renders/${name}.jpg`, dir))),
    ...saxonPhotos.map(name => copyFile(resolve(saxonRoot, "thumbs", name), new URL(`thumbs/${name}`, dir))),
    ...saxonViews.map(name => copyFile(resolve(saxonRoot, "views", name), new URL(`views/${name}`, dir)))
  ]);
}
for (const design of designs) {
  const dir = new URL(`tavros/${design.target}/`, assets);
  const viewer = await readFile(resolve(designRoot, design.source, "apartment.html"), "utf8");
  if (!viewer.includes('<a class="back" href="/tavros.html">')) {
    throw new Error(`The ${design.target} walkthrough has no link back to the remodel page.`);
  }
  const html = viewer.replace(/<title>[^<]*<\/title>/, `<title>${design.title} · Control Center</title>`);
  await mkdir(new URL("photos/", dir), { recursive: true, mode: 0o700 });
  await writeFile(new URL("apartment.html", dir), html, { mode: 0o600 });
  if (design.materials) {
    const list = await readFile(resolve(designRoot, design.source, "materials.html"), "utf8");
    await writeFile(new URL("materials.html", dir), list.replace(/<title>([^<]*)<\/title>/, "<title>$1 · Control Center</title>"), { mode: 0o600 });
  }
  await Promise.all([
    ...design.renders.map(name => copyFile(resolve(designRoot, design.source, "renders", `${name}.png`), new URL(`${name}.png`, dir))),
    ...design.photos.map(name => copyFile(resolve(designRoot, design.source, "photos", name), new URL(`photos/${name}`, dir)))
  ]);
}
const reportHeader = `<header class="report-header">
  <div class="report-header-inner">
    <a class="report-brand" href="/"><img src="/mark.svg" alt="" width="30" height="30">Control Center</a>
    <nav aria-label="Main navigation">
      <a href="/">Overview</a>
      <a href="/airbnb-report.html" aria-current="page">Airbnb</a>
      <a href="/title.html">Title</a>
      <a href="/tavros.html">Remodel</a>
      <a href="/saxon.html">Saxon</a>
      <a href="/passwords.html">Passwords</a>
      <a href="/cv.html">CVs</a>
      <a href="/purchases.html">Purchases</a>
    </nav>
    <a class="report-signout" href="/logout">Sign out</a>
  </div>
</header>`;
const reportStyles = '<link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/report.css">';
const protectedReport = report.replace(/<style id="report-styles">[\s\S]*?<\/style>/, "")
  .replace(/<script id="report-code">[\s\S]*?<\/script>/, '<script src="/report.js" defer></script>')
  .replace(opening, reportStyles + reportHeader + opening);
await writeFile(new URL("airbnb-report.html", assets), protectedReport, { mode: 0o600 });
// The Overview reads the same imported amounts as the report.
await writeFile(new URL("airbnb-data.json", assets), reportData, { mode: 0o600 });
