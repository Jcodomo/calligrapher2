// Clear metadata (the Download panel's button): a sample PDF full of hidden details (document information, XMP, a file
// ID, private program data, a page thumbnail, page and comment dates, a comment author, a photo with EXIF and a JPEG
// comment) is downloaded with the button off (the details stay) and on (they go: the pages, the picture, the words and
// the form field's name stay). PDF details typed in are still added; an Excel download loses its program, author and
// dates; the button is remembered and hidden for PNG. Makes its own sample PDF (sample data only).
// Run as an async function body in the app page.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(100); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const L = window.PDFLib || (await new Promise((r) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"; s.onload = () => r(window.PDFLib); document.head.appendChild(s); }));
const { PDFDocument, StandardFonts, rgb, PDFName, PDFString, PDFDict, PDFRawStream } = L;
const N = (k) => PDFName.of(k), enc = new TextEncoder(), has = (bytes, text) => new TextDecoder("latin1").decode(bytes).includes(text);

// a red photo with EXIF (APP1) and a JPEG comment (COM) put in after its start
const cv = document.createElement("canvas"); cv.width = 200; cv.height = 100; const cg = cv.getContext("2d"); cg.fillStyle = "#d02020"; cg.fillRect(0, 0, 200, 100);
const jpg0 = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9))).arrayBuffer());
const seg = (mk, text) => { const p = enc.encode(text), s = new Uint8Array(4 + p.length); s.set([0xff, mk, (p.length + 2) >> 8, (p.length + 2) & 255]); s.set(p, 4); return s; };
const app1 = seg(0xe1, "Exif\0\0SAMPLE-EXIF-GPS 40.7N 73.9W"), com = seg(0xfe, "SAMPLE-JPEG-COMMENT");
const jpg = new Uint8Array(jpg0.length + app1.length + com.length); jpg.set(jpg0.subarray(0, 2)); jpg.set(app1, 2); jpg.set(com, 2 + app1.length); jpg.set(jpg0.subarray(2), 2 + app1.length + com.length);

const src = await PDFDocument.create(), f = await src.embedFont(StandardFonts.Helvetica), ctx = src.context;
const pg = src.addPage([612, 792]);
pg.drawText("SAMPLE PAGE 1", { x: 72, y: 700, size: 24, font: f, color: rgb(0, 0, 0) });
pg.drawText("Jane Sample - Sample Bank - sample data only", { x: 72, y: 660, size: 12, font: f, color: rgb(0, 0, 0) });
pg.drawImage(await src.embedJpg(jpg), { x: 72, y: 420, width: 200, height: 100 });
src.setTitle("Sample Title"); src.setAuthor("Jane Sample"); src.setSubject("Sample Subject"); src.setKeywords(["sample", "keywords"]);
src.setCreator("Sample Maker"); src.setProducer("Sample Producer"); src.setCreationDate(new Date(Date.UTC(2020, 0, 1))); src.setModificationDate(new Date(Date.UTC(2020, 0, 2)));
src.catalog.set(N("Metadata"), ctx.register(ctx.stream('<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>XMP-SAMPLE-AUTHOR</dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>', { Type: "Metadata", Subtype: "XML" })));
pg.node.set(N("PieceInfo"), ctx.obj({ SampleApp: { LastModified: PDFString.of("D:20200101000000Z"), Private: ctx.register(ctx.stream("PRIVATE-PIECE-DATA")) } }));
pg.node.set(N("LastModified"), PDFString.of("D:20200101000000Z"));
const thumbPix = new Uint8Array(48); thumbPix.set(enc.encode("THUMB-MARK-THUMB-MARK-THUMB-MARK"));
pg.node.set(N("Thumb"), ctx.register(ctx.stream(thumbPix, { Type: "XObject", Subtype: "Image", Width: 4, Height: 4, ColorSpace: "DeviceRGB", BitsPerComponent: 8 })));
pg.node.set(N("Annots"), ctx.obj([ctx.register(ctx.obj({ Type: "Annot", Subtype: "Text", Rect: [500, 700, 520, 720], Contents: PDFString.of("Sample note"), T: PDFString.of("COMMENT-AUTHOR-SAMPLE"), M: PDFString.of("D:20200101000000Z"), CreationDate: PDFString.of("D:20200101000000Z"), Name: "Comment" }))]));
const tf = src.getForm().createTextField("sample_field"); tf.setText("Sample value"); tf.addToPage(pg, { x: 72, y: 300, width: 200, height: 20 });
ctx.trailerInfo.ID = ctx.obj([PDFString.of("SAMPLEID000000001"), PDFString.of("SAMPLEID000000001")]);
const bytes = await src.save({ useObjectStreams: false });

