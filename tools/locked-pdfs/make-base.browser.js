for (let i = 0; i < 80 && !window.__cal2AppReady; i++) await new Promise((r) => setTimeout(r, 250));
const lib = async (n, u) => { if (window[n]) return window[n]; const s = document.createElement("script"); s.src = u; document.head.append(s); await new Promise((r) => (s.onload = r)); return window[n]; };
const L = await lib("PDFLib", "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js");
const make = async () => {
  const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.TimesRoman);
  d.setTitle("Sample Purchase Agreement"); d.setAuthor("Sample Title Company");
  const p1 = d.addPage([612, 792]);
  ["SAMPLE PURCHASE AGREEMENT", "fixtures and articles of personal property now attached", "Seller represents and warrants that at Closing", "counters, mantels, door mirrors, switch plates and door hardware"].forEach((t, k) => p1.drawText(t, { x: 60, y: 720 - k * 24, size: 12, font: f }));
  const form = d.getForm(), tf = form.createTextField("buyer"); tf.setText("JANE SAMPLE"); tf.addToPage(p1, { x: 60, y: 560, width: 200, height: 20 });
  const cb = form.createCheckBox("agree"); cb.addToPage(p1, { x: 60, y: 520, width: 14, height: 14 }); cb.check();
  const p2 = d.addPage([612, 792]); p2.drawText("PAGE TWO sample terms", { x: 60, y: 720, size: 12, font: f });
  return d;
};
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
const C = await import("/pdfcrypt.js?" + Date.now());
return JSON.stringify({
  objstm: b64(await (await make()).save({ useObjectStreams: true })),
  plain: b64(await (await make()).save({ useObjectStreams: false })),
  aes256: b64(await C.protectedBytes(L, await make(), { user: "", owner: "own3r", perms: { modify: false, copy: true, print: true } })),
});
