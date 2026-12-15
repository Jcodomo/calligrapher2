// Clear metadata in the PDF tools, and the Rust cleaner behind it (web/pdfclean.wasm via web/metaclean.js).
//  - Rust and the JavaScript it replaced find and take out the same things, and give files that read the same
//    (pages, words, rendered pixels, form fields, bookmarks).
//  - The tool lists what the PDF says about itself (as text: a title with HTML in it shows as typed), saves a copy
//    without it, keeps bookmarks and the form when the pages are the file's own, and checks the copy.
//  - Pages turned first: the copy is rebuilt from the page list, turned, and still clean.
//  - "Every PDF saved from these tools": a tool's output loses pdf-lib's program and dates; off again, it keeps them.
//  - Speed on a 200-page PDF with a photo on every page: Rust and JavaScript.
// Makes its own sample PDFs (sample data only). Run as an async function body in the app page.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const t = performance.now(); while (performance.now() - t < ms) { try { const v = await f(); if (v) return v; } catch (_) {} await sleep(50); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const $ = (s) => document.querySelector(s);
const M = await import("/metaclean.js?v=1"), { pdfLibReady, pdfjsReady } = await import("/libs.js?v=2");
const L = await pdfLibReady(), P = await pdfjsReady();
const { PDFDocument, StandardFonts, rgb, PDFName, PDFString } = L;
const N = (k) => PDFName.of(k), enc = new TextEncoder();

// a red photo with EXIF and a JPEG comment
const cv = document.createElement("canvas"); cv.width = 200; cv.height = 100; const cg = cv.getContext("2d"); cg.fillStyle = "#d02020"; cg.fillRect(0, 0, 200, 100);
const jpg0 = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9))).arrayBuffer());
const seg = (mk, text) => { const p = enc.encode(text), s = new Uint8Array(4 + p.length); s.set([0xff, mk, (p.length + 2) >> 8, (p.length + 2) & 255]); s.set(p, 4); return s; };
const withExif = (j) => { const a = seg(0xe1, "Exif\0\0SAMPLE-EXIF-GPS 40.7N 73.9W"), c = seg(0xfe, "SAMPLE-JPEG-COMMENT"), o = new Uint8Array(j.length + a.length + c.length); o.set(j.subarray(0, 2)); o.set(a, 2); o.set(c, 2 + a.length); o.set(j.subarray(2), 2 + a.length + c.length); return o; };
const jpg = withExif(jpg0);

