// Date stamp: Date and Official date draw in Date Stamp Serif (C059, a Century Schoolbook design) spaced 0.07 em, the
// Official date in #111 ink; the box hugs the text; "Show the time" switches to the date alone (11/25/2026) for every
// date on the document and for new ones; the saved PDF has the same spacing as the screen; tick marks and text fields
// are back in Sans; Century Schoolbook text in PDFs is matched to the same font. Sample data only.
// Needs web/_t/enc/plain.pdf (tools/locked-pdfs/make-base.browser.js). Run as an async function body in the app page.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const bytes = new Uint8Array(await (await fetch("/_t/enc/plain.pdf")).arrayBuffer());
const src = await window.pdfjsLib.getDocument({ data: bytes.slice() }).promise, pg0 = await src.getPage(1), vp = pg0.getViewport({ scale: 1 });
try { localStorage.removeItem("cal2_td"); } catch (_) {}
await window.__cal2OpenDocBytes(bytes, "datestamp.pdf", "pdf"); location.hash = "#/edit?ds" + Date.now();
await until(() => document.querySelector("#ed_pages .pg .pgov")); await sleep(600);
const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov"), R = () => ov().getBoundingClientRect(), k = () => vp.width / R().width;
const place = async (tool, xPt, yPt) => {
  window.__cal2SetDocTool(tool); await sleep(80);
  ov().dispatchEvent(new PointerEvent("pointerdown", { clientX: R().left + xPt / k(), clientY: R().top + yPt / k(), bubbles: true, pointerId: 1, buttons: 1 }));
  await sleep(700);
  return window.__cal2Layers().pop();
};
const elOf = (o) => document.querySelector(`#ed_pages .ditem[data-id="${o.id}"]`);
const textBox = (o) => { const t = elOf(o).querySelector(".dtext"), rg = document.createRange(); rg.selectNodeContents(t); return { t, cs: getComputedStyle(t), r: rg.getBoundingClientRect(), box: elOf(o).getBoundingClientRect() }; };
const STAMP = /^\d\d\/\d\d\/\d{4} \| \d{1,2}:\d\d [AP]M \w+$/, DATE_ONLY = /^\d\d\/\d\d\/\d{4}$/;

