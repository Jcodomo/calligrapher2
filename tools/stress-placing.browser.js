// Precise placing: small drags go exactly where dragged (no snapping), Alt+arrows nudge while typing, arrows nudge a
// selected object, every resize dot follows the mouse exactly, X / Y / W / H boxes (pt), and Snap on / off.
// Needs web/_t/enc/plain.pdf (tools/locked-pdfs/make-base.browser.js). Run as an async function body in the app page.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const bytes = new Uint8Array(await (await fetch("/_t/enc/plain.pdf")).arrayBuffer());
await window.__cal2OpenDocBytes(bytes, "contract.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
await until(() => document.querySelector("#ed_pages .pg .pgov")); await sleep(600);
const ov = () => document.querySelector("#ed_pages .pg[data-page='0'] .pgov");
const at = (fx, fy) => { const r = ov().getBoundingClientRect(); return { clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, bubbles: true, pointerId: 1, buttons: 1 }; };
window.__cal2SetDocTool("text"); await sleep(80);
ov().dispatchEvent(new PointerEvent("pointerdown", at(0.3, 0.35))); await sleep(400);   // near the document's own text lines
document.execCommand("insertText", false, "Fine move test"); await sleep(100);
document.activeElement.blur(); await sleep(300);
const id = window.__cal2Layers().find((o) => o.tbox).id;
const tel = () => document.querySelector(`#ed_pages .ditem[data-id="${id}"]`);
const pos = () => [tel().offsetLeft, tel().offsetTop, tel().offsetWidth, tel().offsetHeight];
// move by small amounts, by the frame band (like a user holding the box edge)
const moveBy = async (dx, dy, alt) => {
  window.__cal2Select(id); await sleep(120);
  const r = tel().getBoundingClientRect(), x = r.left + r.width / 2, y = r.top - 3, el = tel();
  el.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, bubbles: true, pointerId: 7, buttons: 1 }));
  for (let k = 1; k <= 4; k++) el.dispatchEvent(new PointerEvent("pointermove", { clientX: x + dx * k / 4, clientY: y + dy * k / 4, bubbles: true, pointerId: 7, buttons: 1, altKey: !!alt }));
  el.dispatchEvent(new PointerEvent("pointerup", { clientX: x + dx, clientY: y + dy, bubbles: true, pointerId: 7, altKey: !!alt })); await sleep(250);
};
for (const [dx, dy] of [[4, 0], [0, 4], [-5, 0], [0, -6], [7, 3], [13, -9]]) {
  const a = pos(); await moveBy(dx, dy); const b = pos();
  ok(b[0] - a[0] === dx && b[1] - a[1] === dy, `drag by (${dx},${dy}) moved (${b[0] - a[0]},${b[1] - a[1]})`);
}
// arrow keys while the box is selected (after a click it is in typing mode)
window.__cal2Select(id); await sleep(120);
{ const r = tel().getBoundingClientRect(), e = tel(); e.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + 5, clientY: r.top + 5, bubbles: true, pointerId: 8, buttons: 1 })); e.dispatchEvent(new PointerEvent("pointerup", { clientX: r.left + 5, clientY: r.top + 5, bubbles: true, pointerId: 8 })); await sleep(250); }
const typing = !!(document.activeElement && document.activeElement.isContentEditable);
const a0 = pos(); const tgt = document.activeElement || document.body;
for (const [k, alt] of [["ArrowRight", true], ["ArrowDown", true]]) { tgt.dispatchEvent(new KeyboardEvent("keydown", { key: k, altKey: alt, bubbles: true, cancelable: true })); await sleep(120); }
const a1 = pos();
ok(a1[0] - a0[0] === 1 && a1[1] - a0[1] === 1, `Alt+arrows while typing nudge 1px (typing=${typing}, moved ${a1[0] - a0[0]},${a1[1] - a0[1]})`);
// resize: each side by small amounts
const resizeBy = async (corner, dx, dy) => {
  window.__cal2Select(id); await sleep(120);
  const h = tel().querySelector(".dhandle." + corner); if (!h) return null;
  const r = h.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = tel();
  h.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, bubbles: true, pointerId: 9, buttons: 1 }));
  e.dispatchEvent(new PointerEvent("pointermove", { clientX: x + dx, clientY: y + dy, bubbles: true, pointerId: 9, buttons: 1 }));
  e.dispatchEvent(new PointerEvent("pointerup", { clientX: x + dx, clientY: y + dy, bubbles: true, pointerId: 9 })); await sleep(250); return true;
};
for (const [c, dx, dy, ew, eh] of [["e", 30, 0, 30, 0], ["e", -40, 0, -40, 0], ["s", 0, 12, 0, 12], ["s", 0, -6, 0, -6], ["w", -20, 0, 20, 0], ["n", 0, -10, 0, 10], ["se", 25, 15, 25, 15], ["nw", 10, 6, -10, -6]]) {
  const a = pos(); const has = await resizeBy(c, dx, dy); const b = pos();
  ok(has && b[2] - a[2] === ew && b[3] - a[3] === eh, `resize ${c} by (${dx},${dy}): size changed (${b[2] - a[2]},${b[3] - a[3]}) want (${ew},${eh})${has ? "" : " NO HANDLE"}`);
}
// exact numbers: X / Y / W / H boxes (pt)
if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); await sleep(200);
window.__cal2Select(id); await sleep(200);
const boxes = () => [...document.querySelectorAll("#props .poscell input.numbox")];
ok(boxes().length === 4, "X / Y / W / H boxes shown for the selected text box");
const setBox = async (k, v) => { const n = boxes()[k]; n.focus(); n.value = String(v); n.dispatchEvent(new Event("input", { bubbles: true })); n.dispatchEvent(new Event("change", { bubbles: true })); n.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); n.blur(); await sleep(250); };
const it0 = () => window.__cal2Layers().find((o) => o.id === id);
await setBox(0, 100); await setBox(1, 200.5); await setBox(2, 150); await setBox(3, 9);
const v = boxes().map((n) => +n.value), pwPt = 612, LL = it0();
ok(v[0] === 100 && v[1] === 200.5 && v[2] === 150 && v[3] === 9, "typed X 100, Y 200.5, W 150, H 9 (pt) are kept: " + v.join(", "));
ok(Math.abs(LL.nw * pwPt - 150) < 0.2 && Math.abs(LL.nw * LL.ar * pwPt - 9) < 0.2, "the box really is 150 x 9 pt (" + (LL.nw * pwPt).toFixed(1) + " x " + (LL.nw * LL.ar * pwPt).toFixed(1) + ")");
ok(tel().offsetHeight < 20, "a typed height smaller than the text is kept (" + tel().offsetHeight + "px)");
// Snap off: a long drag goes exactly where it is dragged, even next to text lines
const snapBtn = () => [...document.querySelectorAll("#props .pbtn")].find((b) => /^Snap/.test(b.textContent));
snapBtn().click(); await sleep(150);
for (const [dx, dy] of [[37, 0], [0, 41]]) { const a = pos(); await moveBy(dx, dy); const b = pos(); ok(b[0] - a[0] === dx && b[1] - a[1] === dy, `Snap off: drag by (${dx},${dy}) moved (${b[0] - a[0]},${b[1] - a[1]})`); }
window.__cal2Select(id); await sleep(150); snapBtn().click(); await sleep(100);
// plain arrows when the box is selected but not being typed in
window.__cal2Select(id); await sleep(150); const p0 = pos();
document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })); await sleep(150);
ok(pos()[0] - p0[0] <= -1 && pos()[0] - p0[0] >= -2, "an arrow key nudges a selected box by a pixel (" + (pos()[0] - p0[0]) + ")");
return out.join("\n");