async function sample(pages = 2, title = "Sample <b>Title</b>") {
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica), ctx = d.context, img = await d.embedJpg(jpg);
  for (let i = 0; i < pages; i++) {
    const pg = d.addPage([612, 792]);
    pg.drawText(`SAMPLE PAGE ${i + 1}`, { x: 72, y: 700, size: 24, font: f, color: rgb(0, 0, 0) });
    pg.drawText("Jane Sample - Sample Bank - sample data only", { x: 72, y: 660, size: 12, font: f });
    pg.drawImage(img, { x: 72, y: 420, width: 200, height: 100 });
    pg.node.set(N("PieceInfo"), ctx.obj({ SampleApp: { Private: PDFString.of("PRIVATE-PIECE-DATA") } }));
    pg.node.set(N("Thumb"), ctx.register(ctx.stream(new Uint8Array(12), { Width: 2, Height: 2, ColorSpace: "DeviceRGB", BitsPerComponent: 8 })));
    pg.node.set(N("Annots"), ctx.obj([ctx.register(ctx.obj({ Type: "Annot", Subtype: "Text", Rect: [500, 700, 520, 720], Contents: PDFString.of("Sample note"), T: PDFString.of("COMMENT-AUTHOR-SAMPLE"), M: PDFString.of("D:20200101000000Z") }))]));
  }
  const tf = d.getForm().createTextField("sample_field"); tf.setText("Sample value"); tf.addToPage(d.getPage(0), { x: 72, y: 300, width: 200, height: 20 });
  // one bookmark
  const outline = ctx.register(ctx.obj({})), item = ctx.register(ctx.obj({ Title: PDFString.of("Sample bookmark"), Parent: outline, Dest: [d.getPage(0).ref, N("Fit")] }));
  ctx.lookup(outline).set(N("Type"), N("Outlines")); ctx.lookup(outline).set(N("First"), item); ctx.lookup(outline).set(N("Last"), item); ctx.lookup(outline).set(N("Count"), L.PDFNumber.of(1));
  d.catalog.set(N("Outlines"), outline);
  d.setTitle(title); d.setAuthor("Jane Sample"); d.setProducer("Sample Producer"); d.setCreator("Sample Maker");
  d.catalog.set(N("Metadata"), ctx.register(ctx.stream("<x:xmpmeta><dc:creator>XMP-SAMPLE-AUTHOR</dc:creator></x:xmpmeta>", { Type: "Metadata", Subtype: "XML" })));
  ctx.trailerInfo.ID = ctx.obj([PDFString.of("SAMPLEID00000001"), PDFString.of("SAMPLEID00000001")]);
  return new Uint8Array(await d.save());
}
// what a PDF reads as: pages, words, pixels of page 1, form fields, bookmarks, document information, XMP
async function reads(bytes) {
  const d = await P.getDocument({ data: bytes.slice() }).promise, words = [];
  for (let i = 1; i <= d.numPages; i++) words.push((await (await d.getPage(i)).getTextContent()).items.map((t) => t.str).join(" "));
  const pg = await d.getPage(1), vp = pg.getViewport({ scale: 1 }), c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
  await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
  const px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < px.length; i += 7) h = (h * 31 + px[i]) >>> 0;
  const meta = await d.getMetadata(), fields = Object.keys((await d.getFieldObjects()) || {}), outline = ((await d.getOutline()) || []).map((o) => o.title);
  const rot = pg.rotate; await d.destroy();
  return { pages: words.length, words: words.join(" | "), pixels: h, fields: fields.join(), outline: outline.join(), info: Object.keys(meta.info || {}).filter((k) => !/^(PDFFormatVersion|Is|Language|EncryptFilterName)/.test(k) && meta.info[k] !== undefined && meta.info[k] !== "").join(), xmp: !!meta.metadata, rot };
}
const KEEP = ["GhostCalligrapherSigning"];

// 1. Rust and JavaScript: same findings, same-reading files
const s = await sample(3), before = await reads(s);
const rr = await M.cleanPdfBytes(s, { keep: KEEP });
const jd = await PDFDocument.load(s, { updateMetadata: false }), jf = M.clearPdfMetaJs(jd, L, KEEP), jb = await jd.save({ useObjectStreams: true });
ok(rr.engine === "rust", "the Rust cleaner ran (engine: " + rr.engine + ")");
const counts = (f) => ["xmp", "private", "dates", "thumbs", "authors", "photos", "fileId"].map((k) => k + " " + f[k]).join(", ") + ", info " + f.info.map((e) => e[0]).join("/");
ok(counts(rr.found) === counts(jf), `same findings: Rust {${counts(rr.found)}} / JavaScript {${counts(jf)}}`);
const ra = await reads(rr.bytes), ja = await reads(jb);
ok(ra.pages === 3 && ra.words === before.words && ra.words === ja.words, "same pages and words as before cleaning (" + ra.pages + " pages)");
ok(ra.pixels === ja.pixels && ra.pixels === before.pixels, "page 1 renders pixel for pixel the same (Rust, JavaScript, original)");
ok(ra.fields === "sample_field" && ja.fields === "sample_field" && ra.outline === "Sample bookmark", `form field and bookmark kept (fields ${ra.fields}, bookmark ${ra.outline})`);
ok(!ra.info && !ra.xmp && !ja.info && !ja.xmp, `no document information or XMP left (Rust: ${ra.info || "none"}, JavaScript: ${ja.info || "none"})`);
ok(rr.bytes.length <= jb.length * 1.1 + 200, `file sizes: Rust ${rr.bytes.length} bytes, JavaScript ${jb.length}, original ${s.length}`);

