for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const bytes = new Uint8Array(await (await fetch("/_t/enc/plain.pdf")).arrayBuffer());
await window.__cal2OpenDocBytes(bytes, "contract.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
await until(() => document.querySelector("#ed_pages .pg .pgov")); await sleep(500);
// a black rectangle on page 1, so the picture must carry the edits
window.__cal2SetDocTool("shape:rect"); await sleep(80);
const ov = document.querySelector("#ed_pages .pg[data-page='0'] .pgov"), r = ov.getBoundingClientRect();
ov.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + r.width * 0.6, clientY: r.top + r.height * 0.6, bubbles: true, pointerId: 1, buttons: 1 }));
ov.dispatchEvent(new PointerEvent("pointermove", { clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.75, bubbles: true, pointerId: 1, buttons: 1 }));
ov.dispatchEvent(new PointerEvent("pointerup", { clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.75, bubbles: true, pointerId: 1 })); await sleep(200);
window.__cal2SetDocTool("select");
// the PDF writer now fails to read the document, the way it did on the locked file
const L = window.PDFLib, realLoad = L.PDFDocument.load;
L.PDFDocument.load = async () => { throw new Error("Expected instance of e, but got instance of undefined"); };
const out = [];
for (const fmt of ["pdf", "fill"]) {
  const s = document.querySelector("#dl_format"); s.value = fmt; s.dispatchEvent(new Event("change", { bubbles: true }));
  window.__cal2Capture = []; document.querySelector("#dl_go").click();
  const c = await until(() => (window.__cal2Capture.length && window.__cal2Capture[0]) || (/PDF export failed[^\n]*/.exec(document.body.innerText) || [])[0], 40000);
  if (!c || !c.blob) { out.push(fmt + ": " + (c || "nothing")); continue; }
  const b = new Uint8Array(await c.blob.arrayBuffer()), d = await window.pdfjsLib.getDocument({ data: b.slice() }).promise, pg = await d.getPage(1);
  const txt = (await pg.getTextContent()).items.map((t) => t.str).join(" "), vp = pg.getViewport({ scale: 1 }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
  const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await pg.render({ canvasContext: g, viewport: vp }).promise;
  const px = g.getImageData(Math.round(cv.width * 0.6), Math.round(cv.height * 0.6), Math.round(cv.width * 0.25), 2).data; let ink = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 500) ink++;
  out.push(`${fmt}: ${c.name}, ${d.numPages} pages, words ${/fixtures and articles of personal property/.test(txt) && /JANE SAMPLE/.test(txt) ? "selectable" : "MISSING " + txt.slice(0, 60)}, rectangle ${ink > 10 ? "drawn" : "MISSING"}, toast: ${(/Saved [^\n]*pictures[^\n]*/.exec(document.body.innerText) || ["none"])[0].slice(0, 140)}`);
  await sleep(400);
}
L.PDFDocument.load = realLoad;
return out.join("\n");
