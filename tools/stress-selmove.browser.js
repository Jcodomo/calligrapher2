// Run as an async function body in the app page. Makes its own sample letter (sample data only).
// Move area: drag a box around part of the page and drag it where it goes. What is wholly inside the box moves with it
// (a new paragraph laid over its top edge stays put), the spot it leaves is covered, the rest of the page is locked
// until Done, "Everything below moves too" takes the page from the box down, and the saved PDF shows it moved.
// Also: a picture pasted with Ctrl+V lands on the page where the pointer is.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const errs = []; addEventListener("error", (e) => errs.push(String(e.message))); addEventListener("unhandledrejection", (e) => errs.push("promise: " + String((e.reason && (e.reason.message || e.reason)) || "")));
const L = window.PDFLib || (await new Promise((r) => { const s = document.createElement("script"); s.src = "./vendor/pdf-lib.min.js"; s.onload = () => r(window.PDFLib); document.head.appendChild(s); }));
const { PDFDocument, StandardFonts, rgb } = L;
// ---- the sample letter: a closing, a signature (drawn lines), the signer's name, and a footer at the foot of the page
const pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.TimesRoman), fb = await pdf.embedFont(StandardFonts.TimesRomanBold);
const pg = pdf.addPage([612, 792]), T = (t, x, y, s = 12, font = f) => pg.drawText(t, { x, y: 792 - y, size: s, font, color: rgb(0, 0, 0) });
T("SAMPLE TAX & ACCOUNTING", 190, 80, 16, fb); T("3 Sample Group LLC", 250, 98, 11);
T("Re: Jane Sample", 72, 190); T("To whom it may concern,", 72, 225);
T("This letter confirms that our office prepared the tax returns for Jane Sample for the", 72, 255);
T("tax years 2024 and 2025, and that the returns were filed and accepted.", 72, 271);
const CL_Y = 470; T("Sincerely,", 72, CL_Y);
pg.drawSvgPath("M 0 0 C 20 -30 40 30 60 0 S 100 -25 120 5", { x: 80, y: 792 - 505, borderColor: rgb(0.05, 0.1, 0.35), borderWidth: 1.6 });
T("John Sample", 72, 545); T("Preparer", 72, 560, 11);
T("Sample Tax & Accounting - 1 Sample Road, Sample City", 160, 760, 9);
const bytes = await pdf.save();
await window.__cal2OpenDocBytes(bytes, "letter.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
await until(() => document.querySelector("#ed_pages .pg img") && document.querySelector("#ed_pages .pg .pgov")); await sleep(1200);
const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov"), R = () => ov().getBoundingClientRect(), k = () => 612 / R().width;
const P = (x, y) => ({ clientX: R().left + x / k(), clientY: R().top + y / k(), bubbles: true, pointerId: 1, buttons: 1 });
const down = (el, x, y) => el.dispatchEvent(new PointerEvent("pointerdown", P(x, y))), move = (el, x, y, o) => el.dispatchEvent(new PointerEvent("pointermove", { ...P(x, y), ...(o || {}) })), up = (el, x, y) => el.dispatchEvent(new PointerEvent("pointerup", P(x, y)));
const items = () => window.__cal2Layers(), mv = () => window.__cal2SelMove();
const key = (k2, o) => document.dispatchEvent(new KeyboardEvent("keydown", { key: k2, bubbles: true, ...(o || {}) }));
// ---- a new paragraph laid over the closing's top edge (as when a paragraph is added above the sign-off)
window.__cal2SetDocTool("text"); await sleep(80);
down(ov(), 72, 446); await until(() => items().length === 1, 3000); await sleep(250);
document.execCommand("insertText", false, "Added paragraph that runs over the closing."); await sleep(150); document.activeElement && document.activeElement.blur(); await sleep(300);
const para = items()[0];
ok(para && para.tbox && para.ny * 792 < 458 && para.ny * 792 + para.nw * para.ar * 612 > 458, `a text box laid over the closing's top edge (${para ? (para.ny * 792).toFixed(1) : "?"}-${para ? (para.ny * 792 + para.nw * para.ar * 612).toFixed(1) : "?"}pt)`);
window.__cal2SetDocTool("select"); await sleep(150);
// ---- 1. paste a picture with the pointer over the page: it lands there
const pc = document.createElement("canvas"); pc.width = 40; pc.height = 20; const pg2 = pc.getContext("2d"); pg2.fillStyle = "#c0392b"; pg2.fillRect(0, 0, 40, 20); pg2.fillStyle = "#fff"; pg2.fillRect(8, 6, 24, 8);
const pblob = await new Promise((r) => pc.toBlob(r, "image/png")), pfile = new File([pblob], "stamp.png", { type: "image/png" });
const paste = (target) => { const dt = new DataTransfer(); dt.items.add(pfile); const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }); (target || document.body).dispatchEvent(ev); return ev; };
move(ov(), 260, 510); await sleep(50);
const n0 = items().length; paste(); await until(() => items().length > n0, 4000); await sleep(300);
const img = items().find((o) => o.type === "img");
const imgCx = img && (img.nx + img.nw / 2) * 612, imgCy = img && (img.ny * 792 + img.nw * img.ar * 612 / 2);
ok(img && Math.abs(imgCx - 260) < 1.5 && Math.abs(imgCy - 510) < 1.5 && img.page === 0, `a pasted picture lands on the page where the pointer is (centre ${img ? imgCx.toFixed(1) + "," + imgCy.toFixed(1) : "none"}pt, pointer 260,510)`);
ok(img && img.nw * 612 < 60, `a small pasted picture keeps about its own size (${img ? (img.nw * 612).toFixed(1) : "?"}pt wide)`);
const ta = document.createElement("textarea"); document.body.appendChild(ta); ta.focus();
const n1 = items().length; paste(ta); await sleep(500); ta.remove();
ok(items().length === n1 && !document.querySelector("dialog#sigx[open]"), "pasting while typing in a field adds nothing to the page");
// ---- 2. Move area: drag a box around the closing, the signature and the name
const btn = document.querySelector('[data-tool="selmove"]');
ok(!!btn && btn.closest('.toolrow[data-mode="edit"]'), "Move area is in the Edit & Annotate toolbar");
btn.click(); await sleep(150);
const BOX = { x0: 60, y0: 459, x1: 330, y1: 570 };
down(ov(), BOX.x0, BOX.y0); move(ov(), 200, 520); move(ov(), BOX.x1, BOX.y1); up(ov(), BOX.x1, BOX.y1);
await until(() => mv(), 6000); await sleep(400);
let m = mv();
ok(m && Math.abs(m.from.nx * 612 - BOX.x0) < 1 && Math.abs(m.from.ny * 792 - BOX.y0) < 1 && Math.abs(m.from.nw * 612 - (BOX.x1 - BOX.x0)) < 1.5, `the box opens around what was dragged (${m ? [m.from.nx * 612, m.from.ny * 792, m.from.nw * 612, m.from.nh * 792].map((v) => v.toFixed(1)).join(",") : "none"})`);
ok(m && m.carry.includes(img.id) && !m.carry.includes(para.id), `what is wholly inside goes with it (the picture), the paragraph over its top edge stays (${m ? JSON.stringify(m.carry) : "-"})`);
ok(!!document.querySelector("#ed_pages .selarea.movearea .selbar") && !!document.querySelector("#ed_pages .selveil"), "the box shows its bar and the page around it is dimmed");
// ---- 3. drag it down 61pt (a little sideways wobble stays straight)
const frame = () => document.querySelector("#ed_pages .selarea.movearea");
const DY = 61;
down(frame(), 200, 520); move(frame(), 202, 540); move(frame(), 203, 520 + DY); up(frame(), 203, 520 + DY); await sleep(400);
m = mv();
const dyPt = m ? (m.ny - m.from.ny) * 792 : NaN, dxPt = m ? (m.nx - m.from.nx) * 612 : NaN;
ok(Math.abs(dyPt - DY) < 0.8 && Math.abs(dxPt) < 1e-6, `dragged down ${dyPt.toFixed(2)}pt and straight (${dxPt.toFixed(2)}pt across)`);
const img2 = items().find((o) => o.id === img.id), para2 = items().find((o) => o.id === para.id);
ok(img2 && Math.abs((img2.ny - img.ny) * 792 - dyPt) < 1e-6 && Math.abs(img2.nx - img.nx) < 1e-9, "the picture on it moved the same");
ok(para2 && para2.nx === para.nx && para2.ny === para.ny, "the paragraph over its top edge did not move");
const pieceCv = document.querySelector(`#ed_pages .ditem.lift[data-id="${m.id}"] canvas`);
let inkPx = 0; if (pieceCv) { const d = pieceCv.getContext("2d").getImageData(0, 0, pieceCv.width, pieceCv.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] < 120) inkPx++; }
ok(pieceCv && inkPx > 200, `on screen the moved piece shows the closing, signature and name (${inkPx} dark pixels)`);
ok(!!document.querySelector("#ed_pages .selarea.movefrom") && !!document.querySelector(`#ed_pages .tcover.lifthole[data-for="${m.id}"]`), "where it was is outlined, and covered");
// ---- 4. locked outside the box
const nL = items().length;
down(ov(), 450, 200); up(ov(), 450, 200); await sleep(250);
const pEl = document.querySelector(`#ed_pages .ditem[data-id="${para.id}"]`);
if (pEl) { down(pEl, 100, 452); move(pEl, 180, 400); up(pEl, 180, 400); await sleep(300); }
const para3 = items().find((o) => o.id === para.id);
ok(mv() && items().length === nL && para3.nx === para.nx && para3.ny === para.ny, "outside the box is locked: clicks do nothing and the paragraph can't be dragged");
// ---- 5. arrow keys nudge it
const ny0 = mv().ny; key("ArrowDown"); await sleep(120); const ny1 = mv().ny; key("ArrowUp"); await sleep(120);
ok(ny1 > ny0 && Math.abs(mv().ny - ny0) < 1e-9, `arrow keys nudge it (${((ny1 - ny0) * 792).toFixed(2)}pt down, then back)`);
// ---- 6. Everything below moves too
const tog = () => document.querySelector("#ed_pages .selbar .sbtog");
tog().click(); await sleep(400);
m = mv();
ok(m && m.below && m.from.nx === 0 && Math.abs(m.from.nw - 1) < 1e-9 && Math.abs(m.from.ny * 792 - BOX.y0) < 1 && Math.abs(m.from.ny + m.from.nh - 1) < 1e-9, `Everything below: the box runs from its top to the foot of the page, full width (${m ? [m.from.nx, m.from.ny * 792, m.from.nw, (m.from.ny + m.from.nh) * 792].map((v) => (+v).toFixed(1)).join(",") : "-"})`);
ok(m && Math.abs((m.ny - m.from.ny) * 792 - dyPt) < 1e-6 && m.nx === 0, "it keeps how far it was moved down");
ok(m && !m.carry.includes(para.id) && m.carry.includes(img.id), "the paragraph above the box's top still stays");
ok(!!document.querySelector("#ed_pages .selarea.movearea.over") && /runs off the page/.test(document.querySelector("#ed_pages .selbar .sblab").textContent), "the footer pushed past the foot of the page is flagged");
tog().click(); await sleep(400);
m = mv();
ok(m && !m.below && Math.abs(m.from.nx * 612 - BOX.x0) < 1 && Math.abs((m.ny - m.from.ny) * 792 - dyPt) < 1e-6 && !document.querySelector("#ed_pages .selarea.movearea.over"), "turned off again: back to the box, still moved down");
// ---- 7. Done
[...document.querySelectorAll("#ed_pages .selbar button")].find((b) => /Done/.test(b.textContent)).click(); await sleep(400);
const lift = items().find((o) => o.type === "lift");
ok(!mv() && lift && !document.querySelector("#ed_pages .selarea"), "Done closes the box; the moved area stays");
// ---- 8. the saved PDF: the closing block drawn 61pt lower, its old spot clear, the rest of the page unchanged
window.__cal2SetDocTool("select"); await sleep(200);
const s = document.querySelector("#dl_format"); s.value = "pdf"; s.dispatchEvent(new Event("change", { bubbles: true }));
window.__cal2Capture = []; document.querySelector("#dl_go").click();
const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000);
const S = 2, draw = async (b) => { const d = await window.pdfjsLib.getDocument({ data: b }).promise, p1 = await d.getPage(1), v = p1.getViewport({ scale: S }); const cv = document.createElement("canvas"); cv.width = v.width; cv.height = v.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p1.render({ canvasContext: g, viewport: v }).promise; return g.getImageData(0, 0, cv.width, cv.height); };
if (!c) ok(false, "saved");
else {
  const A0 = await draw(bytes.slice()), A1 = await draw(new Uint8Array(await c.blob.arrayBuffer())), W = A0.width, H = A0.height;
  const patch = (A, x, y) => (lum(A, x, y) + lum(A, x + 1, y) + lum(A, x, y + 1) + lum(A, x + 1, y + 1)) / 4;
  const lum = (A, x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return 255; const i = (Math.round(y) * W + Math.round(x)) * 4; return (A.data[i] + A.data[i + 1] + A.data[i + 2]) / 3; };
  const pb = [para.nx * 612 - 2, para.ny * 792 - 2, (para.nx + para.nw) * 612 + 2, para.ny * 792 + para.nw * para.ar * 612 + 2];
  const inPara = (x, y) => x >= pb[0] && x <= pb[2] && y >= pb[1] && y <= pb[3];
  const ib = [img.nx * 612 - 1, img.ny * 792 - 1, (img.nx + img.nw) * 612 + 1, img.ny * 792 + img.nw * img.ar * 612 + 1];
  const inImg = (x, y) => x >= ib[0] && x <= ib[2] && y >= ib[1] && y <= ib[3];
  const F = lift.from, fx0 = F.nx * 612, fy0 = F.ny * 792, fx1 = fx0 + F.nw * 612, fy1 = fy0 + F.nh * 792;
  // the piece: every point of the box, in the saved file, 61pt lower (the paragraph's and the picture's spots aside)
  let n = 0, bad = 0; const badAt = [];
  for (let y = fy0 + 1; y < fy1 - 1; y += 0.5) for (let x = fx0 + 1; x < fx1 - 1; x += 0.5) {
    if (inPara(x, y) || inImg(x, y) || inPara(x, y + dyPt)) continue;
    // compared 1pt patch by 1pt patch: the piece is a sharp picture in the saved file, so a hairline serif one pixel
    // wide comes out a little lighter, and the piece lands on the file's pixel grid (an edge may fall half a pixel either way)
    n++; const a = patch(A0, x * S, y * S); if (Math.min(...[-1, 0, 1].flatMap((ox) => [-1, 0, 1].map((oy) => Math.abs(a - patch(A1, x * S + ox, (y + dyPt) * S + oy))))) > 60) { bad++; if (badAt.length < 6) badAt.push(`${x},${y}:${Math.round(a)}/${Math.round(patch(A1, x * S, (y + dyPt) * S))}`); }
  }
  ok(n > 1000 && bad / n < 0.001, `saved: the closing, signature and name are drawn ${dyPt.toFixed(1)}pt lower, as they were (${bad} of ${n} points differ${badAt.length ? "; e.g. " + badAt.join(" ") : ""})`);
  // its old spot, above where it now starts, is clear (but for the paragraph laid over it)
  let ink = 0; for (let y = fy0 + 1; y < fy0 + dyPt - 1; y += 0.5) for (let x = fx0 + 1; x < fx1 - 1; x += 0.5) if (!inPara(x, y) && lum(A1, x * S, y * S) < 200) ink++;
  ok(ink === 0, `saved: the spot it left is clear (${ink} dark points)`);
  // everything outside the box and where it went is unchanged (the paragraph aside)
  let diff = 0, at = null;
  for (let y = 0; y < 792; y += 0.5) for (let x = 0; x < 612; x += 0.5) {
    if ((x >= fx0 - 1 && x <= fx1 + 1 && y >= fy0 - 1 && y <= fy1 + dyPt + 1) || inPara(x, y)) continue;
    if (Math.abs(lum(A0, x * S, y * S) - lum(A1, x * S, y * S)) > 40) { diff++; if (!at) at = [x, y]; }
  }
  ok(diff === 0, `saved: the rest of the page is unchanged (${diff} points differ${at ? ", first at " + at.join(",") : ""})`);
  // the pasted picture went with it
  const ix = (img.nx + img.nw / 2) * 612, iy = img.ny * 792 + img.nw * img.ar * 612 / 2 + dyPt, red = (A, x, y) => { const i = (Math.round(y * S) * W + Math.round(x * S)) * 4; return A.data[i] > 150 && A.data[i + 1] < 90; };
  ok(red(A1, ix - img.nw * 612 * 0.4, iy) && !red(A1, ix - img.nw * 612 * 0.4, iy - dyPt), "saved: the pasted picture moved with it");
}
// ---- 9. Select picks the moved area up again; Delete puts it back; Undo moves it again
window.__cal2Select(lift.id); await sleep(250);
ok(!![...document.querySelectorAll("#props .pbtn")].find((b) => /Put back/.test(b.textContent)), "a moved area, selected, offers Put back in the bar");
const lEl = document.querySelector(`#ed_pages .ditem.lift[data-id="${lift.id}"]`);
down(lEl, 200, 581); move(lEl, 200, 591); move(lEl, 200, 591); up(lEl, 200, 591); await sleep(350);
const l2 = items().find((o) => o.id === lift.id), img3 = items().find((o) => o.id === img.id);
ok(l2 && Math.abs((l2.ny - lift.ny) * 792 - 10) < 0.8 && img3 && Math.abs((img3.ny - img2.ny) - (l2.ny - lift.ny)) < 1e-9, `dragged again with Select, what moved with it follows (${l2 ? ((l2.ny - lift.ny) * 792).toFixed(2) : "?"}pt)`);
key("Delete"); await sleep(350);
const img4 = items().find((o) => o.id === img.id);
ok(!items().some((o) => o.type === "lift") && img4 && Math.abs(img4.ny - img.ny) < 1e-9, "Delete puts it back, the picture with it");
key("z", { ctrlKey: true }); await sleep(400);
const img5 = items().find((o) => o.id === img.id);
ok(items().some((o) => o.type === "lift") && img5 && Math.abs(img5.ny - img3.ny) < 1e-9, "Undo brings the move back");
ok(!errs.length, "no errors: " + errs.slice(0, 3).join(" | "));
return out.join("\n");
