// AES-128 (V4, R4, AESV2) owner-password-only encryption of a PDF whose objects are in object streams (sample data).
// Written separately from the app's decryptor; checked by Poppler and pypdf before use.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), zlib = require("zlib");
const here = __dirname, src = fs.readFileSync(path.join(here, "objstm.pdf")), s = src.toString("latin1");
const PAD = Buffer.from("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A", "hex");
const md5 = (b) => crypto.createHash("md5").update(b).digest();
function rc4(key, data) { const S = [...Array(256).keys()]; let j = 0; for (let i = 0; i < 256; i++) { j = (j + S[i] + key[i % key.length]) & 255; [S[i], S[j]] = [S[j], S[i]]; } const o = Buffer.alloc(data.length); let i = 0; j = 0; for (let k = 0; k < data.length; k++) { i = (i + 1) & 255; j = (j + S[i]) & 255; [S[i], S[j]] = [S[j], S[i]]; o[k] = data[k] ^ S[(S[i] + S[j]) & 255]; } return o; }
const ID0 = Buffer.from("00112233445566778899aabbccddeeff", "hex"), P = -3904, N = 16;
let k = md5(Buffer.concat([Buffer.from("own3r"), PAD]).subarray(0, 32)); for (let i = 0; i < 50; i++) k = md5(k.subarray(0, N)); k = k.subarray(0, N);
let O = rc4(k, PAD); for (let i = 1; i < 20; i++) O = rc4(Buffer.from(k.map((b) => b ^ i)), O);
const pb = Buffer.alloc(4); pb.writeInt32LE(P);
let h = md5(Buffer.concat([PAD, O, pb, ID0])); for (let i = 0; i < 50; i++) h = md5(h.subarray(0, N)); const key = h.subarray(0, N);
let U = rc4(key, md5(Buffer.concat([PAD, ID0]))); for (let i = 1; i < 20; i++) U = rc4(Buffer.from(key.map((b) => b ^ i)), U); U = Buffer.concat([U, Buffer.alloc(16)]);

// every stream except the cross-reference stream: AES-128 with a random IV (the stream gets longer)
const re = /(\d+) (\d+) obj\s*<<([\s\S]*?)>>\s*stream\r?\n/g;
let out = "", at = 0, m, xref = null;
while ((m = re.exec(s))) {
  const n = +m[1], g = +m[2], d = m[3], len = +d.match(/\/Length (\d+)/)[1], a = m.index + m[0].length, end = s.indexOf("endobj", a + len) + 6;
  if (/\/Type\s*\/XRef/.test(d)) { xref = { d, data: zlib.inflateSync(src.subarray(a, a + len)) }; out += s.slice(at, m.index); at = end; continue; }
  const ok = md5(Buffer.concat([key, Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255, g & 255, (g >> 8) & 255]), Buffer.from("sAlT")])).subarray(0, 16);
  const iv = crypto.randomBytes(16), c = crypto.createCipheriv("aes-128-cbc", ok, iv), enc = Buffer.concat([iv, c.update(src.subarray(a, a + len)), c.final()]);
  out += s.slice(at, m.index) + `${n} ${g} obj\n<<${d.replace(/\/Length \d+/, "/Length " + enc.length)}>>\nstream\n` + enc.toString("latin1") + "\nendstream\nendobj";
  at = end;
}
out += s.slice(at).replace(/startxref[\s\S]*$/, "");

// the old cross-reference entries: kept for objects inside object streams, offsets found again for the others
const W = xref.d.match(/\/W\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s*\]/).slice(1).map(Number), size = +xref.d.match(/\/Size (\d+)/)[1];
const idx = (xref.d.match(/\/Index\s*\[([^\]]*)\]/) || [null, "0 " + size])[1].trim().split(/\s+/).map(Number), ent = new Map(); let q = 0;
const rd = (w) => { let v = 0; for (let i = 0; i < w; i++) v = v * 256 + xref.data[q++]; return v; };
for (let i = 0; i < idx.length; i += 2) for (let o = idx[i]; o < idx[i] + idx[i + 1]; o++) ent.set(o, [W[0] ? rd(W[0]) : 1, rd(W[1]), rd(W[2])]);
const encN = size; ent.set(encN, [1, 0, 0]);
out += `\n${encN} 0 obj\n<< /Filter /Standard /V 4 /R 4 /Length 128 /CF << /StdCF << /AuthEvent /DocOpen /CFM /AESV2 /Length 16 >> >> /StmF /StdCF /StrF /StdCF /P ${P} /O <${O.toString("hex")}> /U <${U.toString("hex")}> >>\nendobj\n`;
const pos = new Map(), ore = /(\d+) (\d+) obj\b/g; let mm; while ((mm = ore.exec(out))) if (!pos.has(+mm[1])) pos.set(+mm[1], Buffer.byteLength(out.slice(0, mm.index), "latin1"));
const xn = encN + 1, xrefAt = Buffer.byteLength(out, "latin1"), total = xn + 1, data = Buffer.alloc(total * 7);
for (let o = 0; o < total; o++) { const e = o === xn ? [1, xrefAt, 0] : ent.get(o) || [0, 0, 0]; const off = e[0] === 1 && o !== xn ? pos.get(o) || 0 : e[1]; data[o * 7] = e[0]; data.writeUInt32BE(off >>> 0, o * 7 + 1); data.writeUInt16BE(e[2], o * 7 + 5); }
const root = xref.d.match(/\/Root (\d+ \d+ R)/)[1], info = (xref.d.match(/\/Info (\d+ \d+ R)/) || [])[1];
out += `${xn} 0 obj\n<< /Type /XRef /Size ${total} /W [1 4 2] /Index [0 ${total}] /Root ${root}${info ? " /Info " + info : ""} /Encrypt ${encN} 0 R /ID [<${ID0.toString("hex")}> <${ID0.toString("hex")}>] /Length ${data.length} >>\nstream\n` + data.toString("latin1") + `\nendstream\nendobj\nstartxref\n${xrefAt}\n%%EOF\n`;
fs.writeFileSync(path.join(here, "aes128.pdf"), Buffer.from(out, "latin1"));
console.log("made aes128.pdf");
