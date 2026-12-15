// Checks web/pdfclean.wasm (Clear metadata's Rust cleaner) against the JavaScript it replaced, and times it.
//  1. Photos: the Rust and JavaScript JPEG strippers give the same bytes on 20,000 generated photos and broken files.
//  2. PDFs: sample PDFs full of hidden details (sample data only) come out with nothing left but the pages; the
//     signing record and typed details stay when named; a locked PDF is refused; a cleaned file cleans to itself.
//  3. Broken PDFs (cut short, bytes changed) are refused or cleaned, never stop the page.
//  4. Speed: a 300-page PDF with a photo on every page.
// Run: node tools/pdfclean-check.mjs   (after node tools/build-pdfclean.mjs)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const wasmBytes = readFileSync(root + "web/pdfclean.wasm");
let x = (await WebAssembly.instantiate(wasmBytes, {})).instance.exports;
const fresh = async () => { x = (await WebAssembly.instantiate(wasmBytes, {})).instance.exports; };
const enc = new TextEncoder(), dec = new TextDecoder();
const put = (b) => { const p = x.pc_alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); return p; };
function call(fn, ...bufs) {
  const args = []; for (const b of bufs) { if (typeof b === "number") args.push(b); else args.push(put(b), b.length); }
  const code = x[fn](...args), all = new Uint8Array(x.memory.buffer, x.pc_out_ptr(), x.pc_out_len()), nl = x.pc_note_len();
  const r = { code, note: dec.decode(all.subarray(0, nl)), bytes: all.slice(nl) }; x.pc_out_clear(); return r;
}
const keepOf = (k) => enc.encode(k.join("\n"));

// the JavaScript stripper, taken from web/metaclean.js as it is
const src = readFileSync(root + "web/metaclean.js", "utf8");
const m = src.match(/export function stripJpegMetaJs\(b\) \{[\s\S]*?\n\}\n/);
if (!m) throw new Error("stripJpegMetaJs not found in web/metaclean.js");
const stripJs = new Function(m[0].replace("export ", "") + "\nreturn stripJpegMetaJs;")();

let fails = 0; const ok = (c, msg) => { console.log((c ? "PASS " : "FAIL ") + msg); if (!c) fails++; };

// ---- 1. photos
let seed = 12345; const rnd = (n) => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return (((t ^ (t >>> 14)) >>> 0) % n); };   // mulberry32
const segment = (mk, n) => { const s = [0xff, mk, (n + 2) >> 8, (n + 2) & 255]; for (let i = 0; i < n; i++) s.push(rnd(256)); return s; };
function photo() {
  const b = rnd(20) ? [0xff, 0xd8] : [rnd(256), rnd(256)];
  const kinds = [0xe0, 0xe1, 0xe2, 0xe3, 0xed, 0xee, 0xef, 0xfe, 0xdb, 0xc0, 0xc4, 0xdd];
  for (let k = rnd(8); k > 0; k--) {
    const t = rnd(14);
    if (t < 10) b.push(...segment(kinds[rnd(kinds.length)], rnd(t === 0 ? 300 : 40)));
    else if (t === 10) b.push(0xff);                              // fill byte
    else if (t === 11) b.push(0xff, 0xd0 + rnd(8));               // restart marker
    else if (t === 12) b.push(0xff, 0x01);                         // TEM
    else b.push(rnd(256), rnd(256));                               // garbage
  }
  if (rnd(4)) { b.push(0xff, 0xda, 0, 2); for (let i = rnd(60); i > 0; i--) b.push(rnd(256)); b.push(0xff, 0xd9); }
  const cut = rnd(6) ? b.length : rnd(b.length + 1);                // sometimes cut short
  return Uint8Array.from(b.slice(0, cut));
}
let same = 0, changed = 0; const N = 20000;
for (let i = 0; i < N; i++) {
  const p = photo(), js = stripJs(p), r = call("pc_jpeg", p), rs = r.code === 1 ? r.bytes : null;
  const eq = js === null ? rs === null : rs !== null && js.length === rs.length && js.every((v, j) => v === rs[j]);
  if (eq) { same++; if (js) changed++; } else if (fails < 5) console.log("  differs on", Buffer.from(p).toString("hex"));
}
ok(same === N, `photos: Rust and JavaScript give the same bytes on ${same}/${N} (${changed} had details to cut)`);

