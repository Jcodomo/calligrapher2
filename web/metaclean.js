// metaclean.js — Clear metadata: what a PDF or a JPEG photo says about itself besides its pages.
// The work runs in Rust (rust/pdfclean, compiled to pdfclean.wasm, loaded the first time it is needed). If the
// WebAssembly can't load or stops on a file, the JavaScript below does the same job with pdf-lib.
// Used by the Download panel's Clear metadata button (app.js) and the PDF tools' Clear metadata tool (pdfedit.js).

import { pdfLibReady } from "./libs.js?v=2";

const WASM_URL = new URL("./pdfclean.wasm?v=1", import.meta.url).href;
let wasm = null;        // the instance's exports, once loaded
let loading = null;
let broken = false;     // the WebAssembly could not load here: the JavaScript does the work from then on

async function rust() {
  if (wasm || broken) return wasm;
  if (!loading) loading = (async () => {
    try {
      const res = await fetch(WASM_URL);
      if (!res.ok) throw new Error("HTTP " + res.status);
      let out;
      try { out = await WebAssembly.instantiateStreaming(res.clone(), {}); }
      catch (_) { out = await WebAssembly.instantiate(await res.arrayBuffer(), {}); }
      wasm = out.instance.exports;
    } catch (e) { console.warn("Clear metadata: the Rust cleaner could not load, using JavaScript", e); broken = true; }
    finally { loading = null; }
  })();
  await loading;
  return wasm;
}

const enc = new TextEncoder(), dec = new TextDecoder();
function put(x, bytes) { const p = x.pc_alloc(bytes.length); new Uint8Array(x.memory.buffer, p, bytes.length).set(bytes); return p; }
// One call into Rust; its answer is a note (JSON, or why it refused) followed by file bytes.
function call(x, fn, ...bufs) {
  const args = []; for (const b of bufs) { if (typeof b === "number") args.push(b); else args.push(put(x, b), b.length); }
  try {
    const code = x[fn](...args);
    const ptr = x.pc_out_ptr(), len = x.pc_out_len(), nl = x.pc_note_len();
    const all = new Uint8Array(x.memory.buffer, ptr, len);
    const note = dec.decode(all.subarray(0, nl)), bytes = all.slice(nl);
    x.pc_out_clear();
    return { code, note, bytes };
  } catch (e) { wasm = null; throw e; }   // a stop inside the WebAssembly: start a fresh one next time
}
const keepBytes = (keep) => enc.encode((keep || []).join("\n"));

export class LockedPdfError extends Error {}

// The PDF without its metadata: { bytes, found, engine }. keep: document-information entries to keep (names without
// the slash: the signing record, PDF details typed in). objectStreams: the compact file structure (default on).
export async function cleanPdfBytes(bytes, { keep = [], objectStreams = true } = {}) {
  const x = await rust();
  if (x) {
    try {
      const r = call(x, "pc_clean", bytes, keepBytes(keep), objectStreams ? 1 : 0);
      if (r.code === 0) return { bytes: r.bytes, found: JSON.parse(r.note), engine: "rust" };
      if (/^Locked/.test(r.note)) throw new LockedPdfError("This PDF is locked.");
      console.warn("Clear metadata (Rust):", r.note);
    } catch (e) { if (e instanceof LockedPdfError) throw e; console.warn("Clear metadata (Rust):", e); }
  }
  const L = await pdfLibReady();
  const pdf = await L.PDFDocument.load(bytes, { updateMetadata: false });
  const found = clearPdfMetaJs(pdf, L, keep);
  return { bytes: await pdf.save({ useObjectStreams: objectStreams }), found, engine: "js" };
}

// What a PDF says about itself, without changing it; null when it can't be read here.
export async function scanPdfBytes(bytes, { keep = [] } = {}) {
  const x = await rust();
  if (!x) return null;
  try {
    const r = call(x, "pc_scan", bytes, keepBytes(keep));
    if (r.code === 0) return JSON.parse(r.note);
    if (/^Locked/.test(r.note)) return { locked: true };
  } catch (e) { console.warn("Clear metadata (Rust):", e); }
  return null;
}

// A JPEG without its EXIF / XMP (APP1: camera, GPS, dates), IPTC (APP13), other makers' notes and comments; null =
// nothing to cut. Kept: JFIF (APP0), the colour profile (APP2) and Adobe's colour flag (APP14).
export async function stripJpegMeta(b) {
  const x = await rust();
  if (x && b && b.length) {
    try { const r = call(x, "pc_jpeg", b); return r.code === 1 ? r.bytes : null; } catch (e) { console.warn("Clear metadata (Rust):", e); }
  }
  return stripJpegMetaJs(b);
}

