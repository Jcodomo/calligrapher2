// Download matches the screen: text boxes in 9 fonts / sizes, lined up with a line of the PDF, are saved (PDF and
// Editable PDF) on the same baseline (within 0.35 pt) and at the same width as shown. Sample data only.
// Needs web/_t/enc/plain.pdf (tools/locked-pdfs/make-base.browser.js). Run as an async function body in the app page.
// Does the downloaded PDF put text where the screen shows it? For each case: the text box's baseline relative to the
// PDF's own title line on screen (pt), against the same in the saved file (bottoms of capital letters, rendered at 4x).
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const bytes = new Uint8Array(await (await fetch("/_t/enc/plain.pdf")).arrayBuffer());
const src = await window.pdfjsLib.getDocument({ data: bytes.slice() }).promise, pg0 = await src.getPage(1), vp = pg0.getViewport({ scale: 1 });
const title = (await pg0.getTextContent()).items.find((t) => /SAMPLE PURCHASE/.test(t.str));
const tBase = vp.height - title.transform[5], tX0 = title.transform[4], tX1 = tX0 + title.width;     // pt from the top
const S = 4;
async function savedInk(fmt) {
  const s = document.querySelector("#dl_format"); s.value = fmt; s.dispatchEvent(new Event("change", { bubbles: true }));
  window.__cal2Capture = []; document.querySelector("#dl_go").click();
  const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000); if (!c) return null;
  const b = new Uint8Array(await c.blob.arrayBuffer()), d = await window.pdfjsLib.getDocument({ data: b }).promise, p1 = await d.getPage(1), v = p1.getViewport({ scale: S });
  const cv = document.createElement("canvas"); cv.width = v.width; cv.height = v.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p1.render({ canvasContext: g, viewport: v }).promise;
  // the lowest row with ink between x0..x1 near the title's baseline: the bottom of the capitals
  const bottom = (x0, x1) => { let best = -1; for (let y = Math.round((tBase - 25) * S); y < Math.round((tBase + 25) * S); y++) { const px = g.getImageData(Math.round(x0 * S), y, Math.round((x1 - x0) * S), 1).data; let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 384) n++; if (n > 3) best = y; } return best < 0 ? null : (best + 1) / S; };
  const ink = (x0, x1) => { let a = 1e9, z = -1; for (let y = Math.round((tBase - 15) * S); y < Math.round((tBase + 1) * S); y++) { const px = g.getImageData(Math.round(x0 * S), y, Math.round((x1 - x0) * S), 1).data; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 384) { const x = i / 4; if (x < a) a = x; if (x > z) z = x; } } return z < 0 ? null : (z - a) / S; };
  return { bottom, ink };
}
async function openDoc(tag) { await window.__cal2OpenDocBytes(bytes, "contract-" + tag + ".pdf", "pdf"); location.hash = "#/edit?" + tag + Date.now(); await until(() => document.querySelector("#ed_pages .pg .pgov")); await sleep(700); }
const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov"), R = () => ov().getBoundingClientRect(), k = () => vp.width / R().width;   // pt per screen px
const domBase = (el) => { const td = el.querySelector(".tbtext"), m = document.createElement("span"); m.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; td.appendChild(m); const y = m.getBoundingClientRect().top; m.remove(); return (y - R().top) * k(); };
const domWidth = (el) => { const td = el.querySelector(".tbtext"), cs = getComputedStyle(td), px = parseFloat(cs.fontSize) * k() * S, cv = document.createElement("canvas"); cv.width = Math.ceil(px * 12); cv.height = Math.ceil(px * 2.2); const c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = "#000"; c.font = cs.fontStyle + " " + cs.fontWeight + " " + px + "px " + cs.fontFamily; c.fillText(td.textContent, px, px * 1.5); const d = c.getImageData(0, 0, cv.width, cv.height).data; let a = 1e9, z = -1; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 384) { const x = (i / 4) % cv.width; if (x < a) a = x; if (x > z) z = x; } return (z - a) / S; };
const domWidthInk = (el) => { const td = el.querySelector(".tbtext"), cs = getComputedStyle(td), c = document.createElement("canvas").getContext("2d"); c.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily; const m = c.measureText(td.textContent); return (m.actualBoundingBoxRight + m.actualBoundingBoxLeft) * k(); };
const domWidthOld = (el) => { const td = el.querySelector(".tbtext"), rg = document.createRange(); rg.selectNodeContents(td); const rr = rg.getBoundingClientRect(); return rr.width * k(); };
// text boxes in several fonts, sizes and line spacings, lined up with the title (and one deliberately 3pt off)
const cases = [["Arimo", 12], ["Tinos", 14], ["Cousine", 11], ["Roboto", 13], ["Open Sans", 12], ["Montserrat", 10], ["Great Vibes", 20], ["Arimo", 9, 1.5], ["Arimo", 18, null, 3]];
for (const fmt of ["pdf", "fill"]) for (const cs of cases) {
  await openDoc(fmt + cs[0].replace(/ /g, "") + cs[1]);
  const ids = [];
  let x = tX1 + 40;
  for (const [ff, pt, lh, off] of [cs]) {
    window.__cal2SetDocTool("text"); await sleep(60);
    ov().dispatchEvent(new PointerEvent("pointerdown", { clientX: R().left + x / k(), clientY: R().top + (tBase - 8) / k(), bubbles: true, pointerId: 1, buttons: 1 })); await sleep(350);
    document.execCommand("insertText", false, "HEMI"); await sleep(80); document.activeElement.blur(); await sleep(250);
    const id = window.__cal2Layers().filter((o) => o.tbox).pop().id; ids.push([id, ff, pt, lh, off, x]);
    window.__cal2SetItem(id, { ff, fs: pt / 612, lh: lh || undefined }); await sleep(700);
    window.__cal2Select(id); await sleep(150); [...document.querySelectorAll("#props .pbtn")].find((b) => /Fit box/.test(b.textContent)).click(); await sleep(250); window.__cal2Select(id); await sleep(150); [...document.querySelectorAll("#props .pbtn")].find((b) => /Line up/.test(b.textContent)).click(); await sleep(350);
    x += 75;
  }
  window.__cal2Select(null); await sleep(600);
  const screen = ids.map(([id]) => { const el = document.querySelector(`#ed_pages .ditem[data-id="${id}"]`); const L = window.__cal2Layers().find((o) => o.id === id); return { base: domBase(el) - tBase, w: domWidth(el), x0: L.nx * vp.width, x1: (L.nx + L.nw) * vp.width }; });
  const sv = await savedInk(fmt);
  if (!sv) { ok(false, fmt + ": saved"); continue; }
  const pageBottom = sv.bottom(tX0 + 2, tX0 + 60) - tBase;
  ids.forEach(([id, ff, pt], i) => {
    const s = screen[i], b = sv.bottom(s.x0, s.x1) - tBase, w = sv.ink(Math.max(tX1 + 4, s.x0 - 15), Math.min(608, s.x1 + 15));
    ok(b != null && Math.abs((b - pageBottom) - s.base) <= 0.35, `${fmt} ${ff} ${pt}pt: on screen ${s.base.toFixed(2)}pt off the title's baseline, saved ${(b - pageBottom).toFixed(2)}pt`);
    ok(w != null && Math.abs(w - s.w) <= Math.max(0.6, s.w * 0.02), `${fmt} ${ff} ${pt}pt: ink width on screen ${s.w.toFixed(1)}pt, saved ${w && w.toFixed(1)}pt`);
  });
}
return out.join("\n");
