import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const PAGE = /<section class="cvp[^"]*" style="width:([\d.]+)pt;height:([\d.]+)pt/g;

// Checks one CV layout and points its {{icon:name}} marks at the private image files.
export function parseLayout(source, name) {
  const pages = [...source.matchAll(PAGE)];
  if (!pages.length) throw new Error(`CV layout has no pages: ${name}`);
  if (/<\s*(script|style|iframe|object|embed|form|link|meta|base)\b|\son\w+\s*=|javascript:/i.test(source)) {
    throw new Error(`CV layout has code in it: ${name}`);
  }
  if (/[▁⁇�\p{Co}]/u.test(source)) throw new Error(`CV layout has unreadable characters: ${name}`);
  const images = new Set();
  const html = source.replace(/\{\{icon:([a-z0-9-]+)\}\}/g, (_mark, image) => {
    images.add(`${image}.png`);
    return `<img src="/cv-files/${image}.png" alt="">`;
  });
  if (html.includes("{{")) throw new Error(`CV layout has an unknown mark: ${name}`);
  return { html, images: [...images], width: Number(pages[0][1]), height: Number(pages[0][2]), pages: pages.length };
}

// Reads every CV in both languages from the "layouts" folder.
export async function readLayouts(cvDir, ids) {
  const documents = { en: {}, el: {} };
  const layouts = { en: {}, el: {} };
  const images = new Set();
  for (const lang of ["en", "el"]) {
    for (const id of ids) {
      const name = `${id}-${lang}.html`;
      const layout = parseLayout(await readFile(resolve(cvDir, "layouts", name), "utf8"), name);
      documents[lang][id] = layout.html;
      layouts[lang][id] = layout;
      for (const image of layout.images) images.add(image);
    }
  }
  for (const image of images) await access(resolve(cvDir, "layouts", "images", image));
  return { documents, layouts, images: [...images].sort() };
}
