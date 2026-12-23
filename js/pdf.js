// Pulls the text and form answers out of a PDF, inside the browser. PDF.js is stored with this site, so nothing is sent anywhere.
let library;

async function load() {
  library ??= await import("../vendor/pdfjs/pdf.min.mjs");
  library.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
  return library;
}

const MAX_SIZE = 60 * 1024 * 1024;

export async function readPdf(file) {
  if (file.size > MAX_SIZE) throw new Error("This file is too large to read here.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!String.fromCharCode(...bytes.slice(0, 1024)).includes("%PDF-")) throw new Error("This isn't a PDF. Save it as a PDF, then add it again.");
  const { getDocument } = await load();
  let doc;
  try {
    doc = await getDocument({ data: bytes, isEvalSupported: false, useWasm: false, disableFontFace: true, verbosity: 0 }).promise;
  } catch (e) {
    throw new Error(e?.name === "PasswordException" ? "This PDF has a password, so it can't be read here." : "This PDF couldn't be read.");
  }
  try {
    const pages = [];
    const fields = {};
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      const rows = toRows(items);
      const lines = rows.map(rowText);
      let filled = 0;
      for (const a of await page.getAnnotations()) {
        if (!a.fieldName) continue;
        const value = Array.isArray(a.fieldValue) ? a.fieldValue[0] : a.fieldValue;
        if (typeof value !== "string" || !value.trim() || value === "Off") continue;
        fields[a.fieldName] = { value: value.trim(), page: n };
        filled++;
      }
      pages.push({ number: n, lines, rows, pieces: toPieces(items), blank: lines.join("").replace(/\s/g, "").length < 15 && !filled });
      page.cleanup();
    }
    return { pages, fields };
  } finally {
    doc.loadingTask?.destroy?.();
  }
}

// Each piece of text with its place on the page, measured from the bottom left corner.
export const toPieces = (items) => items.filter((i) => i.str?.trim())
  .map(({ str, transform, width, height }) => ({ str, x: transform[4], y: transform[5], width, size: height || Math.abs(transform[3]) || 10 }));

// PDF text comes in loose pieces. Put the pieces that sit on the same line back together, left to right.
function toRows(items) {
  const rows = [];
  for (const { str, transform, width, height } of items) {
    if (!str || !str.trim()) continue;
    const [x, y] = [transform[4], transform[5]];
    let row = rows.find((r) => Math.abs(r.y - y) < 3);
    if (!row) rows.push(row = { y, parts: [] });
    row.parts.push({ x, end: x + width, str, size: height || 10 });
  }
  rows.forEach((r) => r.parts.sort((a, b) => a.x - b.x));
  return rows.sort((a, b) => b.y - a.y);
}

function rowText({ parts }) {
  let text = "";
  parts.forEach((p, i) => {
    const gap = i ? p.x - parts[i - 1].end : 0;
    text += (gap > p.size * 1.2 ? "   " : gap > p.size * 0.15 ? " " : "") + p.str;
  });
  return text.trim();
}
