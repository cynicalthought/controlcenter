import { execFile } from "node:child_process";
import { chmod, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const cvDir = resolve(process.argv[2] ?? "");
if (!cvDir) {
  throw new Error("Provide the path to the private CV directory.");
}

const chromeBin = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const PAGE_SIZES = {
  "general-short": "11in 8.5in",
  "real-estate-2021": "8.5in 11in",
  "sales-2018": "8.5in 11in",
  "office-administration-2018": "8.5in 11in",
  "finance-2026": "210mm 297mm",
  "hospitality-el-2025": "210mm 297mm",
  "insurance-el-2024": "210mm 297mm",
  "security-2020": "210mm 297mm",
  "it-sales": "210mm 297mm",
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const documents = JSON.parse(await readFile(resolve(cvDir, "cv-documents.json"), "utf8"));
const roles = Object.keys(documents.en);

function printHtml(id, lang) {
  const size = PAGE_SIZES[id] || "210mm 297mm";
  const title = lang === "el" ? "Βιογραφικό" : "CV";
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/cv.css">
  <style>@page { size: ${size}; margin: 0; }</style>
  <script src="/cv.js" defer></script>
</head>
<body class="cv-print-mode">
  <div id="cv-print-root"></div>
</body>
</html>`;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/__print__") {
      const id = url.searchParams.get("id") || "";
      const lang = url.searchParams.get("lang") || "en";
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(printHtml(id, lang));
      return;
    }
    if (url.pathname === "/cv-documents.json") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(await readFile(resolve(cvDir, "cv-documents.json")));
      return;
    }
    if (url.pathname.startsWith("/cv-files/")) {
      const name = url.pathname.slice("/cv-files/".length);
      const data = await readFile(resolve(cvDir, name));
      res.writeHead(200, { "Content-Type": MIME[extname(name)] || "application/octet-stream" });
      res.end(data);
      return;
    }
    const clean = url.pathname.replace(/^\/+/, "");
    if (["styles.css", "cv.css", "cv.js"].includes(clean)) {
      const data = await readFile(resolve(repoRoot, clean));
      res.writeHead(200, { "Content-Type": MIME[extname(clean)] || "application/octet-stream" });
      res.end(data);
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

try {
  const jobs = [];
  for (const lang of ["en", "el"]) {
    for (const role of roles) {
      jobs.push({ role, lang });
    }
  }

  // Export in small parallel batches of 3 for speed without overloading Chrome
  for (let i = 0; i < jobs.length; i += 3) {
    const batch = jobs.slice(i, i + 3);
    await Promise.all(batch.map(async ({ role, lang }) => {
      const outPath = resolve(cvDir, `${role}-${lang}.pdf`);
      const url = `${baseUrl}/__print__?id=${encodeURIComponent(role)}&lang=${encodeURIComponent(lang)}`;
      await execFileAsync(chromeBin, [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--no-pdf-header-footer",
        "--virtual-time-budget=3000",
        `--print-to-pdf=${outPath}`,
        url,
      ], { timeout: 30000 });
      await chmod(outPath, 0o600);
    }));
  }
  console.log(`Exported ${jobs.length} true-to-life CV PDFs to ${cvDir}`);
} finally {
  server.close();
}