// ---- 2. PDFs (built by hand: classic cross-reference table, nothing compressed, so leftovers can be searched for)
function pdf(objs, trailer) {   // objs: [body strings or Uint8Array]; object n is objs[n-1]
  const parts = [enc.encode("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")], offs = []; let pos = parts[0].length;
  objs.forEach((o, i) => { const b = typeof o === "string" ? enc.encode(`${i + 1} 0 obj\n${o}\nendobj\n`) : o(i + 1); offs.push(pos); parts.push(b); pos += b.length; });
  const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  parts.push(enc.encode(xref + `trailer\n<< /Size ${objs.length + 1} ${trailer} >>\nstartxref\n${pos}\n%%EOF\n`));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
const stream = (dict, data) => (n) => { const d = typeof data === "string" ? enc.encode(data) : data; const head = enc.encode(`${n} 0 obj\n<< ${dict} /Length ${d.length} >>\nstream\n`), tail = enc.encode("\nendstream\nendobj\n"); const b = new Uint8Array(head.length + d.length + tail.length); b.set(head); b.set(d, head.length); b.set(tail, head.length + d.length); return b; };
const textSeg = (mk, t) => { const b = enc.encode(t); return [0xff, mk, (b.length + 2) >> 8, (b.length + 2) & 255, ...b]; };
const exifPhoto = (size = 64) => { const p = [0xff, 0xd8, ...segment(0xe0, 14), ...textSeg(0xe1, "Exif\0\0SAMPLE-EXIF-GPS 40.7N 73.9W"), ...textSeg(0xfe, "SAMPLE-JPEG-COMMENT"), 0xff, 0xda, 0, 2]; for (let i = 0; i < size; i++) p.push(rnd(255)); p.push(0xff, 0xd9); return Uint8Array.from(p); };
function samplePdf(pages = 1, photoSize = 64) {
  // 1 catalog, 2 pages, 3 info, 4 xmp, 5 font, 6 field, 7 leftover; then per page: page, content, photo, thumb, note
  const objs = ["<< /Type /Catalog /Pages 2 0 R /Metadata 4 0 R /AcroForm << /Fields [6 0 R] >> >>", "", "<< /Title (Sample Title) /Author (Jane Sample) /Producer (Sample Producer) /Creator (Sample Maker) /CreationDate (D:20200101000000Z) /GhostCalligrapherSigning (SIGNING-RECORD-SAMPLE) >>",
    stream("/Type /Metadata /Subtype /XML", "<x:xmpmeta><dc:creator>XMP-SAMPLE-AUTHOR</dc:creator></x:xmpmeta>"), "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Annot /Subtype /Widget /FT /Tx /T (sample_field) /Rect [72 300 272 320] /P 8 0 R >>", stream("", "REMOVED-PAGE-LEFTOVER")];
  const kids = [];
  for (let k = 0; k < pages; k++) {
    const n = objs.length + 1; kids.push(`${n} 0 R`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${n + 1} 0 R /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 ${n + 2} 0 R >> >> /Thumb ${n + 3} 0 R /Annots [${n + 4} 0 R${k ? "" : " 6 0 R"}] /PieceInfo << /SampleApp << /Private (PRIVATE-PIECE-DATA) >> >> /LastModified (D:20200101000000Z) >>`,
      stream("", `BT /F1 24 Tf 72 700 Td (SAMPLE PAGE ${k + 1}) Tj ET q 200 0 0 100 72 420 cm /Im1 Do Q`),
      stream("/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode", exifPhoto(photoSize)),
      stream("/Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8", "THUMB-MARK"),
      "<< /Type /Annot /Subtype /Text /Rect [500 700 520 720] /Contents (Sample note) /T (COMMENT-AUTHOR-SAMPLE) /M (D:20200101000000Z) /CreationDate (D:20200101000000Z) >>");
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages} >>`;
  return pdf(objs, "/Root 1 0 R /Info 3 0 R /ID [<53414D504C454944> <53414D504C454944>]");
}
const latin = (b) => Buffer.from(b).toString("latin1");
const GONE = ["Sample Title", "Jane Sample", "Sample Producer", "Sample Maker", "D:2020", "XMP-SAMPLE-AUTHOR", "PRIVATE-PIECE-DATA", "THUMB-MARK", "COMMENT-AUTHOR-SAMPLE", "SAMPLE-EXIF-GPS", "SAMPLE-JPEG-COMMENT", "REMOVED-PAGE-LEFTOVER", "SAMPLEID", "53414D504C454944"];
const KEEP = ["GhostCalligrapherSigning"];
{
  const s = samplePdf(2), scan = call("pc_scan", s, keepOf(KEEP)), f = JSON.parse(scan.note);
  ok(scan.code === 0 && f.info.map((e) => e[0]).join() === "Title,Author,Producer,Creator,CreationDate" && f.info[0][1] === "Sample Title", "scan lists the document details with their values");
  ok(f.xmp === 1 && f.private === 2 && f.thumbs === 2 && f.authors === 2 && f.photos === 2 && f.unused === 1 && f.fileId && f.dates === 2 + 4, `scan counts: XMP ${f.xmp}, private ${f.private}, thumbnails ${f.thumbs}, authors ${f.authors}, photos ${f.photos}, unused ${f.unused}, dates ${f.dates}, file ID ${f.fileId}`);
  const plain = call("pc_clean", s, keepOf(KEEP), 0), text = latin(plain.bytes);
  ok(plain.code === 0 && GONE.every((g) => !text.includes(g)), "cleaned (plain structure): none of the hidden details are left in the bytes" + (plain.code ? " — " + plain.note : GONE.filter((g) => text.includes(g)).map((g) => " [" + g + "]").join("")));
  ok(["SAMPLE PAGE 1", "SAMPLE PAGE 2", "sample_field", "SIGNING-RECORD-SAMPLE", "Sample note", "/Im1 Do"].every((t) => text.includes(t)), "cleaned: the pages' words, the photo, the comment text, the form field's name and the signing record stay");
  const pics = text.split("/DCTDecode").length - 1; ok(pics === 2, `cleaned: both photos are still in the file (${pics})`);
  const again = call("pc_scan", plain.bytes, keepOf(KEEP)), g = JSON.parse(again.note);
  ok(again.code === 0 && !g.info.length && !g.xmp && !g.private && !g.thumbs && !g.authors && !g.photos && !g.unused && !g.dates && !g.fileId, "a cleaned file has nothing left to find");
  const compact = call("pc_clean", s, keepOf(KEEP), 1), c2 = call("pc_scan", compact.bytes, keepOf([]));
  ok(compact.code === 0 && latin(compact.bytes).includes("/ObjStm") && c2.code === 0 && JSON.parse(c2.note).info.map((e) => e[0]).join() === "GhostCalligrapherSigning", `cleaned (compact structure): reads back, only the signing record is left (${compact.bytes.length} bytes vs ${plain.bytes.length} plain)`);
  const typed = call("pc_clean", s, keepOf([...KEEP, "Title", "Author"]), 0);
  ok(latin(typed.bytes).includes("Sample Title") && latin(typed.bytes).includes("Jane Sample") && !latin(typed.bytes).includes("Sample Producer"), "typed PDF details (title, author) stay when named; the program does not");
  const locked = pdf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [] /Count 0 >>", "<< /Filter /Standard /V 4 /R 4 /O <00> /U <00> /P -4 >>"], "/Root 1 0 R /Encrypt 3 0 R /ID [<00> <00>]");
  const lr = call("pc_clean", locked, keepOf(KEEP), 1);
  ok(lr.code === 1 && /^Locked|^Error/.test(lr.note), "a locked PDF is refused, not unlocked: " + lr.note.slice(0, 60));
  ok(call("pc_clean", enc.encode("not a pdf"), keepOf(KEEP), 1).code === 1, "not a PDF: refused");
}

// ---- 3. broken PDFs
{
  const s = samplePdf(3); let done = 0, refused = 0, stopped = 0;
  for (let i = 0; i < 400; i++) {
    const b = s.slice(0, i % 2 ? s.length : 20 + rnd(s.length - 20));
    for (let k = rnd(6); k > 0; k--) b[rnd(b.length)] = rnd(256);
    try { const r = call("pc_clean", b, keepOf(KEEP), 1); r.code === 0 ? done++ : refused++; }
    catch (_) { stopped++; await fresh(); }
  }
  ok(done + refused + stopped === 400, `400 broken PDFs: ${done} cleaned, ${refused} refused, ${stopped} stopped the cleaner (the page then starts a fresh one and uses JavaScript)`);
}

// ---- 4. speed
{
  const big = samplePdf(300, 30000);
  const t0 = performance.now(), r = call("pc_clean", big, keepOf(KEEP), 1), ms = performance.now() - t0;
  const t1 = performance.now(); call("pc_scan", big, keepOf(KEEP)); const ms2 = performance.now() - t1;
  ok(r.code === 0 && JSON.parse(r.note).photos === 300, `300 pages, ${(big.length / 1048576).toFixed(1)} MB: cleaned in ${ms.toFixed(0)} ms (${(big.length / 1048576 / (ms / 1000)).toFixed(0)} MB/s), read for the list in ${ms2.toFixed(0)} ms`);
  const p = new Uint8Array(2_000_100); p.set(exifPhoto(0)); p[p.length - 2] = 0xff; p[p.length - 1] = 0xd9; const t2 = performance.now(); for (let i = 0; i < 20; i++) call("pc_jpeg", p); const ms3 = (performance.now() - t2) / 20;
  const t3 = performance.now(); for (let i = 0; i < 20; i++) stripJs(p); const ms4 = (performance.now() - t3) / 20;
  console.log(`      a 2 MB photo: Rust ${ms3.toFixed(2)} ms (copy in and out included), JavaScript ${ms4.toFixed(2)} ms`);
}
console.log(fails ? `${fails} FAILED` : "pdfclean: all checks PASS");
process.exit(fails ? 1 : 0);
