// Prints every CV layout to PDF: node scripts/export-cv-pdfs.mjs "/path/to/private/cvs" [cv-id …]
import { execFile } from "node:child_process";
import { access, chmod, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { readLayouts } from "./cv-layouts.mjs";

const execFileAsync = promisify(execFile);
if (!process.argv[2]) throw new Error("Provide the path to the private CV directory.");
const cvDir = resolve(process.argv[2]);
const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const chromeBin = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const officeFonts = process.env.OFFICE_FONTS || "/Applications/Microsoft Excel.app/Contents/Resources/DFonts";

const page = await readFile(join(repoRoot, "cv.html"), "utf8");
const allIds = [...page.matchAll(/data-cv-id="([a-z0-9-]+)"/g)].map(match => match[1]);
const ids = process.argv.length > 3 ? process.argv.slice(3) : allIds;
const unknown = ids.filter(id => !allIds.includes(id));
if (unknown.length) throw new Error(`Unknown CV: ${unknown.join(", ")}`);

const fileUrl = path => pathToFileURL(path).href;
const css = (await readFile(join(repoRoot, "cv.css"), "utf8")).replaceAll('url("/fonts/', `url("${fileUrl(join(repoRoot, "fonts"))}/`);

// The originals use Calibri and Bell MT. Office's own copies replace the web fonts in the PDFs when they are there.
const faces = [
  ["Carlito", "Calibri.ttf", 400, "normal"], ["Carlito", "Calibrib.ttf", 700, "normal"],
  ["Carlito", "Calibrii.ttf", 400, "italic"], ["Carlito", "Calibriz.ttf", 700, "italic"],
  ["CV Bell", "BellMTBold.ttf", 400, "normal"]
];
let fontCss = "";
for (const [family, file, weight, style] of faces) {
  const path = join(officeFonts, file);
  try {
    await access(path);
    fontCss += `@font-face{font-family:"${family}";src:url("${fileUrl(path)}");font-weight:${weight};font-style:${style}}`;
  } catch {
    console.warn(`${file} was not found, so the PDFs use the web font instead.`);
  }
}

const { layouts } = await readLayouts(cvDir, ids);
const work = await mkdtemp(join(tmpdir(), "cv-export-"));
const jobs = ids.flatMap(id => ["en", "el"].map(lang => ({ name: `${id}-${lang}`, lang, layout: layouts[lang][id] })));

async function print({ name, lang, layout }) {
  const html = layout.html.replaceAll('src="/cv-files/', `src="${fileUrl(join(cvDir, "layouts", "images"))}/`);
  const source = join(work, `${name}.html`);
  const output = join(work, `${name}.pdf`);
  await writeFile(source, `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>${lang === "el" ? "Βιογραφικό" : "CV"}</title>
<style>${css}${fontCss}@page{size:${layout.width}pt ${layout.height}pt;margin:0}body{margin:0}</style>${html}</html>`, { mode: 0o600 });
  await execFileAsync(chromeBin, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--no-pdf-header-footer", "--allow-file-access-from-files",
    `--user-data-dir=${join(work, `profile-${name}`)}`, `--print-to-pdf=${output}`, fileUrl(source)
  ], { timeout: 60000 });
  const pdf = await readFile(output);
  if (!pdf.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error(`Chrome made no PDF for ${name}`);
  const final = join(cvDir, `${name}.pdf`);
  await writeFile(`${final}.new`, pdf, { mode: 0o600 });
  await rename(`${final}.new`, final);
  await chmod(final, 0o600);
}

try {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await print(job);
  }));
  console.log(`Exported ${jobs.length} CV PDFs to ${cvDir}`);
} finally {
  await rm(work, { recursive: true, force: true, maxRetries: 5 });
}
