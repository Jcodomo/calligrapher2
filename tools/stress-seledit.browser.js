// Run as an async function body in the app page. Makes its own sample statement (sample data only).
// Select Edit: drag a box over part of the page; only the words inside it open (in their own font, where they are),
// everything outside is locked until Done, and the saved file is unchanged everywhere outside the box.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const L = window.PDFLib || (await new Promise((r) => { const s = document.createElement("script"); s.src = "./vendor/pdf-lib.min.js"; s.onload = () => r(window.PDFLib); document.head.appendChild(s); }));
const { PDFDocument, StandardFonts, rgb } = L;
// ---- the sample: a sentence with a name in the middle, a shaded table cell, a line under it
const pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), fb = await pdf.embedFont(StandardFonts.HelveticaBold);
const pg = pdf.addPage([612, 792]), T = (t, x, y, s = 11, font = f) => pg.drawText(t, { x, y: 792 - y, size: s, font, color: rgb(0, 0, 0) });
T("SAMPLE STATEMENT", 72, 80, 16, fb);
const A_Y = 150, A_PRE = "Paid to ", A_NAME = "JANE SAMPLE", A_POST = " on 12/01/2026 for services";
T(A_PRE + A_NAME + A_POST, 72, A_Y);
const nameX0 = 72 + f.widthOfTextAtSize(A_PRE, 11), nameX1 = nameX0 + f.widthOfTextAtSize(A_NAME, 11);
const SHADE = 0.94, CELL = { x: 300, y: 236, w: 120, h: 20 };
pg.drawRectangle({ x: 72, y: 792 - CELL.y - CELL.h, width: 200, height: CELL.h, color: rgb(SHADE, SHADE, SHADE) });
pg.drawRectangle({ x: CELL.x, y: 792 - CELL.y - CELL.h, width: CELL.w, height: CELL.h, color: rgb(SHADE, SHADE, SHADE) });
const B_Y = 250, AMT = "$891,208.00"; T("Income", 76, B_Y, 10, fb); T(AMT, 304, B_Y, 10);
const amtX1 = 304 + f.widthOfTextAtSize(AMT, 10);
pg.drawLine({ start: { x: 72, y: 792 - 270 }, end: { x: 540, y: 792 - 270 }, thickness: 1, color: rgb(0.75, 0.75, 0.75) });
T("Account title: JANE SAMPLE LLC", 72, 300);
const bytes = await pdf.save();
await window.__cal2OpenDocBytes(bytes, "statement.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
await until(() => document.querySelector("#ed_pages .pg img") && document.querySelector("#ed_pages .pg .pgov")); await sleep(900);
const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov"), R = () => ov().getBoundingClientRect(), k = () => 612 / R().width;
const P = (x, y) => ({ clientX: R().left + x / k(), clientY: R().top + y / k(), bubbles: true, pointerId: 1, buttons: 1 });
const down = (el, x, y) => el.dispatchEvent(new PointerEvent("pointerdown", P(x, y))), move = (el, x, y) => el.dispatchEvent(new PointerEvent("pointermove", P(x, y))), up = (el, x, y) => el.dispatchEvent(new PointerEvent("pointerup", P(x, y)));
const items = () => window.__cal2Layers(), area = () => window.__cal2SelEdit();
// an object outside the box, to show it stays locked
window.__cal2SetDocTool("text"); await sleep(80);
down(ov(), 380, 330); await until(() => items().length === 1, 3000); await sleep(250);
document.execCommand("insertText", false, "JANE SAMPLE NOTE"); await sleep(150); document.activeElement && document.activeElement.blur(); await sleep(300);
const outside = items()[0];
ok(outside && outside.text === "JANE SAMPLE NOTE", "a text box outside the coming box (to show it stays locked)");
// ---- 1. the box around the name in the middle of the sentence
const btn = document.querySelector('[data-tool="seledit"]');
ok(!!btn, "Select Edit is in the Edit & Annotate toolbar");
btn.click(); await sleep(150);
down(ov(), nameX0 - 1.5, A_Y - 11); move(ov(), (nameX0 + nameX1) / 2, A_Y - 2); move(ov(), nameX1 + 1.5, A_Y + 3); up(ov(), nameX1 + 1.5, A_Y + 3);
await until(() => area() && !area().busy, 15000); await sleep(400);
let pieces = items().filter((o) => o.area);
const name = pieces.find((o) => o.tedit);
ok(area() && pieces.length === 1 && name && name.text === A_NAME, `only the words inside the box open: ${JSON.stringify(pieces.map((o) => o.text))}`);
// (pdf.js draws this standard font a little wider than its printed widths, so the name sits ~0.4pt right of nameX0)
ok(name && Math.abs(name.nx * 612 - nameX0) < 0.8 && Math.abs(name.cover.nw * 612 - (nameX1 - nameX0)) < 2.2, `the piece sits on the name (starts ${name ? (name.nx * 612 - nameX0).toFixed(2) : "?"}pt from its printed position)`);
const td0 = await until(() => document.querySelector("#ed_pages .ditem.tbox .tbtext[contenteditable=true]"), 3000);
ok(td0 && getSelection().toString() === A_NAME, `one piece: ready to type over, all of it selected (${JSON.stringify(getSelection().toString())})`);
ok(document.querySelector("#ed_pages .selarea .selbar") && document.querySelector("#ed_pages .selveil"), "the box shows its bar (Done, Clear box) and the page around it is dimmed");
{ await sleep(50); const br = document.querySelector("#ed_pages .selarea .selbar").getBoundingClientRect(), pr = R(); ok(br.left >= pr.left - 1 && br.right <= pr.right + 1, `the bar stays on the page for a box near its left edge (bar ${Math.round(br.left - pr.left)}px from the page edge)`); }
// type the new name
document.execCommand("insertText", false, "JOHN EXAMPLE"); await sleep(200);
const td1 = document.querySelector("#ed_pages .ditem.tbox .tbtext[contenteditable=true]") || td0;
const mk = () => { const m = document.createElement("span"); m.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; return m; };
const m1 = mk(); td1.appendChild(m1); const scrBase = (m1.getBoundingClientRect().top - R().top) * k(); m1.remove();
const rg = document.createRange(); rg.selectNodeContents(td1); const scrX0 = (rg.getBoundingClientRect().left - R().left) * k();
ok(Math.abs(scrBase - A_Y) < 0.45 && Math.abs(scrX0 - name.nx * 612) < 0.3, `on screen the new name sits on the sentence's line, where the piece begins (baseline ${(scrBase - A_Y).toFixed(2)}pt, start ${(scrX0 - name.nx * 612).toFixed(2)}pt)`);
// ---- 2. outside the box is locked
const nItems = items().length;
down(ov(), 100, 300); up(ov(), 100, 300); await sleep(300);
ok(items().length === nItems && area() && !items().some((o) => o.id === outside.id && o.nx !== outside.nx), "a click outside the box does nothing (no new text box, the box stays open)");
const oEl = document.querySelector(`#ed_pages .ditem[data-id="${outside.id}"]`);
down(oEl, 390, 333); move(oEl, 450, 380); up(oEl, 450, 380); await sleep(300);
const o2 = items().find((o) => o.id === outside.id);
ok(o2 && Math.abs(o2.nx - outside.nx) < 1e-9 && Math.abs(o2.ny - outside.ny) < 1e-9 && !document.querySelector(`#ed_pages .ditem.sel[data-id="${outside.id}"]`), "an object outside the box can't be picked or dragged");
ok(!!document.querySelector("#ed_pages .ditem.tbox .tbtext[contenteditable=true]"), "typing in the box carries on after a click outside");
// ---- 3. Done
const done = [...document.querySelectorAll("#ed_pages .selbar button")].find((b) => /Done/.test(b.textContent));
done.click(); await sleep(400);
const kept = items().find((o) => o.tedit);
ok(!area() && kept && kept.text === "JOHN EXAMPLE" && kept.clip && !kept.area, "Done closes the box; the change stays, locked to the box");
const clipA = kept.clip;
// ---- 4. the amount in the shaded cell, made longer than the box
btn.click(); await sleep(150);
down(ov(), 302, CELL.y + 3); move(ov(), amtX1 + 2, CELL.y + 17); up(ov(), amtX1 + 2, CELL.y + 17);
await until(() => area() && !area().busy, 15000); await sleep(400);
pieces = items().filter((o) => o.area && o.tedit);
ok(pieces.length === 1 && pieces[0].text === AMT, `the amount opens on its own, not the label beside it (${JSON.stringify(pieces.map((o) => o.text))})`);
await until(() => document.querySelector("#ed_pages .ditem.tbox .tbtext[contenteditable=true]"), 3000);
document.execCommand("insertText", false, "$1,891,208,000.00"); await sleep(300);
ok(!!document.querySelector("#ed_pages .selarea.over"), "typing past the box's edge shows on the box (the end is cut off, not spilled over the page)");
const clipB = area() && { nx: area().nx, ny: area().ny, nw: area().nw, nh: area().nh };
document.activeElement && document.activeElement.blur(); await sleep(200);
document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sleep(400);
ok(!area(), "Esc finishes the box");
// ---- 5. an empty box: click in it to write
btn.click(); await sleep(150);
down(ov(), 300, 400); move(ov(), 460, 430); up(ov(), 460, 430);
await until(() => area() && !area().busy, 15000); await sleep(300);
const nBefore = items().length;
down(ov(), 320, 415); await until(() => items().length > nBefore, 3000); await sleep(300);
const added = items().slice(-1)[0];
ok(added && added.tbox && !added.tedit && added.clip && added.area, "a click inside an empty box adds a text box there, locked to the box");
document.execCommand("insertText", false, "PAID IN FULL"); await sleep(150); document.activeElement && document.activeElement.blur(); await sleep(200);
document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await sleep(400);
const clipC = items().find((o) => o.id === added.id).clip;
// ---- 6. the saved file: unchanged everywhere outside the boxes
window.__cal2SetDocTool("select"); await sleep(200);
const s = document.querySelector("#dl_format"); s.value = "pdf"; s.dispatchEvent(new Event("change", { bubbles: true }));
window.__cal2Capture = []; document.querySelector("#dl_go").click();
const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000);
const S = 3, draw = async (b) => { const d = await window.pdfjsLib.getDocument({ data: b }).promise, p1 = await d.getPage(1), v = p1.getViewport({ scale: S }); const cv = document.createElement("canvas"); cv.width = v.width; cv.height = v.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p1.render({ canvasContext: g, viewport: v }).promise; return g.getImageData(0, 0, cv.width, cv.height); };
if (!c) ok(false, "saved");
else {
  const A0 = await draw(bytes.slice()), A1 = await draw(new Uint8Array(await c.blob.arrayBuffer())), Wp = A0.width;
  const boxes = [clipA, clipB, clipC].filter(Boolean).map((b) => [b.nx * 612 * S - 1, b.ny * 792 * S - 1, (b.nx + b.nw) * 612 * S + 1, (b.ny + b.nh) * 792 * S + 1]);
  // the text box made before (outside every box) is the one other change on the page
  const oh = outside.nw * outside.ar * 612 / 792, ob = [outside.nx * 612 * S - 2, outside.ny * 792 * S - 2, (outside.nx + outside.nw) * 612 * S + 2, (outside.ny + oh) * 792 * S + 2];
  const inBox = (x, y) => boxes.some((b) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) || (x >= ob[0] && x <= ob[2] && y >= ob[1] && y <= ob[3]);
  let diffOut = 0, diffA = 0, at = null;
  for (let y = 0; y < A0.height; y++) for (let x = 0; x < Wp; x++) {
    const i = (y * Wp + x) * 4, d = Math.abs(A0.data[i] - A1.data[i]) + Math.abs(A0.data[i + 1] - A1.data[i + 1]) + Math.abs(A0.data[i + 2] - A1.data[i + 2]);
    if (d > 24) { if (inBox(x, y)) { if (boxes[0] && x >= boxes[0][0] && x <= boxes[0][2] && y >= boxes[0][1] && y <= boxes[0][3]) diffA++; } else { diffOut++; if (!at) at = [x / S, y / S]; } }
  }
  ok(diffOut === 0, `the saved page is unchanged everywhere outside the boxes (${diffOut} pixels differ${at ? ", first at " + at.map((v) => v.toFixed(1)).join(",") + "pt" : ""})`);
  ok(diffA > 150, `inside the first box the name was changed (${diffA} pixels)`);
  // JANE -> JOHN: the new J's ink starts where the old J's did, and the capitals stand on the same baseline
  const inkStart = (A) => { for (let x = Math.round((nameX0 - 3) * S); x < (nameX0 + 6) * S; x++) for (let y = Math.round((A_Y - 9) * S); y < A_Y * S; y++) if (A.data[(y * Wp + x) * 4] < 140) return x / S; return null; };
  const inkBottom = (A) => { let last = -1; for (let y = Math.round((A_Y - 9) * S); y < (A_Y + 4) * S; y++) { let n = 0; for (let x = Math.round((nameX0 + 1) * S); x < (nameX0 + 20) * S; x++) if (A.data[(y * Wp + x) * 4] < 140) n++; if (n > 2) last = y; } return (last + 1) / S; };
  const j0 = inkStart(A0), j1 = inkStart(A1), b0 = inkBottom(A0), b1 = inkBottom(A1);
  ok(j0 != null && j1 != null && Math.abs(j1 - j0) <= 0.4 && Math.abs(b1 - b0) <= 0.4, `saved: the new name starts where the old one did and sits on its line (start ${j0 != null && j1 != null ? (j1 - j0).toFixed(2) : "?"}pt, baseline ${(b1 - b0).toFixed(2)}pt)`);
  const px = (x, y) => A1.data[(Math.round(y * S) * Wp + Math.round(x * S)) * 4];
  ok(Math.abs(px(clipB.nx * 612 + 1, (clipB.ny + clipB.nh) * 792 - 1) - SHADE * 255) < 7 && Math.abs(px(amtX1 + 20, B_Y - 4) - SHADE * 255) < 7, `the cell keeps its grey inside the box, and the long amount stops at the box's edge (${px(clipB.nx * 612 + 1, (clipB.ny + clipB.nh) * 792 - 1)}, ${px(amtX1 + 20, B_Y - 4)} of ${Math.round(SHADE * 255)})`);
}
// ---- 7. a piece locked in its box can't be dragged out of it
window.__cal2Select(kept.id); await sleep(250);
const kEl = document.querySelector(`#ed_pages .ditem[data-id="${kept.id}"]`), grip = kEl && kEl.querySelector(".dgrip");
if (grip) { down(grip, kept.nx * 612 - 10, A_Y - 6); move(kEl, kept.nx * 612 + 150, A_Y + 100); up(kEl, kept.nx * 612 + 150, A_Y + 100); await sleep(300); }
const k2 = items().find((o) => o.id === kept.id);
ok(grip && k2 && k2.nx >= Math.min(clipA.nx, kept.nx) - 1e-6 && k2.nx <= kept.nx + 1e-6 && k2.ny >= Math.min(clipA.ny, kept.ny) - 1e-6 && k2.ny <= kept.ny + 1e-6, `a piece can't be dragged out of its box, and doesn't jump (moved ${k2 ? ((k2.nx - kept.nx) * 612).toFixed(1) : "?"}pt across, ${k2 ? ((k2.ny - kept.ny) * 792).toFixed(1) : "?"}pt down)`);
// dragged up and left, inside its box, it goes
const kEl2 = document.querySelector(`#ed_pages .ditem[data-id="${kept.id}"]`), grip2 = kEl2 && kEl2.querySelector(".dgrip"), k3a = items().find((o) => o.id === kept.id);
if (grip2) { down(grip2, k3a.nx * 612 - 10, A_Y - 6); move(kEl2, k3a.nx * 612 - 16, A_Y - 12); move(kEl2, k3a.nx * 612 - 11.5, A_Y - 6.5); up(kEl2, k3a.nx * 612 - 11.5, A_Y - 6.5); await sleep(300); }
const k3 = items().find((o) => o.id === kept.id);
ok(k3 && Math.abs((k3.nx - k3a.nx) * 612 + 1.5) < 0.6 && Math.abs((k3.ny - k3a.ny) * 792 + 0.5) < 0.6, `inside its box a piece still moves freely (${k3 ? ((k3.nx - k3a.nx) * 612).toFixed(2) : "?"}pt, ${k3 ? ((k3.ny - k3a.ny) * 792).toFixed(2) : "?"}pt)`);
ok(!![...document.querySelectorAll("#props .pbtn")].find((b) => /Unlock/.test(b.textContent)), "the bar offers Unlock for a piece locked to its box");
return out.join("\n");
