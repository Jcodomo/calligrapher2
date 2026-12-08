// Official signature / Official date: your own Quickhand signature fonts and the Date Stamp Serif date stamp load, the name is
// typed and remembered, styles switch, Line up works, and the saved PDF / Editable PDF match the screen. Sample data only.
// Needs web/_t/enc/plain.pdf (tools/locked-pdfs/make-base.browser.js). Run as an async function body in the app page.
// Official signature / Official date: your Quickhand signature fonts and Date Stamp Serif for dates. Sample data only.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const bytes = new Uint8Array(await (await fetch("/_t/enc/plain.pdf")).arrayBuffer());
const src = await window.pdfjsLib.getDocument({ data: bytes.slice() }).promise, pg0 = await src.getPage(1), vp = pg0.getViewport({ scale: 1 });
const lineItem = (await pg0.getTextContent()).items.find((t) => /counters, mantels/.test(t.str));
const lBase = vp.height - lineItem.transform[5], lX1 = lineItem.transform[4] + lineItem.width;
for (const fmt of ["pdf", "fill"]) {
  try { localStorage.removeItem("cal2_td"); } catch (_) {}
  await window.__cal2OpenDocBytes(bytes, "official-" + fmt + ".pdf", "pdf"); location.hash = "#/edit?" + fmt + Date.now();
  await until(() => document.querySelector("#ed_pages .pg .pgov")); await sleep(600);
  const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov"), R = () => ov().getBoundingClientRect(), k = () => vp.width / R().width;
  const btn = document.querySelector('[data-tool="osig"]'), dbtn = document.querySelector('[data-tool="odate"]');
  ok(btn && dbtn, `${fmt}: Official signature and Official date buttons are in the toolbar`);
  // the signature, beside the last line of text
  window.__cal2SetDocTool("osig"); await sleep(80);
  ov().dispatchEvent(new PointerEvent("pointerdown", { clientX: R().left + (lX1 + 60) / k(), clientY: R().top + (lBase - 6) / k(), bubbles: true, pointerId: 1, buttons: 1 }));
  const td = await until(() => document.querySelector("#ed_pages .ditem.tbox .tbtext[contenteditable=true]") || [...document.querySelectorAll("#ed_pages .ditem.tbox .tbtext")].find((t) => t.textContent === "Jane Sample"), 6000);
  if (td && td.isContentEditable) {
    ok(getSelection().toString() === "Your Name", `${fmt}: first time: the placeholder name is selected, ready to type over (${JSON.stringify(getSelection().toString())})`);
    document.execCommand("insertText", false, "Jane Sample"); await sleep(150);
    (document.querySelector("#ed_pages .ditem.tbox .tbtext[contenteditable=true]") || td).blur(); await sleep(500);
  } else ok(!!td, `${fmt}: the name typed before (Jane Sample) is filled in straight away`);
  await sleep(600);
  const sig = window.__cal2Layers().filter((o) => o.tbox).pop(), sel = () => document.querySelector(`#ed_pages .ditem[data-id="${sig.id}"]`);
  const fam = getComputedStyle(sel().querySelector(".tbtext")).fontFamily;
  ok(/Quickhand Cursive/.test(fam) && document.fonts.check('20px "Quickhand Cursive"', "Jane"), `${fmt}: the name is in Quickhand Cursive, and the font file loaded (${fam.slice(0, 40)})`);
  ok(sel().querySelector(".tbtext").textContent === "Jane Sample", `${fmt}: the typed name is kept`);
  const tdS = sel().querySelector(".tbtext");
  ok(tdS.scrollWidth <= sel().offsetWidth + 1 && sel().offsetWidth < tdS.scrollWidth + 12, `${fmt}: the box fits tight around the name (${sel().offsetWidth}px for ${tdS.scrollWidth}px of text)`);
  // style picker
  window.__cal2Select(sig.id); await sleep(200);
  const styleSel = [...document.querySelectorAll("#props select")].find((s) => [...s.options].some((o) => o.value === "Quickhand Bold"));
  ok(!!styleSel && styleSel.options.length === 8, `${fmt}: 8 signature styles to pick from`);
  if (styleSel) { styleSel.value = "Quickhand Bold"; styleSel.dispatchEvent(new Event("change", { bubbles: true })); await sleep(900); }
  ok(/Quickhand Bold/.test(getComputedStyle(sel().querySelector(".tbtext")).fontFamily) && document.fonts.check('20px "Quickhand Bold"', "Jane"), `${fmt}: switched to Quickhand Bold, font loaded`);
  if (styleSel) { const s2 = [...document.querySelectorAll("#props select")].find((s) => [...s.options].some((o) => o.value === "Quickhand Bold")); s2.value = "Quickhand Cursive"; s2.dispatchEvent(new Event("change", { bubbles: true })); await sleep(700); }
  // line it up with the page's line
  window.__cal2Select(sig.id); await sleep(150);
  [...document.querySelectorAll("#props .pbtn")].find((b) => /Line up/.test(b.textContent)).click(); await sleep(400);
  const mk = () => { const m = document.createElement("span"); m.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; return m; };
  const m1 = mk(); sel().querySelector(".tbtext").appendChild(m1); const sigBase = (m1.getBoundingClientRect().top - R().top) * k(); m1.remove();
  ok(Math.abs(sigBase - lBase) < 0.4, `${fmt}: Line up puts the signature on the text's baseline (${(sigBase - lBase).toFixed(2)}pt)`);
  // a second signature remembers the name
  window.__cal2SetDocTool("osig"); await sleep(80);
  ov().dispatchEvent(new PointerEvent("pointerdown", { clientX: R().left + 380 / k(), clientY: R().top + 420 / k(), bubbles: true, pointerId: 1, buttons: 1 })); await sleep(1200);
  const sig2 = window.__cal2Layers().filter((o) => o.tbox).pop(), s2el = document.querySelector(`#ed_pages .ditem[data-id="${sig2.id}"] .tbtext`);
  ok(sig2.id !== sig.id && s2el && s2el.textContent === "Jane Sample", `${fmt}: the next Official signature already has the name (${s2el && s2el.textContent})`);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); await sleep(200);
  // the date, under the signature
  window.__cal2SetDocTool("odate"); await sleep(80);
  ov().dispatchEvent(new PointerEvent("pointerdown", { clientX: R().left + 380 / k(), clientY: R().top + 470 / k(), bubbles: true, pointerId: 1, buttons: 1 })); await sleep(900);
  const dt = window.__cal2Layers().filter((o) => o.type === "text" && !o.tbox).pop(), dEl = document.querySelector(`#ed_pages .ditem[data-id="${dt.id}"] .dtext`);
  const dfam = dEl && getComputedStyle(dEl).fontFamily;
  ok(dEl && /Date Stamp Serif/.test(dfam) && document.fonts.check('20px "Date Stamp Serif"', "0123"), `${fmt}: the date is in Date Stamp Serif, font loaded (${dEl && dEl.textContent})`);
  ok(dEl && /^\d\d\/\d\d\/\d{4} \| \d{1,2}:\d\d [AP]M \w+$/.test(dEl.textContent), `${fmt}: date and time read like 12/02/2026 | 3:05 PM EST`);
  // the date's baseline and left edge on screen
  const dTxt = dEl.textContent, wrap = document.createElement("span"); wrap.textContent = dTxt; const m2 = mk(); wrap.appendChild(m2); dEl.textContent = ""; dEl.appendChild(wrap); const dBase = (m2.getBoundingClientRect().top - R().top) * k(); dEl.textContent = dTxt;
  const rg = document.createRange(); rg.selectNodeContents(dEl); const dRect = rg.getBoundingClientRect(), dX0 = (dRect.left - R().left) * k(), dX1 = (dRect.right - R().left) * k();
  window.__cal2Select(null); await sleep(300);
  // saved
  const s = document.querySelector("#dl_format"); s.value = fmt; s.dispatchEvent(new Event("change", { bubbles: true }));
  window.__cal2Capture = []; document.querySelector("#dl_go").click();
  const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000); if (!c) { ok(false, fmt + ": saved"); continue; }
  const b = new Uint8Array(await c.blob.arrayBuffer()), d = await window.pdfjsLib.getDocument({ data: b }).promise, p1 = await d.getPage(1), S = 4, v = p1.getViewport({ scale: S });
  const cv = document.createElement("canvas"); cv.width = v.width; cv.height = v.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p1.render({ canvasContext: g, viewport: v }).promise;
  const rows = (x0, x1, y0, y1) => { const r = []; for (let y = Math.round(y0 * S); y < Math.round(y1 * S); y++) { const px = g.getImageData(Math.round(x0 * S), y, Math.round((x1 - x0) * S), 1).data; let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 450) n++; r.push(n); } return r; };
  // signature: ink where the screen shows it
  const sL = window.__cal2Layers().find((o) => o.id === sig.id), sx0 = sL.nx * vp.width, sx1 = (sL.nx + sL.nw) * vp.width;
  const sInk = rows(sx0, sx1, lBase - 20, lBase + 8).reduce((a, n) => a + n, 0);
  ok(sInk > 200, `${fmt}: the signature is in the saved file where it was placed (${sInk} ink pixels)`);
  // date: the digits' bottom (no descenders in 0-9, "/", "|" aside) lands on the screen's baseline
  const dr = rows(dX0, dX0 + (dX1 - dX0) * 0.075, dBase - 14, dBase + 6); let last = -1; dr.forEach((n, i) => { if (n > 2) last = i; });
  const savedB = (Math.round((dBase - 14) * S) + last + 1) / S;
  const tIt = (await pg0.getTextContent()).items.find((t) => /SAMPLE PURCHASE/.test(t.str)), tB = vp.height - tIt.transform[5], tr = rows(tIt.transform[4] + 1, tIt.transform[4] + 40, tB - 14, tB + 6); let tl = -1; tr.forEach((n, i) => { if (n > 2) tl = i; }); const bias = (Math.round((tB - 14) * S) + tl + 1) / S - tB;
  const fsPt = parseFloat(getComputedStyle(document.querySelector(`#ed_pages .ditem[data-id="${dt.id}"] .dtext`)).fontSize) * k(), cx = document.createElement("canvas").getContext("2d"); cx.font = "100px 'Date Stamp Serif'"; const over = cx.measureText(dTxt.slice(0, 2)).actualBoundingBoxDescent / 100 * fsPt;
  ok(last >= 0 && Math.abs(savedB - dBase - over - bias) <= 0.3, `${fmt}: the saved date sits on the line the screen shows (digits reach ${(savedB - dBase).toFixed(2)}pt below it; the font's own digits dip ${over.toFixed(2)}pt; the same measurement on the PDF's own capitals reads ${bias.toFixed(2)}pt)`);
  const dInk = rows(dX0 - 2, dX1 + 30, dBase - 14, dBase + 4), cols = (() => { let a = 1e9, z = -1; for (let y = Math.round((dBase - 12) * S); y < Math.round((dBase + 3) * S); y++) { const px = g.getImageData(Math.round((dX0 - 2) * S), y, Math.round((dX1 - dX0 + 32) * S), 1).data; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 450) { const x = i / 4; if (x < a) a = x; if (x > z) z = x; } } return (z - a) / S; })();
  ok(Math.abs(cols - (dX1 - dX0)) < Math.max(2, (dX1 - dX0) * 0.06), `${fmt}: the saved date is as wide as on screen (${cols.toFixed(1)} vs ${(dX1 - dX0).toFixed(1)}pt), so it is in the same font`);
}
return out.join("\n");