// what a downloaded PDF says about itself, read two ways (pdf.js and pdf-lib)
const inspect = async (blob) => {
  const b = new Uint8Array(await blob.arrayBuffer()), r = { size: b.length };
  const pj = window.pdfjsLib, d = await pj.getDocument({ data: b.slice() }).promise, md = await d.getMetadata();
  r.info = md.info || {}; r.xmp = md.metadata ? md.metadata.getAll() : null;
  const p1 = await d.getPage(1); r.text = (await p1.getTextContent()).items.map((i) => i.str).join(" ");
  const vp = p1.getViewport({ scale: 1 }), c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  await p1.render({ canvasContext: g, viewport: vp }).promise; r.photo = [...g.getImageData(172, 792 - 470, 1, 1).data]; d.destroy();
  const doc = await PDFDocument.load(b, { updateMetadata: false }), dc = doc.context, info = doc.getInfoDict();
  r.infoKeys = info.keys().map(String); r.id = !!dc.trailerInfo.ID; r.catMeta = doc.catalog.has(N("Metadata"));
  r.metaStreams = 0; r.piece = 0; r.thumb = 0; r.lastMod = 0; r.exif = 0; r.jpegCom = 0; r.jpegs = 0; r.commentT = 0; r.commentM = 0; r.comments = 0; r.privateData = 0; r.thumbData = 0;
  for (const [, o] of dc.enumerateIndirectObjects()) {
    const dd = o instanceof PDFDict ? o : o && o.dict instanceof PDFDict ? o.dict : null; if (!dd) continue;
    const type = String(dd.get(N("Type")) || ""), sub = String(dd.get(N("Subtype")) || "");
    if (type === "/Metadata") r.metaStreams++;
    if (dd.has(N("PieceInfo"))) r.piece++; if (dd.has(N("LastModified"))) r.lastMod++;
    if (type === "/Page" && dd.has(N("Thumb"))) r.thumb++;
    if (sub && sub !== "/Widget" && dd.has(N("Rect")) && type !== "/XObject") { r.comments++; if (dd.has(N("T"))) r.commentT++; if (dd.has(N("M")) || dd.has(N("CreationDate"))) r.commentM++; }
    if (o instanceof PDFRawStream) {
      if (has(o.contents, "PRIVATE-PIECE-DATA")) r.privateData++;
      if (has(o.contents, "THUMB-MARK")) r.thumbData++;
      if (sub === "/Image" && String(dd.get(N("Filter")) || "") === "/DCTDecode") { r.jpegs++; if (has(o.contents, "SAMPLE-EXIF")) r.exif++; if (has(o.contents, "SAMPLE-JPEG-COMMENT")) r.jpegCom++; }
    }
  }
  try { r.fields = doc.getForm().getFields().map((x) => x.getName()); } catch (_) { r.fields = []; }
  return r;
};
const setFmt = (v) => { const s = document.querySelector("#dl_format"); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); };
const grab = async (fmt) => {
  setFmt(fmt); window.__cal2Capture = []; document.querySelector("#dl_go").click();
  const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 90000);
  await sleep(300); window.__cal2Capture = null; return c;
};
const btn = () => document.getElementById("dl_clean"), lbl = () => document.getElementById("dl_clean_lbl").textContent, note = () => document.getElementById("dl_clean_note").textContent;
const toastText = () => (document.getElementById("toast") || {}).textContent || "";