// 2. the tool, on a file whose pages are unchanged
const caught = [], origClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () { if (this.download && this.href.startsWith("blob:")) { const name = this.download; caught.push(fetch(this.href).then((r) => r.blob()).then((b) => ({ name, b }))); return; } return origClick.call(this); };
try {
  window.__cal2SetWork && window.__cal2SetWork("pdf");
  try { localStorage.setItem("cal2_pe_cleanall", "0"); } catch (_) {}
  await window.__cal2RunPdfTool("cleanmeta", s, "sample.pdf");
  const tile = [...document.querySelectorAll(".pe-tile")].find((t) => /Clear metadata/.test(t.textContent));
  ok(!!tile, "the PDF tools show a Clear metadata tile");
  const list = await until(() => { const b = $("#pe_cm_found"); return b && /Title/.test(b.textContent) && b; });
  const shown = list ? list.textContent : "";
  ok(/Title: Sample <b>Title<\/b>/.test(shown) && !(list && list.querySelector("b")), "the list shows the title as typed, HTML as text: " + (shown.match(/Title: [^A]*/) || [""])[0].trim());
  ok(/Author: Jane Sample/.test(shown) && /Producer \(program\): Sample Producer/.test(shown) && /Creator \(program\): Sample Maker/.test(shown), "the list shows author, program and maker with their values");
  ok(/XMP/.test(shown) && /file ID/.test(shown) && /3 page thumbnails/.test(shown) && /3 comment authors/.test(shown) && /photo details in 1 picture/.test(shown), "the list shows XMP, the file ID, thumbnails, comment authors and photo details: " + shown.replace(/.*Also /, "").slice(0, 160));
  $("#pe_cm_go").click();
  const got = await until(() => caught.length && Promise.all(caught), 30000);
  const f1 = got && got[0], b1 = f1 && new Uint8Array(await f1.b.arrayBuffer());
  ok(f1 && f1.name === "sample-clean.pdf", "saved as " + (f1 && f1.name));
  const r1 = b1 && await reads(b1);
  ok(r1 && r1.pages === 3 && r1.words === before.words && r1.pixels === before.pixels, "the copy has the same 3 pages, words and look");
  ok(r1 && r1.outline === "Sample bookmark" && r1.fields === "sample_field", "the copy keeps the bookmark and the form (the file was cleaned as it is)");
  ok(r1 && !r1.info && !r1.xmp, "the copy has no document information or XMP");
  const note = await until(() => /Saved sample-clean/.test(($("#pe_err") || {}).textContent || "") && $("#pe_err").textContent);
  ok(/Checked: nothing is left but the pages/.test(note || ""), "the note confirms the check: " + (note || "").slice(0, 120));

  // 3. pages turned first: rebuilt from the page list
  caught.length = 0;
  await window.__cal2RunPdfTool("rotate", s, "sample.pdf");
  await sleep(300);
  const rotTile = [...document.querySelectorAll(".pe-tile")].find((t) => /Clear metadata/.test(t.textContent)); rotTile.click();
  await until(() => $("#pe_cm_go")); $("#pe_cm_go").click();
  const got2 = await until(() => caught.length && Promise.all(caught), 30000), b2 = got2 && new Uint8Array(await got2[0].b.arrayBuffer()), r2 = b2 && await reads(b2);
  ok(r2 && r2.pages === 3 && r2.rot === 90 && !r2.info && !r2.xmp, `turned pages: rebuilt, turned (${r2 && r2.rot}°), and clean (info ${(r2 && r2.info) || "none"})`);

  // 4. every PDF saved from the tools
  const flatten = async () => { caught.length = 0; await window.__cal2RunPdfTool("flatten", s, "sample.pdf"); const g = await until(() => caught.length && Promise.all(caught), 60000); return g && new Uint8Array(await g[0].b.arrayBuffer()); };
  const offB = await flatten(), offR = offB && await reads(offB);
  await window.__cal2RunPdfTool("cleanmeta", s, "sample.pdf"); await until(() => $("#pe_cm_all"));
  $("#pe_cm_all").checked = true; $("#pe_cm_all").dispatchEvent(new Event("change"));
  const onB = await flatten(), onR = onB && await reads(onB);
  ok(offR && /Producer|Creator|ModDate|CreationDate/.test(offR.info), "tick box off: a flattened PDF keeps its program and dates (" + (offR && offR.info) + ")");
  ok(onR && !onR.info && !onR.xmp && offR && onR.words === offR.words && onR.pages === 3, "tick box on: the flattened PDF has none, same pages and words (" + ((onR && onR.info) || "none") + ")");
  await window.__cal2RunPdfTool("cleanmeta", s, "sample.pdf"); await until(() => $("#pe_cm_all"));
  ok($("#pe_cm_all").checked, "the tick box is remembered");
  $("#pe_cm_all").checked = false; $("#pe_cm_all").dispatchEvent(new Event("change"));
} finally { HTMLAnchorElement.prototype.click = origClick; try { localStorage.setItem("cal2_pe_cleanall", "0"); } catch (_) {} }