// the plain Date tool
const d1 = await place("date", 330, 300), a = textBox(d1);
ok(/Date Stamp Serif/.test(a.cs.fontFamily) && document.fonts.check('20px "Date Stamp Serif"', "0123/"), `Date: drawn in Date Stamp Serif, font file loaded (${a.cs.fontFamily.slice(0, 40)})`);
const lsEm = parseFloat(a.cs.letterSpacing) / parseFloat(a.cs.fontSize);
ok(Math.abs(lsEm - 0.07) < 0.002, `Date: letters spaced 0.07 em, as the kit says (${lsEm.toFixed(3)} em)`);
ok(STAMP.test(a.t.textContent), `Date: date and time, as before (${a.t.textContent})`);
ok(a.r.width <= a.box.width + 1 && a.box.width - a.r.width < parseFloat(a.cs.fontSize) * 0.25 + 2, `Date: the box hugs the text (${a.box.width.toFixed(1)}px box for ${a.r.width.toFixed(1)}px of text)`);
ok([...document.fonts].some((f) => f.family.replace(/["']/g, "") === "Date Stamp Serif" && String(f.weight) === "700" && f.status === "loaded"), "the bold file is loaded as the family's bold (weight 700)");

// the Official date: same face, #111 ink
const d2 = await place("odate", 330, 360), b = textBox(d2);
ok(/Date Stamp Serif/.test(b.cs.fontFamily) && Math.abs(parseFloat(b.cs.letterSpacing) / parseFloat(b.cs.fontSize) - 0.07) < 0.002, `Official date: Date Stamp Serif, spaced 0.07 em`);
ok(b.cs.color === "rgb(17, 17, 17)", `Official date: #111 ink (${b.cs.color})`);
ok(STAMP.test(b.t.textContent), `Official date: date and time (${b.t.textContent})`);

// Show the time -> the date alone, for every date on the document, and for new dates
window.__cal2Select(d2.id); await sleep(300);
const fontSel = [...document.querySelectorAll("#props select")].find((s) => [...s.options].some((o) => o.text === "Date stamp serif"));
ok(fontSel && [...fontSel.options].some((o) => o.text === "Stamp Modern (dates)") && fontSel.selectedOptions[0].text === "Date stamp serif", `the font list has Date stamp serif (picked) and still Stamp Modern for older dates`);
const timeBtn = [...document.querySelectorAll("#props .pbtn")].find((x) => /Show the time/.test(x.textContent));
ok(timeBtn && /☑/.test(timeBtn.textContent) && !!document.querySelector("#props .timebox"), "Show the time is on, with the time box beside the date");
const wBefore = elOf(d2).getBoundingClientRect().width;
timeBtn.click(); await sleep(500);
const b2 = textBox(d2), a2 = textBox(d1);
ok(DATE_ONLY.test(b2.t.textContent), `Show the time off: the date alone (${b2.t.textContent})`);
ok(b2.box.width < wBefore * 0.6 && b2.r.width <= b2.box.width + 1 && b2.box.width - b2.r.width < parseFloat(b2.cs.fontSize) * 0.25 + 2, `the box shrinks to the date (${wBefore.toFixed(0)} -> ${b2.box.width.toFixed(0)}px)`);
ok(!document.querySelector("#props .timebox") && /☐/.test([...document.querySelectorAll("#props .pbtn")].find((x) => /Show the time/.test(x.textContent)).textContent), "the time and time zone boxes are hidden");
ok(DATE_ONLY.test(a2.t.textContent), `with "Every date the same", the other date shows the date alone too (${a2.t.textContent})`);
const d3 = await place("date", 330, 420), c3 = textBox(d3);
ok(DATE_ONLY.test(c3.t.textContent), `a new date follows: the date alone (${c3.t.textContent})`);
window.__cal2Select(d2.id); await sleep(250);

// the Official date (date alone) in the saved file: same place, same width (the spacing is drawn too)
const mk = () => { const m = document.createElement("span"); m.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; return m; };
const dEl = elOf(d2).querySelector(".dtext"), dTxt = dEl.textContent, wrap = document.createElement("span"); wrap.textContent = dTxt; const m2 = mk(); wrap.appendChild(m2); dEl.textContent = ""; dEl.appendChild(wrap);
const dBase = (m2.getBoundingClientRect().top - R().top) * k(); dEl.textContent = dTxt;
const rg = document.createRange(); rg.selectNodeContents(dEl); const dr = rg.getBoundingClientRect(), dX0 = (dr.left - R().left) * k();
const fsPt = parseFloat(getComputedStyle(dEl).fontSize) * k(), cx = document.createElement("canvas").getContext("2d");
cx.font = "100px 'Date Stamp Serif'"; const m0 = cx.measureText(dTxt), inkPlain = (m0.actualBoundingBoxRight + m0.actualBoundingBoxLeft) / 100 * fsPt;
const inkScreen = inkPlain + 0.07 * fsPt * (dTxt.length - 1);   // first to last glyph: the plain ink plus the spacing between them
window.__cal2Select(null); await sleep(300);
const fmtSel = document.querySelector("#dl_format"); fmtSel.value = "pdf"; fmtSel.dispatchEvent(new Event("change", { bubbles: true }));
window.__cal2Capture = []; document.querySelector("#dl_go").click();
const cap = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000);
if (!cap) ok(false, "saved");
else {
  const sb = new Uint8Array(await cap.blob.arrayBuffer()), sd = await window.pdfjsLib.getDocument({ data: sb }).promise, p1 = await sd.getPage(1), S = 4, v = p1.getViewport({ scale: S });
  const cv = document.createElement("canvas"); cv.width = v.width; cv.height = v.height; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p1.render({ canvasContext: g, viewport: v }).promise;
  let x0 = 1e9, x1 = -1, y1 = -1;
  for (let y = Math.round((dBase - fsPt) * S); y < Math.round((dBase + fsPt * 0.4) * S); y++) {
    const px = g.getImageData(Math.round((dX0 - 4) * S), y, Math.round((inkScreen + 30) * S), 1).data;
    for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 300) { const x = i / 4; if (x < x0) x0 = x; if (x > x1) x1 = x; y1 = y; }
  }
  const inkSaved = (x1 - x0) / S, tol = Math.max(1.5, inkScreen * 0.03);
  ok(x1 > 0 && Math.abs(inkSaved - inkScreen) < tol && Math.abs(inkSaved - inkPlain) > tol, `saved: the date is ${inkSaved.toFixed(1)}pt wide, as on screen (${inkScreen.toFixed(1)}pt with the spacing; ${inkPlain.toFixed(1)}pt without it)`);
  const expL = dX0 - m0.actualBoundingBoxLeft / 100 * fsPt, savedL = dX0 - 4 + x0 / S;
  ok(x1 > 0 && Math.abs(savedL - expL) < 1.5, `saved: it starts where the screen shows it (${(savedL - expL).toFixed(2)}pt off)`);
}

// tick marks and fillable text fields: Sans again (since 2 Dec they had been drawn in a Quickhand handwriting font)
const t1 = await place("check", 120, 640);
ok(/system-ui|Arial/.test(getComputedStyle(elOf(t1).querySelector(".dtext")).fontFamily), `Tick: Sans (${getComputedStyle(elOf(t1).querySelector(".dtext")).fontFamily.slice(0, 30)})`);
window.__cal2SetDocTool("select"); await sleep(100);
const f1 = await place("field:text", 300, 700), fEl = elOf(f1).querySelector(".dtext");
ok(fEl && /system-ui|Arial/.test(getComputedStyle(fEl).fontFamily), `Text field: Sans (${fEl && getComputedStyle(fEl).fontFamily.slice(0, 30)})`);
window.__cal2SetDocTool("select"); await sleep(100);

// Century Schoolbook text in a PDF is matched to the same face
const F = await import(new URL("./fonts.js?v=6", location.href).href);
const fams = ["ABCDEF+CenturySchoolbook-Roman", "NewCenturySchlbk-Bold", "C059-Italic"].map((n) => F.matchPdfFont(n, { serif: true }).family);
ok(fams.every((f) => f === "Date Stamp Serif"), `Century Schoolbook in PDFs -> Date Stamp Serif (${fams.join(", ")})`);
return out.join("\n");
