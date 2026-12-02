// Run as an async function body in the app page. Makes its own sample form (no fixtures needed).
// Recognize text + Detect fields, on a sample form made here (sample data only).
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(100); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const L = window.PDFLib || (await new Promise((r) => { const s = document.createElement("script"); s.src = "./vendor/pdf-lib.min.js"; s.onload = () => r(window.PDFLib); document.head.appendChild(s); }));
const { PDFDocument, StandardFonts, rgb } = L;
// ---- the sample form: page 1 has its own text; the expected fields are listed in `want`
async function makeForm() {
  const pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), fb = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pg = pdf.addPage([612, 792]), T = (t, x, y, s = 11, font = f, c = rgb(0, 0, 0)) => pg.drawText(t, { x, y: 792 - y, size: s, font, color: c });
  const want = [];
  T("SAMPLE LOAN APPLICATION", 72, 60, 16, fb);
  // a logo square (dark, filled): not a field
  pg.drawRectangle({ x: 500, y: 792 - 80, width: 28, height: 28, color: rgb(0.1, 0.2, 0.45) });
  // blank lines to write on
  [["Borrower name", 120], ["Property address", 150], ["Phone", 180]].forEach(([lab, y]) => { T(lab, 72, y); pg.drawLine({ start: { x: 200, y: 792 - y - 2 }, end: { x: 520, y: 792 - y - 2 }, thickness: 0.8, color: rgb(0, 0, 0) }); want.push(["text", 200, y - 20, 320]); });
  // a filled-in line: not a field
  T("Lender", 72, 210); T("JANE SAMPLE BANK", 205, 208); pg.drawLine({ start: { x: 200, y: 792 - 212 }, end: { x: 520, y: 792 - 212 }, thickness: 0.8, color: rgb(0, 0, 0) });
  // empty boxes to write in
  [["Loan amount", 245], ["Interest rate", 285]].forEach(([lab, y]) => { T(lab, 72, y); pg.drawRectangle({ x: 200, y: 792 - y - 8, width: 180, height: 24, borderColor: rgb(0, 0, 0), borderWidth: 0.8 }); want.push(["text", 200, y - 16, 180]); });
  // bordered tick boxes
  [["Primary residence", 330], ["Second home", 352], ["Investment", 374]].forEach(([lab, y]) => { pg.drawRectangle({ x: 72, y: 792 - y - 1, width: 10, height: 10, borderColor: rgb(0, 0, 0), borderWidth: 0.8 }); T(lab, 90, y); want.push(["check", 72, y - 9, 10]); });
  // a ticked box: not a field (already filled)
  pg.drawRectangle({ x: 300, y: 792 - 331, width: 10, height: 10, borderColor: rgb(0, 0, 0), borderWidth: 0.8 }); T("X", 301.5, 329, 9, fb); T("Ticked already", 318, 330);
  // a shaded table header band: not tick boxes
  pg.drawRectangle({ x: 72, y: 792 - 420, width: 468, height: 22, color: rgb(0.9, 0.92, 0.96) }); T("Asset", 80, 413, 11, fb); T("Amount", 420, 413, 11, fb);
  // light blue squares with no border (tick boxes of web-made forms)
  [["Asset Depletion Calculations", 450], ["Eligible Assets", 475], ["Closing Costs", 500], ["Down Payment", 525], ["Reserves", 550]].forEach(([lab, y], k) => {
    const x = k < 2 ? 72 : 90; pg.drawRectangle({ x, y: 792 - y - 2, width: 11, height: 11, color: rgb(0.8, 0.84, 0.97) }); T(lab, x + 18, y, 11, k ? f : fb); T("$0.00", 480, y); want.push(["check", x, y - 9, 11]);
  });
  // a grey info note (big shaded area): not a field
  pg.drawRectangle({ x: 72, y: 792 - 640, width: 468, height: 50, color: rgb(0.92, 0.93, 0.95) }); T("Note: sample text only.", 84, 615, 11, fb, rgb(0.2, 0.35, 0.55));
  return { bytes: await pdf.save(), want };
}
const { bytes, want } = await makeForm();
// a scanned copy: the same page as a picture, no text
async function makeScan(src) {
  const d = await window.pdfjsLib.getDocument({ data: src.slice() }).promise, p = await d.getPage(1), v = p.getViewport({ scale: 2.5 });
  const cv = document.createElement("canvas"); cv.width = v.width; cv.height = v.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p.render({ canvasContext: g, viewport: v }).promise;
  const jpg = await new Promise((r) => cv.toBlob((b) => b.arrayBuffer().then((a) => r(new Uint8Array(a))), "image/jpeg", 0.92));
  const pdf = await PDFDocument.create(), im = await pdf.embedJpg(jpg), pg = pdf.addPage([612, 792]); pg.drawImage(im, { x: 0, y: 0, width: 612, height: 792 });
  return pdf.save();
}
const scan = await makeScan(bytes);
const open = async (b, name, route) => { await window.__cal2OpenDocBytes(b, name, "pdf"); location.hash = route + "?" + Date.now(); await until(() => document.querySelector("#ed_pages .pg .pgov img, #ed_pages .pg img") || document.querySelector("#ed_pages .pg .pgov")); await sleep(900); };
const panel = () => document.querySelector("#rx_panel");
const panelOn = () => document.body.classList.contains("rxpanel") && getComputedStyle(panel()).display !== "none";
// ---- 1. Recognize text on a PDF with its own text
await open(bytes, "form.pdf", "#/edit");
document.querySelector('[data-tool="recognize"]').click();
await until(() => /You can edit or search|scan/.test(panel().textContent), 15000);
ok(panelOn() && /You can edit or search/.test(panel().textContent), "Recognize text on a PDF with text: \"You can edit or search\"");
[...panel().querySelectorAll("button")].find((b) => /Edit text/.test(b.textContent)).click(); await sleep(1200);
ok(!panelOn() && document.querySelectorAll("#ed_pages .pg[data-page='0'] .tblock").length >= 10, `Edit text opens with the page's lines ready (${document.querySelectorAll("#ed_pages .pg[data-page='0'] .tblock").length} lines)`);
window.__cal2SetDocTool("select"); await sleep(200);
// ---- 2. Detect fields
document.querySelector('[data-tool="detectpanel"]').click();
await until(() => /detected|No fields/.test(panel().textContent), 20000);
const P = window.__cal2Pending(), toPt = (f) => ({ kind: f.kind, x: f.nx * 612, y: f.ny * 792, w: f.nw * 612, h: f.nh * 792 });
const got = P.map(toPt);
const match = (w) => got.find((g) => g.kind === w[0] && Math.abs(g.x - w[1]) < 8 && Math.abs(g.y + (w[0] === "check" ? 0 : g.h) - (w[2] + (w[0] === "check" ? 0 : (w[0] === "text" && w[3] === 320 ? 20 : 16)))) < 14 && Math.abs(g.w - w[3]) < 14);
const hits = want.map((w) => [w, match(w)]), missed = hits.filter(([, m]) => !m).map(([w]) => w[0] + "@" + w[1] + "," + w[2]);
ok(!missed.length, `all ${want.length} fields found (${want.filter((w) => w[0] === "text").length} to write in, ${want.filter((w) => w[0] === "check").length} tick boxes)${missed.length ? "; missed " + missed.join(" ") : ""}`);
const extra = got.filter((g) => !hits.some(([, m]) => m === g));
ok(!extra.length, `nothing else taken for a field (logo, filled-in line, ticked box, shaded header, note)${extra.length ? ": " + extra.map((e) => `${e.kind}@${e.x.toFixed(0)},${e.y.toFixed(0)} ${e.w.toFixed(0)}x${e.h.toFixed(0)}`).join(" ") : ""}`);
ok(new RegExp(`${P.length}\\s*fields? detected`).test(panel().textContent) && panel().querySelectorAll(".rxrow").length === P.length, `the panel lists them: "${P.length} fields detected", one row each`);
ok(document.querySelectorAll("#ed_pages .pendfield").length === P.length && window.__cal2Layers().filter((o) => o.type === "text").length === 0, "they show dashed on the page, not added yet");
// pick one in the list -> it is picked on the page
panel().querySelectorAll(".rxrow")[2].click(); await sleep(300);
ok(document.querySelectorAll("#ed_pages .pendfield.focus").length === 1 && panel().querySelectorAll(".rxrow.on").length === 1, "clicking a row picks that field on the page");
// leave one out
panel().querySelector(".rxrow .rxdel").click(); await sleep(250);
ok(window.__cal2Pending().length === P.length - 1 && panel().querySelectorAll(".rxrow").length === P.length - 1, "the bin leaves a field out");
// Apply
[...panel().querySelectorAll("button")].find((b) => /Apply/.test(b.textContent)).click(); await sleep(500);
const fields = window.__cal2Layers().filter((o) => o.type === "text");
ok(fields.length === P.length - 1 && !panelOn() && !document.querySelectorAll("#ed_pages .pendfield").length, `Apply adds ${fields.length} fields to the document and closes the panel`);
// Undo takes them all back in one step
document.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true })); await sleep(500);
ok(window.__cal2Layers().filter((o) => o.type === "text").length === 0, "one Undo takes the added fields back");
// Detect again, Discard
document.querySelector('[data-tool="detectpanel"]').click(); await until(() => /detected/.test(panel().textContent), 20000);
[...panel().querySelectorAll("button")].find((b) => /Discard/.test(b.textContent)).click(); await sleep(300);
ok(!panelOn() && !window.__cal2Pending().length && window.__cal2Layers().filter((o) => o.type === "text").length === 0, "Discard adds nothing");
// ---- 3. Recognize text on a scan
await open(scan, "scan.pdf", "#/edit");
document.querySelector('[data-tool="recognize"]').click();
await until(() => /scan|edit or search/.test(panel().textContent), 15000);
ok(/This document is a scan/.test(panel().textContent), "on a scan: \"This document is a scan\" with a Recognize text button");
const rb = [...panel().querySelectorAll("button")].find((b) => /^Recognize text$/.test(b.textContent.trim()));
if (rb) rb.click();
const done = await until(() => /Text recognized/.test(panel().textContent), 120000);
const nRead = +((/Read (\d+) line/.exec(panel().textContent) || [])[1] || 0);
ok(done && nRead >= 10, `the scan is read: ${panel().textContent.match(/Read [^.]*/) || "nothing"}`);
[...panel().querySelectorAll("button")].find((b) => /Edit text/.test(b.textContent)).click(); await sleep(1500);
const bl = [...document.querySelectorAll("#ed_pages .pg[data-page='0'] .tblock.ocr")];
ok(bl.length >= 10, `Edit text then shows the scan's lines, ready to change (${bl.length})`);
// fields on the scan too
window.__cal2SetDocTool("select"); await sleep(200);
document.querySelector('[data-tool="detectpanel"]').click(); await until(() => /detected|No fields/.test(panel().textContent), 20000);
const P2 = window.__cal2Pending().map(toPt), miss2 = want.filter((w) => !P2.some((g) => g.kind === w[0] && Math.abs(g.x - w[1]) < 8 && Math.abs(g.w - w[3]) < 14 && Math.abs(g.y - w[2]) < 26));
ok(!miss2.length && P2.length <= want.length + 1, `on the scan: ${P2.length} fields found, ${miss2.length} missed`);
[...panel().querySelectorAll("button")].find((b) => /Discard/.test(b.textContent)).click();
return out.join("\n");