// 5. speed: 200 pages, a photo on every page
{
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica);
  const big = document.createElement("canvas"); big.width = 1200; big.height = 900; const bg = big.getContext("2d");
  for (let i = 0; i < 200; i++) {
    bg.fillStyle = `hsl(${i * 7},60%,50%)`; bg.fillRect(0, 0, 1200, 900); bg.fillStyle = "#fff"; bg.font = "80px sans-serif"; bg.fillText("Sample " + i, 100, 400);
    const im = await d.embedJpg(withExif(new Uint8Array(await (await new Promise((r) => big.toBlob(r, "image/jpeg", 0.8))).arrayBuffer())));
    const pg = d.addPage([612, 792]); pg.drawImage(im, { x: 0, y: 200, width: 612, height: 459 }); pg.drawText("SAMPLE PAGE " + (i + 1), { x: 72, y: 100, size: 18, font: f });
  }
  d.setAuthor("Jane Sample"); const bytes = await d.save();
  const t0 = performance.now(); const r = await M.cleanPdfBytes(bytes, { keep: KEEP }); const tr = performance.now() - t0;
  const t1 = performance.now(); const dj = await PDFDocument.load(bytes, { updateMetadata: false }); const fj = M.clearPdfMetaJs(dj, L, KEEP); const bj = await dj.save({ useObjectStreams: true }); const tj = performance.now() - t1;
  const rb = await reads(r.bytes);
  ok(r.engine === "rust" && r.found.photos === 200 && fj.photos === 200 && rb.pages === 200 && !rb.info, `200 pages, ${(bytes.length / 1048576).toFixed(1)} MB: Rust ${tr.toFixed(0)} ms, JavaScript (load, clean, save) ${tj.toFixed(0)} ms; 200 photos cleaned by each; sizes ${(r.bytes.length / 1048576).toFixed(2)} / ${(bj.length / 1048576).toFixed(2)} MB`);
}

// 6. the way the home page opens it: Tools > Clear PDF Metadata > choose a file (the tool runs in the editor's side panel)
{
  const caughtE = [], o2 = HTMLAnchorElement.prototype.click, oi = HTMLInputElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download && this.href.startsWith("blob:")) { const name = this.download; caughtE.push(fetch(this.href).then((r) => r.blob()).then((b) => ({ name, b }))); return; } return o2.call(this); };
  const s6 = await sample(3, "Sample Statement");
  HTMLInputElement.prototype.click = function () { if (this.type !== "file") return oi.call(this); HTMLInputElement.prototype.click = oi; const dt = new DataTransfer(); dt.items.add(new File([s6], "sample-statement.pdf", { type: "application/pdf" })); this.files = dt.files; this.dispatchEvent(new Event("change")); };
  try {
    window.__cal2ResetPdf();
    location.hash = "#/tool/cleanmeta"; await sleep(800);
    const pickBtn = [...document.querySelectorAll("[data-pick]")].find((b) => b.offsetParent); pickBtn.click();
    const list = await until(() => { const b = $("#pe_cm_found"); return b && /Sample Statement/.test(b.textContent) && b.innerText; }, 30000);
    ok(list && /Producer \(program\): Sample Producer/.test(list) && /Last changed: /.test(list) && !/D:20/.test(list), "in the editor: the list shows what the opened file carried: " + (list || "nothing").replace(/\s+/g, " ").slice(0, 150));
    const btn = [...document.querySelectorAll('[data-tool="panel:cleanmeta"]')].find((b) => b.offsetParent);
    ok(!!btn && document.body.classList.contains("toolpanel"), "the editor's Convert & Optimize bar shows a Clear metadata button, and the tool is open in the side panel");
    $("#pe_cm_go").click();
    const g = await until(() => caughtE.length && Promise.all(caughtE), 30000), b = g && new Uint8Array(await g[0].b.arrayBuffer()), r = b && await reads(b);
    ok(r && g[0].name === "sample-statement-clean.pdf" && r.pages === 3 && r.words === before.words && !r.info && !r.xmp, `in the editor: saved ${g && g[0].name}, 3 pages, same words, no document information or XMP`);
  } finally { HTMLAnchorElement.prototype.click = o2; HTMLInputElement.prototype.click = oi; }
}
return out.join("\n");