// ---- the JavaScript fallback (the code the Rust replaced; tools/pdfclean-check.mjs holds the two to the same answers)
export function stripJpegMetaJs(b) {
  if (!b || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep = [b.subarray(0, 2)]; let i = 2, cut = false;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const mk = b[i + 1];
    if (mk === 0xff) { i++; continue; }   // fill byte
    if (mk === 0xda || mk === 0xd9) { keep.push(b.subarray(i)); break; }   // start of the picture data: the rest as it is
    if (mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { keep.push(b.subarray(i, i + 2)); i += 2; continue; }
    const len = (b[i + 2] << 8) | b[i + 3]; if (len < 2 || i + 2 + len > b.length) return null;
    const app = mk >= 0xe0 && mk <= 0xef, drop = mk === 0xfe || (app && mk !== 0xe0 && mk !== 0xe2 && mk !== 0xee);
    if (drop) cut = true; else keep.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  if (!cut) return null;
  const out = new Uint8Array(keep.reduce((n, a) => n + a.length, 0)); let o = 0;
  for (const a of keep) { out.set(a, o); o += a.length; }
  return out;
}
// Everything but the pages, on a pdf-lib document: the document-information entries (but those in keep), XMP, the file
// ID, PieceInfo, page thumbnails, page and comment dates, comment authors, photo details, objects nothing uses.
export function clearPdfMetaJs(pdf, L, keep = []) {
  const ctx = pdf.context, N = (k) => L.PDFName.of(k), str = (o) => (o ? String(o) : "");
  const found = { info: [], xmp: 0, private: 0, dates: 0, thumbs: 0, authors: 0, photos: 0, unused: 0, fileId: !!ctx.trailerInfo.ID };
  const take = (d, k) => { if (d.has(N(k))) { d.delete(N(k)); return 1; } return 0; };
  try { const info = pdf.getInfoDict(); for (const k of info.keys()) if (!keep.includes(str(k).slice(1))) { found.info.push([str(k).slice(1), ""]); info.delete(k); } } catch (_) {}
  if (!ctx.trailerInfo.Encrypt) ctx.trailerInfo.ID = undefined;
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    const d = obj instanceof L.PDFDict ? obj : obj && obj.dict instanceof L.PDFDict ? obj.dict : null; if (!d) continue;
    found.xmp += take(d, "Metadata"); found.private += take(d, "PieceInfo"); found.dates += take(d, "LastModified");
    const type = str(d.get(N("Type"))), sub = str(d.get(N("Subtype")));
    if (type === "/Page") found.thumbs += take(d, "Thumb");
    if (type === "/Annot" || (sub && d.has(N("Rect")) && type !== "/XObject")) {   // a comment or form field on a page
      found.dates += take(d, "M") + take(d, "CreationDate");
      if (sub !== "/Widget") found.authors += take(d, "T");   // a comment's author (a form field's /T is its name, which stays)
    }
    if (obj instanceof L.PDFRawStream && sub === "/Image" && str(d.get(N("Filter"))) === "/DCTDecode") {
      const b = stripJpegMetaJs(obj.contents); if (b) { found.photos++; ctx.assign(ref, L.PDFRawStream.of(d, b)); }
    }
  }
  const seen = new Set(), stack = [ctx.trailerInfo.Root, ctx.trailerInfo.Info, ctx.trailerInfo.Encrypt].filter(Boolean);
  while (stack.length) {   // keep only what the document still reaches
    const o = stack.pop();
    if (o instanceof L.PDFRef) { if (!seen.has(o.tag)) { seen.add(o.tag); const v = ctx.lookup(o); if (v) stack.push(v); } }
    else if (o instanceof L.PDFDict) { for (const v of o.values()) stack.push(v); }
    else if (o instanceof L.PDFArray) { for (let i = 0; i < o.size(); i++) stack.push(o.get(i)); }
    else if (o && o.dict instanceof L.PDFDict) stack.push(o.dict);
  }
  if (seen.size) for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref.tag)) { found.unused++; ctx.delete(ref); }
  return found;
}

// "Took out 3 document details, XMP, the file ID, ..." from what a scan or clean found; "" when nothing.
export function describeFound(f) {
  if (!f) return "";
  const n = (k, one, many) => (f[k] ? `${f[k]} ${f[k] === 1 ? one : many}` : "");
  return [f.info && f.info.length ? `${f.info.length} document detail${f.info.length === 1 ? "" : "s"} (${f.info.map((e) => e[0]).join(", ")})` : "",
    f.xmp ? "XMP" : "", f.fileId ? "the file ID" : "", n("private", "private program record", "private program records"),
    n("thumbs", "page thumbnail", "page thumbnails"), n("authors", "comment author", "comment authors"), n("dates", "date", "dates"),
    f.photos ? `photo details in ${f.photos} picture${f.photos === 1 ? "" : "s"}` : "", n("unused", "unused object", "unused objects")].filter(Boolean).join(", ");
}
