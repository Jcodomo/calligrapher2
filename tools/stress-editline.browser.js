// Edit Text keeps the line: three lines of a PDF changed in place sit on their original baselines on screen and in
// the saved PDF and Editable PDF. Needs web/_t/enc/plain.pdf. Run as an async function body in the app page.
// Edit Text: a line of the PDF changed in place must keep the original line's baseline, on screen and in the saved file
// Edit Text: a line of the PDF changed in place must keep the original line's baseline, on screen and in the saved file
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const $$ = (s) => [...document.querySelectorAll(s)];
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const file = window.__FILE || "/_t/enc/plain.pdf";
const bytes = new Uint8Array(await (await fetch(file)).arrayBuffer());
const src = await window.pdfjsLib.getDocument({ data: bytes.slice() }).promise, pg0 = await src.getPage(1), vp = pg0.getViewport({ scale: 1 });
const items = (await pg0.getTextContent()).items.filter((t) => t.str.trim());
const S = 4;
for (const fmt of ["pdf", "fill"]) {
  await window.__cal2OpenDocBytes(bytes, "edit-" + fmt + ".pdf", "pdf"); location.hash = "#/edit/edittext?" + fmt + Date.now();
  const blocks = await until(() => { const b = $$("#ed_pages .pg[data-page='0'] .tblock"); return b.length >= 3 && b; }, 15000);
  if (!blocks) { ok(false, "lines ready"); continue; }
  await sleep(400);
  const R = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov").getBoundingClientRect(), k = () => vp.width / R().width;
  const res = [];
  for (const n of [0, 1, 2]) {
    const bl = $$("#ed_pages .pg[data-page='0'] .tblock").sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
    if (!bl) break;
    const br = bl.getBoundingClientRect();
    bl.dispatchEvent(new PointerEvent("pointerdown", { clientX: br.left + br.width / 2, clientY: br.top + br.height / 2, bubbles: true, pointerId: 1, buttons: 1 }));
    bl.dispatchEvent(new PointerEvent("pointerup", { clientX: br.left + br.width / 2, clientY: br.top + br.height / 2, bubbles: true, pointerId: 1 }));
    const td = await until(() => document.querySelector("#ed_pages .ditem.tbox.sel .tbtext[contenteditable=true]"), 5000); if (!td) { ok(false, "line opens"); break; }
    const cy = (br.top + br.height / 2 - R().top) * k(), line = items.slice().sort((a, b) => Math.abs(vp.height - a.transform[5] - cy) - Math.abs(vp.height - b.transform[5] - cy))[0];
    await sleep(350); const tdA = document.querySelector("#ed_pages .ditem.tbox.sel .tbtext[contenteditable=true]") || td; tdA.focus(); const sel = getSelection(), rg = document.createRange(); rg.selectNodeContents(tdA); sel.removeAllRanges(); sel.addRange(rg);
    document.execCommand("insertText", false, "JANE SAMPLE MERIDIAN " + n); await sleep(120);
    await sleep(200); const td2 = document.querySelector("#ed_pages .ditem.tbox.sel .tbtext") || td; ok(/MERIDIAN/.test(td2.textContent), fmt + " line " + (n + 1) + " takes the new words");   // the page may have been drawn again
    const m = document.createElement("span"); m.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; td2.appendChild(m);
    const scr = (m.getBoundingClientRect().top - R().top) * k(); m.remove();
    (td2.isConnected ? td2 : td).blur(); await sleep(400);
    res.push({ n, base: vp.height - line.transform[5], x0: line.transform[4], scr, fs: Math.hypot(line.transform[2], line.transform[3]) });
  }
  // the saved file
  const s = document.querySelector("#dl_format"); s.value = fmt; s.dispatchEvent(new Event("change", { bubbles: true }));
  window.__cal2Capture = []; document.querySelector("#dl_go").click();
  const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000); if (!c) { ok(false, fmt + " saved"); continue; }
  const b = new Uint8Array(await c.blob.arrayBuffer()), d = await window.pdfjsLib.getDocument({ data: b }).promise, p1 = await d.getPage(1), v = p1.getViewport({ scale: S });
  const cv = document.createElement("canvas"); cv.width = v.width; cv.height = v.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p1.render({ canvasContext: g, viewport: v }).promise;
  // bottom of "JANE SAMPLE ME" (capitals, no descenders) of each edited line
  for (const r of res) {
    let best = -1; const x0 = Math.round(r.x0 * S), w = Math.round(r.fs * 6 * S);
    for (let y = Math.round((r.base - r.fs) * S); y < Math.round((r.base + r.fs * 0.6) * S); y++) { const px = g.getImageData(x0, y, w, 1).data; let cnt = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 384) cnt++; if (cnt > 3) best = y; }
    const saved = (best + 1) / S;
    ok(Math.abs(r.scr - r.base) <= 0.35, `${fmt} line ${r.n + 1} (${r.fs.toFixed(1)}pt): on screen the edited words sit ${(r.scr - r.base).toFixed(2)}pt from the original baseline`);
    ok(Math.abs(saved - r.base) <= 0.4, `${fmt} line ${r.n + 1}: saved ${(saved - r.base).toFixed(2)}pt from the original baseline (screen ${(r.scr - r.base).toFixed(2)})`);
  }
}
return out.join("\n");
