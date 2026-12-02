// Lining text up: a text box put a few px off a line of the PDF's text is brought onto its baseline by Line up and by
// dragging near it (green guide), at several sizes; the saved PDF has the letters on the same baseline as the page text.
// Needs web/_t/enc/plain.pdf (tools/locked-pdfs/make-base.browser.js). Run as an async function body in the app page.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const bytes = new Uint8Array(await (await fetch("/_t/enc/plain.pdf")).arrayBuffer());
await window.__cal2OpenDocBytes(bytes, "contract.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
await until(() => document.querySelector("#ed_pages .pg .pgov")); await sleep(800);
const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov");
// the PDF's own line "Seller represents ...": its baseline from pdf.js, in display px
const src = await window.pdfjsLib.getDocument({ data: bytes.slice() }).promise, pg = await src.getPage(1), vp = pg.getViewport({ scale: 1 });
const tc = await pg.getTextContent(), line = tc.items.find((t) => /Seller represents/.test(t.str));
const r = () => ov().getBoundingClientRect();
const baseDisp = () => (vp.height - line.transform[5]) / vp.height * r().height, leftDisp = (line.transform[4] + line.width) / vp.width;
// real baseline of a text box as the browser draws it: a zero-size inline marker sits on the baseline
const realBase = (id) => { const el = document.querySelector(`#ed_pages .ditem[data-id="${id}"]`), td = el.querySelector(".tbtext"), m = document.createElement("span"); m.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; td.appendChild(m); const y = m.getBoundingClientRect().top - r().top; m.remove(); return y; };
for (const [label, ff, pt, off] of [["default font, 5px low", null, null, 5], ["12pt, 4px high", null, 12, -4], ["22pt, 6px low", null, 22, 6], ["8pt, 3px high", null, 8, -3]]) {
  window.__cal2SetDocTool("text"); await sleep(80);
  const y = (baseDisp() - 14) / r().height;
  ov().dispatchEvent(new PointerEvent("pointerdown", { clientX: r().left + r().width * (leftDisp + 0.03), clientY: r().top + r().height * y, bubbles: true, pointerId: 1, buttons: 1 })); await sleep(400);
  document.execCommand("insertText", false, "JANE SAMPLE;"); await sleep(100); document.activeElement.blur(); await sleep(300);
  const id = window.__cal2Layers().filter((o) => o.tbox).pop().id;
  window.__cal2Select(id); await sleep(150);
  if (pt) { const fsBox = [...document.querySelectorAll("#props input.numbox")].find((n) => /Font size/.test(n.title)); fsBox.focus(); fsBox.value = String(pt); fsBox.dispatchEvent(new Event("input", { bubbles: true })); fsBox.dispatchEvent(new Event("change", { bubbles: true })); fsBox.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); fsBox.blur(); await sleep(300); out.push("  size now " + getComputedStyle(document.querySelector(`#ed_pages .ditem[data-id="${id}"] .tbtext`)).fontSize); }
  // put it off by `off` px with the Y box, then Line up
  const yb = () => [...document.querySelectorAll("#props .poscell input.numbox")][1];
  const k = 612 / r().width, cur = realBase(id); { const n = yb(); n.value = String(+n.value + (baseDisp() + off - cur) * k); n.dispatchEvent(new Event("change", { bubbles: true })); await sleep(250); }
  const before = realBase(id) - baseDisp();
  [...document.querySelectorAll("#props .pbtn")].find((b) => /Line up/.test(b.textContent)).click(); await sleep(400);
  const after = realBase(id) - baseDisp();
  ok(Math.abs(before - off) < 1.2 && Math.abs(after) < 0.75, `${label}: off by ${before.toFixed(1)}px, after Line up ${after.toFixed(2)}px`);
  // and a drag that ends a few px off the line snaps the words onto it
  window.__cal2Select(id); await sleep(150);
  const el = document.querySelector(`#ed_pages .ditem[data-id="${id}"]`), er = el.getBoundingClientRect(), sx = er.left + er.width / 2, sy = er.top - 3;
  el.dispatchEvent(new PointerEvent("pointerdown", { clientX: sx, clientY: sy, bubbles: true, pointerId: 2, buttons: 1 }));
  el.dispatchEvent(new PointerEvent("pointermove", { clientX: sx + 40, clientY: sy + 60, bubbles: true, pointerId: 2, buttons: 1 }));
  el.dispatchEvent(new PointerEvent("pointermove", { clientX: sx + 50, clientY: sy + 4, bubbles: true, pointerId: 2, buttons: 1 }));
  const guide = document.querySelector(".snapg.h.base"), shown = guide && guide.style.display !== "none";
  el.dispatchEvent(new PointerEvent("pointerup", { clientX: sx + 50, clientY: sy + 4, bubbles: true, pointerId: 2 })); await sleep(300);
  const d2 = realBase(id) - baseDisp();
  ok(Math.abs(d2) < 0.75 && shown, `${label}: dragged to 4px off, words snap onto the line (${d2.toFixed(2)}px, green guide ${shown ? "shown" : "MISSING"})`);
  window.__cal2Select(id); await sleep(100); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true })); await sleep(200);
}
// saved PDF: the text box's words sit on the same baseline as the PDF's line (rendered ink, bottom of the letters)
window.__cal2SetDocTool("text"); await sleep(80);
ov().dispatchEvent(new PointerEvent("pointerdown", { clientX: r().left + r().width * (leftDisp + 0.03), clientY: r().top + baseDisp() - 10, bubbles: true, pointerId: 1, buttons: 1 })); await sleep(400);
document.execCommand("insertText", false, "MEN"); await sleep(100); document.activeElement.blur(); await sleep(300);
const id = window.__cal2Layers().filter((o) => o.tbox).pop().id; window.__cal2Select(id); await sleep(150);
[...document.querySelectorAll("#props .pbtn")].find((b) => /Line up/.test(b.textContent)).click(); await sleep(300);
window.__cal2Select(null); await sleep(100);
const s = document.querySelector("#dl_format"); s.value = "pdf"; s.dispatchEvent(new Event("change", { bubbles: true }));
window.__cal2Capture = []; document.querySelector("#dl_go").click();
const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000);
const b = new Uint8Array(await c.blob.arrayBuffer()), d = await window.pdfjsLib.getDocument({ data: b }).promise, p1 = await d.getPage(1), v3 = p1.getViewport({ scale: 3 });
const cv = document.createElement("canvas"); cv.width = v3.width; cv.height = v3.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p1.render({ canvasContext: g, viewport: v3 }).promise;
const inkBottom = (x0, x1) => { const yb = Math.round((vp.height - line.transform[5]) * 3); let best = -1; for (let y = yb - 30; y < yb + 30; y++) { const px = g.getImageData(x0, y, x1 - x0, 1).data; let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 128) n++; if (n > 2) best = y; } return best; };
const lx0 = Math.round(line.transform[4] * 3), lx1 = Math.round((line.transform[4] + line.width) * 3);
const pdfB = inkBottom(lx0 + 5, lx0 + 120), boxB = inkBottom(lx1 + 30, Math.min(cv.width - 1, lx1 + 200));
ok(pdfB > 0 && boxB > 0 && Math.abs(pdfB - boxB) <= 2, `saved PDF: bottoms of the letters ${pdfB} (page text) vs ${boxB} (text box), at 3x (${((boxB - pdfB) / 3).toFixed(2)} pt apart)`);
return out.join("\n");
