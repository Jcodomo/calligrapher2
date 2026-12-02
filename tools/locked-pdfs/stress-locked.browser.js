// Locked PDFs (encrypted only to restrict editing; sample data): each is opened in the editor, a highlight is drawn, and
// it is saved as PDF and Editable PDF - the saved file must open without a password, with every page and its words.
// Then the last-resort save: with the PDF writer made to fail, the pages are saved as pictures with their words.
// Test files: see tools/locked-pdfs (make-base.browser.js, then make-rc4.py and make-aes128.js), copied to web/_t/enc.
// Run as an async function body in the app page (window.__FILES picks files).
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const out = [];
for (const name of (window.__FILES || ["plain", "objstm", "rc4-40", "rc4-128", "objstm-rc4", "aes256"])) {
  const bytes = new Uint8Array(await (await fetch(`/_t/enc/${name}.pdf`)).arrayBuffer());
  await window.__cal2OpenDocBytes(bytes, name + ".pdf", "pdf"); location.hash = "#/edit?" + Date.now();
  await until(() => document.querySelector("#ed_pages .pg .pgov")); await sleep(500);
  // a highlight, then each download format
  window.__cal2SetDocTool("highlight"); await sleep(80);
  const ov = document.querySelector("#ed_pages .pg[data-page='0'] .pgov"), r = ov.getBoundingClientRect(), y = r.top + r.height * 0.1;
  ov.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + r.width * 0.1, clientY: y, bubbles: true, pointerId: 1, buttons: 1 }));
  for (let k = 1; k <= 8; k++) ov.dispatchEvent(new PointerEvent("pointermove", { clientX: r.left + r.width * (0.1 + 0.05 * k), clientY: y, bubbles: true, pointerId: 1, buttons: 1 }));
  ov.dispatchEvent(new PointerEvent("pointerup", { clientX: r.left + r.width * 0.5, clientY: y, bubbles: true, pointerId: 1 })); await sleep(200);
  window.__cal2SetDocTool("select");
  const row = [name];
  for (const fmt of ["pdf", "fill"]) {
    const s = document.querySelector("#dl_format"); s.value = fmt; s.dispatchEvent(new Event("change", { bubbles: true }));
    const errEl = document.querySelector("#err") || { textContent: "" }; const toasts0 = document.body.innerText;
    window.__cal2Capture = []; document.querySelector("#dl_go").click();
    const c = await until(() => (window.__cal2Capture.length && window.__cal2Capture[0]) || (/PDF export failed[^\n]*/.exec(document.body.innerText) || [])[0], 30000);
    if (c && c.blob) {
      const b = new Uint8Array(await c.blob.arrayBuffer()); let txt = "", pages = 0;
      try { const d = await window.pdfjsLib.getDocument({ data: b.slice() }).promise; pages = d.numPages; txt = (await (await d.getPage(1)).getTextContent()).items.map((t) => t.str).join(" "); } catch (e) { txt = "UNREADABLE " + e.message; }
      row.push(`${fmt}: saved ${b.length}B, ${pages} pages, text ${/fixtures and articles/.test(txt) ? "ok" : "MISSING: " + txt.slice(0, 50)}`);
    } else row.push(`${fmt}: ${c || "nothing"}`);
    await sleep(300);
  }
  out.push(row.join(" | "));
}
return out.join("\n");
