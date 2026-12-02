// Layers and tight text boxes: layer order (forward / backward / Ctrl+] [), a background box behind an object,
// Fit box (auto fit, also double-click a resize dot), boxes down to 3px and shorter than their text, dragging a text box
// by its frame, and saving (flat and editable) with a shape under text.
// Needs web/_t/enc/plain.pdf (tools/locked-pdfs/make-base.browser.js). Run as an async function body in the app page.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const bytes = new Uint8Array(await (await fetch("/_t/enc/plain.pdf")).arrayBuffer());
await window.__cal2OpenDocBytes(bytes, "contract.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
await until(() => document.querySelector("#ed_pages .pg .pgov")); await sleep(500);
const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov");
const at = (fx, fy) => { const r = ov().getBoundingClientRect(); return { clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, bubbles: true, pointerId: 1, buttons: 1 }; };
const drag = (el, a, b) => { el.dispatchEvent(new PointerEvent("pointerdown", a)); el.dispatchEvent(new PointerEvent("pointermove", b)); el.dispatchEvent(new PointerEvent("pointerup", b)); };
// a rectangle, then a text box on top of it
window.__cal2SetDocTool("shape:rect"); await sleep(80);
drag(ov(), at(0.3, 0.5), at(0.6, 0.6)); await sleep(150);
window.__cal2SetDocTool("text"); await sleep(80);
ov().dispatchEvent(new PointerEvent("pointerdown", at(0.35, 0.52))); await sleep(400);
document.execCommand("insertText", false, "Layer test words"); await sleep(100);
document.activeElement.blur(); await sleep(300);
let L = window.__cal2Layers(); const shape = L.find((o) => o.type === "shape"), text = L.find((o) => o.tbox);
ok(shape && text && L.indexOf(shape) < L.indexOf(text), "text box drawn above the rectangle it was put on");
const tel = () => document.querySelector(`#ed_pages .ditem[data-id="${text.id}"]`);
const fsPx = parseFloat(tel().querySelector(".tbtext").style.fontSize), hBox = tel().offsetHeight;
ok(hBox < fsPx * 1.45, `new text box is one tight line tall (${hBox}px for ${fsPx.toFixed(1)}px text)`);
// tight fit
window.__cal2Select(text.id); await sleep(150);
const btn = (t) => [...document.querySelectorAll("#props .pbtn")].find((b) => b.title.startsWith(t));
const w0 = tel().offsetWidth; btn("Auto fit").click(); await sleep(200);
const td = tel().querySelector(".tbtext");
ok(tel().offsetWidth < w0 && td.scrollWidth <= tel().offsetWidth + 1 && td.scrollHeight <= tel().offsetHeight + 1, `Tight shrinks the box to its words (${w0} -> ${tel().offsetWidth}px), text still fits`);
// send backward: text goes under the rectangle
window.__cal2Select(text.id); await sleep(100); btn("Send backward").click(); await sleep(150);
L = window.__cal2Layers(); ok(L.findIndex((o) => o.id === text.id) < L.findIndex((o) => o.id === shape.id), "Send backward puts the text under the rectangle");
// keyboard: Ctrl+] brings it back up
window.__cal2Select(text.id); await sleep(100);
document.dispatchEvent(new KeyboardEvent("keydown", { key: "]", ctrlKey: true, bubbles: true })); window.dispatchEvent(new KeyboardEvent("keydown", { key: "]", ctrlKey: true, bubbles: true })); await sleep(150);
L = window.__cal2Layers(); ok(L.findIndex((o) => o.id === text.id) > L.findIndex((o) => o.id === shape.id), "Ctrl+] brings it forward again");
// background box behind the text
window.__cal2Select(text.id); await sleep(100); btn("Add a background box").click(); await sleep(150);
L = window.__cal2Layers(); const bi = L.findIndex((o) => o.type === "white"), ti = L.findIndex((o) => o.id === text.id);
ok(bi >= 0 && bi === ti - 1, "background box sits right behind the text");
const be = document.querySelector(`#ed_pages .ditem[data-id="${L[bi].id}"]`), te = tel();
ok(be.offsetLeft < te.offsetLeft && be.offsetTop < te.offsetTop && be.offsetLeft + be.offsetWidth > te.offsetLeft + te.offsetWidth && be.offsetTop + be.offsetHeight > te.offsetTop + te.offsetHeight, "background box covers the text box with a small margin");
// resize the background box down to a few pixels
window.__cal2Select(L[bi].id); await sleep(100);
const se = document.querySelector(`#ed_pages .ditem[data-id="${L[bi].id}"] .dhandle.se`), r0 = se.getBoundingClientRect();
se.dispatchEvent(new PointerEvent("pointerdown", { clientX: r0.left + 4, clientY: r0.top + 4, bubbles: true, pointerId: 2, buttons: 1 }));
const bel = document.querySelector(`#ed_pages .ditem[data-id="${L[bi].id}"]`);
bel.dispatchEvent(new PointerEvent("pointermove", { clientX: r0.left - 2000, clientY: r0.top - 2000, bubbles: true, pointerId: 2, buttons: 1 }));
bel.dispatchEvent(new PointerEvent("pointerup", { clientX: r0.left - 2000, clientY: r0.top - 2000, bubbles: true, pointerId: 2 })); await sleep(200);
const sm = document.querySelector(`#ed_pages .ditem[data-id="${L[bi].id}"]`);
ok(sm.offsetWidth <= 4 && sm.offsetHeight <= 4, `a box can be made as small as ${sm.offsetWidth}x${sm.offsetHeight}px`);
ok(sm.classList.contains("small") && sm.classList.contains("noside"), "a tiny box shows small corner dots only");
// a text box can be made narrow and short (down to its text)
window.__cal2Select(text.id); await sleep(100);
const ts = tel().querySelector(".dhandle.e"), q = ts.getBoundingClientRect(), tw0 = tel().offsetWidth;
ts.dispatchEvent(new PointerEvent("pointerdown", { clientX: q.left + 4, clientY: q.top + 4, bubbles: true, pointerId: 3, buttons: 1 }));
tel().dispatchEvent(new PointerEvent("pointermove", { clientX: q.left - tw0 + 6, clientY: q.top + 4, bubbles: true, pointerId: 3, buttons: 1 }));
tel().dispatchEvent(new PointerEvent("pointerup", { clientX: q.left - tw0 + 6, clientY: q.top + 4, bubbles: true, pointerId: 3 })); await sleep(250);
ok(tel().offsetWidth <= 8, `a text box can be squeezed to ${tel().offsetWidth}px wide`);
// shrink a text box's height well below its text: it keeps that size (no snapping back), then Fit box restores it
window.__cal2Select(text.id); await sleep(100); btn("Auto fit").click(); await sleep(200);
const fitH = tel().offsetHeight, fitW = tel().offsetWidth;
{ const hs = tel().querySelector(".dhandle.se") || tel().querySelector(".dhandle.s"), p = hs.getBoundingClientRect();
  hs.dispatchEvent(new PointerEvent("pointerdown", { clientX: p.left + 3, clientY: p.top + 3, bubbles: true, pointerId: 5, buttons: 1 }));
  tel().dispatchEvent(new PointerEvent("pointermove", { clientX: p.left + 3, clientY: p.top + 3 - fitH + 4, bubbles: true, pointerId: 5, buttons: 1 }));
  tel().dispatchEvent(new PointerEvent("pointerup", { clientX: p.left + 3, clientY: p.top + 3 - fitH + 4, bubbles: true, pointerId: 5 })); await sleep(300); }
ok(tel().offsetHeight <= 6, `a text box can be made shorter than its text (${fitH} -> ${tel().offsetHeight}px) and stays that way`);
window.__cal2Select(null); await sleep(150); window.__cal2Select(text.id); await sleep(200);
ok(tel().offsetHeight <= 6, "it keeps its small size after the page is drawn again");
btn("Auto fit").click(); await sleep(200);
ok(Math.abs(tel().offsetHeight - fitH) <= 1 && Math.abs(tel().offsetWidth - fitW) <= 1, `Fit box puts it back tight around its text (${tel().offsetWidth}x${tel().offsetHeight})`);
// double-click a resize dot: same auto fit
{ const hs = tel().querySelector(".dhandle.se"), p = hs.getBoundingClientRect();
  hs.dispatchEvent(new PointerEvent("pointerdown", { clientX: p.left + 3, clientY: p.top + 3, bubbles: true, pointerId: 6, buttons: 1 }));
  tel().dispatchEvent(new PointerEvent("pointermove", { clientX: p.left + 120, clientY: p.top + 80, bubbles: true, pointerId: 6, buttons: 1 }));
  tel().dispatchEvent(new PointerEvent("pointerup", { clientX: p.left + 120, clientY: p.top + 80, bubbles: true, pointerId: 6 })); await sleep(250); }
const big = tel().offsetWidth; tel().querySelector(".dhandle.se").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); await sleep(200);
ok(big > fitW + 50 && Math.abs(tel().offsetWidth - fitW) <= 1, `double-clicking a resize dot auto fits (${big} -> ${tel().offsetWidth}px)`);
// frame drag moves a text box while typing in it
window.__cal2Select(text.id); await sleep(100); btn("Auto fit").click(); await sleep(200);
const el2 = tel(); const x0 = el2.offsetLeft; const rr = el2.getBoundingClientRect();
const hit = document.elementFromPoint(rr.left + rr.width / 2, rr.top - 3);
ok(hit === el2, "the band just outside a selected text box grabs the box (" + (hit && hit.className) + ")");
el2.dispatchEvent(new PointerEvent("pointerdown", { clientX: rr.left + rr.width / 2, clientY: rr.top - 3, bubbles: true, pointerId: 4, buttons: 1 }));
el2.dispatchEvent(new PointerEvent("pointermove", { clientX: rr.left + rr.width / 2 + 60, clientY: rr.top - 3, bubbles: true, pointerId: 4, buttons: 1, altKey: true }));
el2.dispatchEvent(new PointerEvent("pointerup", { clientX: rr.left + rr.width / 2 + 60, clientY: rr.top - 3, bubbles: true, pointerId: 4 })); await sleep(250);
ok(Math.abs(tel().offsetLeft - x0 - 60) < 3, `dragging the frame moves it (${tel().offsetLeft - x0}px)`);
// save: flat PDF and editable PDF, the rectangle under the text must not hide it
window.__cal2Select(null); await sleep(100);
for (const fmt of ["pdf", "fill"]) {
  const s = document.querySelector("#dl_format"); s.value = fmt; s.dispatchEvent(new Event("change", { bubbles: true }));
  window.__cal2Capture = []; document.querySelector("#dl_go").click();
  const c = await until(() => window.__cal2Capture.length && window.__cal2Capture[0], 40000);
  if (!c) { ok(false, fmt + " saved"); continue; }
  const b = new Uint8Array(await c.blob.arrayBuffer()), d = await window.pdfjsLib.getDocument({ data: b.slice() }).promise, pg = await d.getPage(1);
  const annots = (await pg.getAnnotations()).filter((a) => a.subtype === "Square").length;
  const txt = (await pg.getTextContent()).items.map((t) => t.str).join(" ");
  ok(/Layer test words/.test(txt) && annots === 0, `${fmt}: text kept, rectangle under it drawn on the page, not as a comment on top (${annots} square comments)`);
}
return out.join("\n");