// start with the button off and no PDF details (remembered settings from an earlier run are cleared)
try { const o = JSON.parse(localStorage.getItem("cal2_dl_opts") || "{}"); o.meta = {}; o.format = "pdf"; o.look = "clean"; o.quality = "exact"; o.more = {}; localStorage.setItem("cal2_dl_opts", JSON.stringify(o)); } catch (_) {}
await window.__cal2OpenDocBytes(bytes, "sample.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
ok(!!(await until(() => document.querySelectorAll("#ed_pages .pg").length === 1 && document.querySelector('[data-ddbtn="dl"]'), 20000)), "the sample PDF opens in the editor");
document.querySelector('[data-ddbtn="dl"]').click(); await sleep(400);
const row = document.getElementById("dl_clean_row");
ok(!!btn() && row.offsetParent !== null && btn().getAttribute("aria-pressed") === "false" && lbl() === "Clear metadata" && note() === "", `the Download panel shows the Clear metadata button, off ("${lbl()}")`);
ok(!document.getElementById("dl_meta_strip"), "the old checkbox under PDF details is gone");
document.querySelector('[data-ddbtn="dl"]').click(); await sleep(200);

// off: the details stay
const c0 = await grab("pdf"), r0 = await inspect(c0.blob);
ok(r0.info.Title === "Sample Title" && r0.info.Author === "Jane Sample", `off: title and author stay (${r0.info.Title} / ${r0.info.Author})`);
ok(r0.catMeta && r0.exif > 0 && r0.thumb > 0 && r0.piece > 0, `off: XMP ${r0.catMeta}, photo EXIF ${r0.exif}, page thumbnail ${r0.thumb}, private program data ${r0.piece} stay`);

// on
btn().click(); await sleep(150);
ok(btn().getAttribute("aria-pressed") === "true" && lbl() === "Clear metadata: on" && /Leaves out the program, dates, author/.test(note()), `pressed: "${lbl()}" — ${note()}`);
ok(JSON.parse(localStorage.getItem("cal2_dl_opts")).meta.strip === true, "the setting is remembered");
document.querySelector('[data-ddbtn="dl"]').click();
const pm = await until(() => /metadata cleared/.test(document.getElementById("dl_prev_meta").textContent) && document.getElementById("dl_prev_meta").textContent, 30000);
ok(!!pm, `the preview line says so (${pm || document.getElementById("dl_prev_meta").textContent})`);
document.querySelector('[data-ddbtn="dl"]').click(); await sleep(200);
const c1 = await grab("pdf"), r1 = await inspect(c1.blob);
const gone = ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate"].filter((k) => r1.info[k]);
ok(!gone.length && r1.infoKeys.length === 0, `on: no document-information entries left (pdf.js: ${gone.join(", ") || "none"}; keys: ${r1.infoKeys.join(" ") || "none"})`);
ok(!r1.xmp && !r1.catMeta && r1.metaStreams === 0, `on: no XMP (catalog ${r1.catMeta}, streams ${r1.metaStreams})`);
ok(!r1.id, "on: no file ID");
ok(r1.piece === 0 && r1.privateData === 0 && r1.lastMod === 0, `on: no private program data or page dates (PieceInfo ${r1.piece}, its data ${r1.privateData}, LastModified ${r1.lastMod})`);
ok(r1.thumb === 0 && r1.thumbData === 0, `on: no page thumbnail (${r1.thumb}, its picture ${r1.thumbData})`);
ok(r1.jpegs > 0 && r1.exif === 0 && r1.jpegCom === 0, `on: the photo is kept without its EXIF or comment (${r1.jpegs} JPEG, EXIF ${r1.exif}, comment ${r1.jpegCom})`);
ok(r1.photo[0] > 180 && r1.photo[1] < 80 && r1.photo[2] < 80, `on: the photo still shows on the page (pixel ${r1.photo.slice(0, 3).join(",")})`);
ok(/SAMPLE PAGE 1/.test(r1.text) && /Jane Sample - Sample Bank/.test(r1.text), "on: the page's words are all there");
ok(/metadata cleared/.test(toastText()), `on: the saved message says so ("${toastText()}")`);

// PDF details typed in are still added
const ti = document.getElementById("dl_meta_title"); ti.value = "Sample Report"; ti.dispatchEvent(new Event("input", { bubbles: true })); ti.dispatchEvent(new Event("change", { bubbles: true }));
ok(/What you type under PDF details is still added/.test(note()), "the note says typed PDF details are still added");
const c2 = await grab("pdf"), r2 = await inspect(c2.blob);
ok(r2.info.Title === "Sample Report" && !r2.info.Author && !r2.info.Producer && !r2.info.CreationDate, `on + typed title: "${r2.info.Title}", author ${r2.info.Author || "none"}, program ${r2.info.Producer || "none"}, date ${r2.info.CreationDate || "none"}`);
ti.value = ""; ti.dispatchEvent(new Event("input", { bubbles: true })); ti.dispatchEvent(new Event("change", { bubbles: true }));

// editable PDF: the form field keeps its name, comments lose their author and dates
const c3 = await grab("fill"), r3 = await inspect(c3.blob);
ok(r3.fields.includes("sample_field"), `editable PDF: the form field keeps its name (${r3.fields.join(", ") || "none"})`);
ok(r3.commentT === 0 && r3.commentM === 0, `editable PDF: comments have no author or dates (${r3.comments} comment${r3.comments === 1 ? "" : "s"}, author ${r3.commentT}, dates ${r3.commentM})`);
ok(r3.infoKeys.length === 0 && !r3.catMeta && r3.exif === 0, `editable PDF: no document information, XMP or EXIF (keys ${r3.infoKeys.length}, XMP ${r3.catMeta}, EXIF ${r3.exif})`);

// Excel: docProps lose the program, author and dates; every file inside gets the 1980 "no date"
const c4 = await grab("xlsx");
if (!c4 || !/\.xlsx$/.test(c4.name)) ok(false, `Excel download captured (${c4 && c4.name})`);
else {
  const z = await window.JSZip.loadAsync(c4.blob), core = await z.file("docProps/core.xml").async("string"), app = await z.file("docProps/app.xml").async("string");
  ok(!/Ghost Calligrapher|<dc:creator|<dcterms:created|<dcterms:modified/.test(core) && !/<Application>/.test(app), "Excel: no program, author or dates in docProps");
  const years = [...new Set(Object.values(z.files).map((x) => x.date.getUTCFullYear()))];
  ok(years.length === 1 && years[0] === 1980, `Excel: the files inside carry no real date (years: ${years.join(", ")})`);
  ok(!!z.file("xl/workbook.xml") && /<sheet /.test(await z.file("xl/workbook.xml").async("string")), "Excel: the workbook itself is untouched");
}

// PNG has no metadata to clear: the button is hidden there; turning it off is remembered
setFmt("png"); await sleep(100);
ok(row.style.display === "none", "PNG: the button is hidden (a picture made here carries no details)");
setFmt("pdf"); await sleep(100); btn().click(); await sleep(100);
ok(btn().getAttribute("aria-pressed") === "false" && JSON.parse(localStorage.getItem("cal2_dl_opts")).meta.strip === false && note() === "", "pressed again: off, remembered, no note");
const c5 = await grab("pdf"), r5 = await inspect(c5.blob);
ok(r5.info.Author === "Jane Sample" && r5.exif > 0, "off again: the details stay, as before");
const r6 = await inspect((await grab("fill")).blob);
ok(r6.commentT > 0 && r6.commentM > 0, `off: the editable PDF's comment keeps its author and dates (author ${r6.commentT}, dates ${r6.commentM})`);
window.__cal2CloseDoc && window.__cal2CloseDoc();
return out.join("\n");
