// Run as an async function body in the app page. Makes its own sample statement (sample data only).
// A document being edited is shown exactly as it is - straight, light shading kept - even with the Write tool's
// "Make it look scanned" switched on; clicks land where they are aimed; the saved file is straight.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(100); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const L = window.PDFLib || (await new Promise((r) => { const s = document.createElement("script"); s.src = "./vendor/pdf-lib.min.js"; s.onload = () => r(window.PDFLib); document.head.appendChild(s); }));
const { PDFDocument, StandardFonts, rgb } = L;
// ---- a sample statement: thin grey rules and light grey shaded cells, like a spreadsheet export
const pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), fb = await pdf.embedFont(StandardFonts.HelveticaBold);
const pg = pdf.addPage([612, 792]), T = (t, x, y, s = 10, font = f) => pg.drawText(t, { x, y: 792 - y, size: s, font, color: rgb(0, 0, 0) });
T("SAMPLE PROFIT AND LOSS STATEMENT", 150, 70, 16, fb);
const RULE_Y = 100, SHADE = 0.94;
pg.drawLine({ start: { x: 72, y: 792 - RULE_Y }, end: { x: 540, y: 792 - RULE_Y }, thickness: 1.2, color: rgb(0.8, 0.8, 0.8) });
[["REVENUE", 150], ["Income", 200], ["Expenses", 260]].forEach(([lab, y]) => { pg.drawRectangle({ x: 72, y: 792 - y - 4, width: 160, height: 14, color: rgb(SHADE, SHADE, SHADE) }); T(lab, 74, y, 9, fb); pg.drawRectangle({ x: 240, y: 792 - y - 4, width: 100, height: 14, color: rgb(SHADE, SHADE, SHADE) }); T("JANE SAMPLE CO", 242, y, 9); });
const bytes = await pdf.save();
// ---- "Make it look scanned" on (the Write tool's switch, kept in the browser)
const tg = document.querySelector('.sw-toggle[data-k="scanned"]');
if (tg && !tg.classList.contains("on")) tg.click();
ok(!!tg && tg.classList.contains("on"), "the Write tool's \"Make it look scanned\" is switched on for this test");
await window.__cal2OpenDocBytes(bytes, "statement.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
await until(() => document.querySelector("#ed_pages .pg img") && document.querySelector("#ed_pages .pg .pgov")); await sleep(900);
const checkPages = (where) => {
  const pages = [...document.querySelectorAll("#ed_pages .pg")];
  const bad = pages.filter((p) => { const cs = getComputedStyle(p), r = p.getBoundingClientRect(); return cs.transform !== "none" || cs.filter !== "none" || Math.abs(r.width - p.offsetWidth) > 0.5 || Math.abs(r.height - p.offsetHeight) > 0.5; });
  ok(pages.length && !bad.length, `${where}: the page is shown straight and in its own colours (transform ${pages[0] && getComputedStyle(pages[0]).transform}, filter ${pages[0] && getComputedStyle(pages[0]).filter})`);
};
checkPages("Edit & Annotate");
// a text box goes exactly where it is clicked
const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov"), R = () => ov().getBoundingClientRect(), k = () => 612 / R().width;
window.__cal2SetDocTool("text"); await sleep(80);
const before = window.__cal2Layers().length, AX = 400, AY = 180;
ov().dispatchEvent(new PointerEvent("pointerdown", { clientX: R().left + AX / k(), clientY: R().top + AY / k(), bubbles: true, pointerId: 1, buttons: 1 }));
await until(() => window.__cal2Layers().length > before, 4000); await sleep(300);
const box = window.__cal2Layers().slice(-1)[0];
ok(box && Math.abs(box.nx * 612 - AX) < 1.5, `a text box lands where it is clicked (${box ? (box.nx * 612 - AX).toFixed(2) : "none"}pt across)`);
if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); await sleep(200);
window.__cal2SetDocTool("select"); await sleep(150);
// Fill & Sign shows the same straight page
location.hash = "#/fillsign?" + Date.now(); await sleep(900);
checkPages("Fill & Sign");
location.hash = "#/edit?" + Date.now(); await sleep(700);
// the saved file (default Look: Clean) is straight and keeps the shading
const s = document.querySelector("#dl_format"); s.value = "pdf"; s.dispatchEvent(new Event("change", { bubbles: true }));
window.__cal2Capture = []; document.querySelector("#dl_go").click();
const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000);
if (!c) ok(false, "saved");
else {
  const b = new Uint8Array(await c.blob.arrayBuffer()), d = await window.pdfjsLib.getDocument({ data: b }).promise, p1 = await d.getPage(1), S = 2, v = p1.getViewport({ scale: S });
  const cv = document.createElement("canvas"); cv.width = v.width; cv.height = v.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p1.render({ canvasContext: g, viewport: v }).promise;
  const ruleRow = (x) => { let best = -1, dark = 256; for (let y = (RULE_Y - 6) * S; y < (RULE_Y + 6) * S; y++) { const px = g.getImageData(x * S, y, 1, 1).data; if (px[0] < dark) { dark = px[0]; best = y; } } return best / S; };
  const yl = ruleRow(80), yr = ruleRow(530);
  ok(p1.view[2] === 612 && p1.view[3] === 792 && Math.abs(yl - yr) < 0.6, `the saved page is straight: its rule is level end to end (left ${yl}pt, right ${yr}pt)`);
  const sh = g.getImageData(200 * S, 148 * S, 1, 1).data[0];
  ok(Math.abs(sh - SHADE * 255) < 6, `the saved page keeps its light grey shading (${sh} of 255)`);
}
// the Write tool still shows its own scanned look
location.hash = "#/write?" + Date.now(); await sleep(1200);
const sheet = document.getElementById("sheet");
ok(sheet && getComputedStyle(sheet).filter !== "none", "the Write tool's preview still shows its scanned look");
if (tg && tg.classList.contains("on")) tg.click();
return out.join("\n");
