// Letting go of memory: a page picture (a PNG blob) no longer reachable from the open document or its undo / redo
// history is let go when a step drops out of the history, and every one is let go when the document is closed; what is
// still reachable keeps working (undo and redo across a turned page, reopening). The Word / Excel downloads, which now
// shut their temporary PDF down, still work one after another. Makes its own sample PDF (sample data only).
// Run as an async function body in the app page.
for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = await f(); if (v) return v; await sleep(100); } return null; };
const out = [], ok = (c, m) => out.push((c ? "PASS " : "FAIL ") + m);
const L = window.PDFLib || (await new Promise((r) => { const s = document.createElement("script"); s.src = "./vendor/pdf-lib.min.js"; s.onload = () => r(window.PDFLib); document.head.appendChild(s); }));
const { PDFDocument, StandardFonts, rgb } = L;
const pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica);
for (let n = 1; n <= 3; n++) {
  const pg = pdf.addPage([612, 792]);
  pg.drawText(`SAMPLE PAGE ${n}`, { x: 72, y: 700, size: 24, font: f, color: rgb(0, 0, 0) });
  pg.drawText("Jane Sample - Sample Bank - sample data only", { x: 72, y: 660, size: 12, font: f, color: rgb(0, 0, 0) });
}
const bytes = await pdf.save();

const live = async (u) => { try { const r = await fetch(u); return r.ok && (await r.blob()).size > 0; } catch (_) { return false; } };
const allLive = async (us) => { for (const u of us) if (!(await live(u))) return false; return true; };
const noneLive = async (us) => { for (const u of us) if (await live(u)) return false; return true; };
const srcs = () => [...document.querySelectorAll("#ed_pages .pg img")].map((i) => i.getAttribute("src") || "");
const blobs = (n) => { const u = srcs(); return u.length === n && u.every((x) => x.startsWith("blob:")) ? u : null; };
const turn = async (i) => {   // Organize: the page's Rotate right button, then back to Edit
  window.__cal2SetEdMode("organize"); await sleep(300);
  const b = await until(() => document.querySelectorAll("#org_grid .ogb")[i]?.querySelector('button[data-a="r"]'), 8000);
  if (b) b.click(); await sleep(300);
  window.__cal2SetEdMode("edit"); await sleep(300);
  return !!b;
};
const click = (id) => { const b = document.getElementById(id); if (b && !b.disabled) { b.click(); return true; } return false; };

await window.__cal2OpenDocBytes(bytes, "sample.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
const u0 = await until(() => blobs(3));
ok(!!u0, "the three pages are shown, each as its own picture");
if (!u0) return out.join("\n");
ok(await allLive(u0), "each page picture can be read");

// turn page 2: its new picture is made, the old one stays for Undo
ok(await turn(1), "page 2 is turned from Organize");
const u2r = await until(() => { const u = srcs(); return u[1] && u[1].startsWith("blob:") && u[1] !== u0[1] ? u[1] : null; });
ok(!!u2r, "page 2 shows its turned picture");
ok(await live(u0[1]), "the unturned picture of page 2 is kept while Undo can bring it back");

// Undo / Redo / Undo: each picture comes back, still readable
ok(click("ed_undo"), "Undo is available");
await until(() => srcs()[1] === u0[1], 6000);
ok(srcs()[1] === u0[1] && await live(u0[1]), "Undo shows page 2 unturned again, with its picture");
ok(await live(u2r), "the turned picture is kept while Redo can bring it back");
ok(click("ed_redo"), "Redo is available");
await until(() => srcs()[1] === u2r, 6000);
ok(srcs()[1] === u2r && await live(u2r), "Redo shows the turned page 2 again, with its picture");
click("ed_undo"); await until(() => srcs()[1] === u0[1], 6000);
ok(srcs()[1] === u0[1], "Undo again: page 2 is unturned");

// a new change after Undo ends Redo: the turned picture of page 2 is let go, everything else stays
ok(await turn(2), "page 3 is turned (a new change, so Redo ends)");
const u3r = await until(() => { const u = srcs(); return u[2] && u[2].startsWith("blob:") && u[2] !== u0[2] ? u[2] : null; });
ok(!!u3r, "page 3 shows its turned picture");
ok(document.getElementById("ed_redo")?.disabled, "Redo is no longer available");
await sleep(300);
ok(!(await live(u2r)), "the turned picture of page 2, which nothing can bring back now, is let go");
ok(await allLive([u0[0], u0[1], u0[2], u3r]), "the pictures still shown or reachable by Undo are kept");
click("ed_undo"); await until(() => srcs()[2] === u0[2], 6000);
ok(srcs()[2] === u0[2] && await live(u0[2]), "Undo brings page 3 back unturned, with its picture");

// closing lets every page picture go; the same file opens again as new
window.__cal2CloseDoc(); await sleep(400);
ok(await noneLive([...u0, u3r]), "closing the document lets every page picture go");
await window.__cal2OpenDocBytes(bytes, "sample.pdf", "pdf"); location.hash = "#/edit?" + Date.now();
const u1 = await until(() => blobs(3));
ok(!!u1 && await allLive(u1), "the document opens again and its pages are shown");
ok(!!u1 && !u1.some((u) => [...u0, u3r].includes(u)), "with new pictures (none of the let-go ones reused)");
window.__cal2CloseDoc(); await sleep(300);

// Word and Excel from the same file, one after another: each one's temporary PDF is shut down after it
const hook = await until(() => window.__cal2DocxFromBytes && window.__cal2OfficeFromBytes, 15000);
if (!hook) ok(false, "the Word / Excel download hooks are there");
else {
  const d1 = await window.__cal2DocxFromBytes(bytes, "sample").catch((e) => e);
  const d2 = await window.__cal2DocxFromBytes(bytes, "sample").catch((e) => e);
  const x1 = await window.__cal2OfficeFromBytes("xlsx", bytes, "sample").catch((e) => e);
  ok(d1 instanceof Blob && d1.size > 0 && d2 instanceof Blob && d2.size > 0, `Word twice in a row: both made (${d1 && d1.size}, ${d2 && d2.size} bytes)`);
  ok(x1 instanceof Blob && x1.size > 0, `Excel after them: made (${x1 && x1.size} bytes)`);
}
return out.join("\n");
