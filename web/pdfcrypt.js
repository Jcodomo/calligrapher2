// Password protection for PDFs, in the browser: the standard security handler at its strongest level
// (AES-256, revision 6 - PDF 2.0, read by Acrobat X and later, Chrome, Edge, Firefox, macOS Preview and pdf.js).
// Every string and stream of the document is encrypted with a random 256-bit file key; the key is stored wrapped by
// the open password (UE) and by the owner password (OE), and the permissions are sealed with it (Perms).
// Uses only WebCrypto (SHA-256/384/512, AES-CBC). Nothing leaves the browser.

const te = new TextEncoder();
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; };
const hex = (u) => [...u].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (alg, d) => new Uint8Array(await crypto.subtle.digest(alg, d));
async function aesCbc(key, iv, data, bits) {   // AES-CBC; WebCrypto pads, so callers take the length they need
  const k = await crypto.subtle.importKey("raw", key, { name: "AES-CBC", length: bits }, false, ["encrypt"]);
  return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, k, data));
}
// a password as the standard asks: Unicode normalised (SASLprep is close to NFKC), UTF-8, at most 127 bytes
export const pwBytes = (s) => te.encode(String(s || "").normalize("NFKC")).slice(0, 127);

// ISO 32000-2, 7.6.4.3.4 (algorithm 2.B): the hash revision 6 uses for every password check
export async function hash2B(pw, salt, udata = new Uint8Array(0)) {
  let K = await sha("SHA-256", cat(pw, salt, udata)), E, i = 0;
  while (i < 64 || E[E.length - 1] > i - 32) {
    const one = cat(pw, K, udata), K1 = new Uint8Array(one.length * 64);
    for (let r = 0; r < 64; r++) K1.set(one, r * one.length);
    E = (await aesCbc(K.slice(0, 16), K.slice(16, 32), K1, 128)).slice(0, K1.length);
    let m = 0; for (let k = 0; k < 16; k++) m += E[k];
    K = await sha(["SHA-256", "SHA-384", "SHA-512"][m % 3], E);
    i++;
  }
  return K.slice(0, 32);
}

// permission bits (ISO 32000, table 22); bits 1-2 clear, 7-8 and 13-32 set
export function permBits({ print = true, copy = true, modify = true, annotate = true, fill = true, assemble = true } = {}) {
  let p = 0xFFFFF0C0;
  if (print) p |= (1 << 2) | (1 << 11);
  if (modify) p |= 1 << 3;
  if (copy) p |= (1 << 4) | (1 << 9);
  if (annotate) p |= 1 << 5;
  if (fill) p |= 1 << 8;
  if (assemble) p |= 1 << 10;
  return p | 0;   // as a signed 32-bit number, the way /P is written
}

/**
 * Encrypt a pdf-lib document in place. Save it afterwards with { useObjectStreams: false, updateFieldAppearances: false }.
 * @param L   pdf-lib
 * @param pdf PDFDocument
 * @param o   { user: open password, owner: password for changing permissions (default: a random one), perms }
 */
export async function encryptPdf(L, pdf, o = {}) {
  const user = pwBytes(o.user), owner = o.owner ? pwBytes(o.owner) : rand(24);
  await pdf.flush();   // fonts, pictures and embedded pages become streams now, so every stream is encrypted
  const ctx = pdf.context, N = (s) => L.PDFName.of(s);
  const fileKey = rand(32);
  const uvs = rand(8), uks = rand(8), ovs = rand(8), oks = rand(8);
  const U = cat(await hash2B(user, uvs), uvs, uks);
  const UE = (await aesCbc(await hash2B(user, uks), new Uint8Array(16), fileKey, 256)).slice(0, 32);
  const O = cat(await hash2B(owner, ovs, U), ovs, oks);
  const OE = (await aesCbc(await hash2B(owner, oks, U), new Uint8Array(16), fileKey, 256)).slice(0, 32);
  const P = permBits(o.perms);
  const pb = new Uint8Array(16); new DataView(pb.buffer).setInt32(0, P, true); pb.set([255, 255, 255, 255, 84, 97, 100, 98], 4); pb.set(rand(4), 12);
  const Perms = (await aesCbc(fileKey, new Uint8Array(16), pb, 256)).slice(0, 16);

  const key = await crypto.subtle.importKey("raw", fileKey, { name: "AES-CBC", length: 256 }, false, ["encrypt"]);
  const enc = async (bytes) => { const iv = rand(16); return cat(iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, bytes))); };
  const isStr = (v) => v instanceof L.PDFString || v instanceof L.PDFHexString;
  const encStr = async (v) => L.PDFHexString.of(hex(await enc(v.asBytes())));
  // strings anywhere inside an object (direct objects only; indirect ones are visited on their own)
  async function walk(v) {
    if (v instanceof L.PDFDict) { for (const [k, x] of v.entries()) { if (isStr(x)) v.set(k, await encStr(x)); else await walk(x); } }
    else if (v instanceof L.PDFArray) { for (let i = 0; i < v.size(); i++) { const x = v.get(i); if (isStr(x)) v.set(i, await encStr(x)); else await walk(x); } }
  }
  const objs = [...ctx.enumerateIndirectObjects()];
  for (const [ref, obj] of objs) {
    if (obj instanceof L.PDFStream) {
      const t = obj.dict.get(N("Type"));
      if (t === N("XRef")) continue;
      const bytes = obj.getContents();
      const nd = obj.dict.clone(ctx); nd.delete(N("Length"));
      await walk(nd);
      ctx.assign(ref, L.PDFRawStream.of(nd, await enc(bytes)));
    } else if (isStr(obj)) ctx.assign(ref, await encStr(obj));
    else await walk(obj);
  }
  const encDict = ctx.obj({ Filter: "Standard", V: 5, R: 6, Length: 256, P,
    CF: { StdCF: { AuthEvent: "DocOpen", CFM: "AESV3", Length: 32 } }, StmF: "StdCF", StrF: "StdCF", EncryptMetadata: true });
  encDict.set(N("O"), L.PDFHexString.of(hex(O))); encDict.set(N("U"), L.PDFHexString.of(hex(U)));
  encDict.set(N("OE"), L.PDFHexString.of(hex(OE))); encDict.set(N("UE"), L.PDFHexString.of(hex(UE)));
  encDict.set(N("Perms"), L.PDFHexString.of(hex(Perms)));
  ctx.trailerInfo.Encrypt = ctx.register(encDict);
  const id = L.PDFHexString.of(hex(rand(16)));
  ctx.trailerInfo.ID = ctx.obj([id, id]);
  return { P };
}

// encrypt and save in one go
export async function protectedBytes(L, pdf, o) {
  await encryptPdf(L, pdf, o);
  return pdf.save({ useObjectStreams: false, updateFieldAppearances: false, addDefaultPage: false });
}

// ---- opening encrypted PDFs ------------------------------------------------------------------------------------------
// Many PDFs are encrypted only to restrict editing: they open without a password (forms from form services, bank and
// title documents). pdf.js reads them, but the PDF writer (pdf-lib) cannot - it sees scrambled streams, and the parts
// kept in compressed object streams are missing altogether, so saving failed ("Expected instance of e, but got
// instance of undefined"). decryptPdfBytes makes a plain copy with the empty password: RC4 40-128 bit (revisions 2-4),
// AES-128 (AESV2) and AES-256 (AESV3, revisions 5-6). Every object's strings and stream are decrypted in the file's
// own bytes (object streams included, whose objects are then readable), the stream lengths fixed, and the file saved
// again without its encryption. Returns null for a PDF that is not encrypted; throws when it cannot be opened that way
// (a real open password), so the caller keeps the original.

// MD5 (RFC 1321), for the older revisions' keys
function md5(msg) {
  const K = new Int32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  const n = msg.length, words = new Int32Array((((n + 8) >> 6) + 1) * 16);
  for (let i = 0; i < n; i++) words[i >> 2] |= msg[i] << ((i % 4) * 8);
  words[n >> 2] |= 0x80 << ((n % 4) * 8); words[words.length - 2] = n * 8; words[words.length - 1] = Math.floor(n / 536870912);
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  for (let j = 0; j < words.length; j += 16) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; } else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      const s = S[(i >> 4) * 4 + (i % 4)], t = (A + F + K[i] + words[j + g]) | 0;
      A = D; D = C; C = B; B = (B + ((t << s) | (t >>> (32 - s)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = new Uint8Array(16); [a0, b0, c0, d0].forEach((v, i) => { for (let k = 0; k < 4; k++) out[i * 4 + k] = (v >>> (8 * k)) & 255; });
  return out;
}
function rc4(key, data) {
  const S = new Uint8Array(256); for (let i = 0; i < 256; i++) S[i] = i;
  for (let i = 0, j = 0; i < 256; i++) { j = (j + S[i] + key[i % key.length]) & 255; const t = S[i]; S[i] = S[j]; S[j] = t; }
  const out = new Uint8Array(data.length);
  for (let k = 0, i = 0, j = 0; k < data.length; k++) { i = (i + 1) & 255; j = (j + S[i]) & 255; const t = S[i]; S[i] = S[j]; S[j] = t; out[k] = data[k] ^ S[(S[i] + S[j]) & 255]; }
  return out;
}
const PAD = new Uint8Array([0x28, 0xBF, 0x4E, 0x5E, 0x4E, 0x75, 0x8A, 0x41, 0x64, 0x00, 0x4E, 0x56, 0xFF, 0xFA, 0x01, 0x08, 0x2E, 0x2E, 0x00, 0xB6, 0xD0, 0x68, 0x3E, 0x80, 0x2F, 0x0C, 0xA9, 0xFE, 0x64, 0x53, 0x69, 0x7A]);
// AES-CBC decryption: with PKCS#7 padding (strings and streams), or without (the wrapped AES-256 file key)
async function aesDecrypt(key, iv, data, padded = true) {
  const bits = key.length * 8, k = await crypto.subtle.importKey("raw", key, { name: "AES-CBC", length: bits }, false, ["encrypt", "decrypt"]);
  if (!data.length) return new Uint8Array(0);
  if (padded) { try { return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, k, data)); } catch (_) { /* not padded after all: fall through */ } }
  // no padding: add one block that decrypts to a full padding block, then drop it
  const last = data.slice(data.length - 16), want = new Uint8Array(16).map((_, i) => last[i] ^ 16);
  const extra = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: new Uint8Array(16) }, k, want)).slice(0, 16);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, k, cat(data, extra)));
}
const bytesOf = (v) => (v && v.asBytes ? v.asBytes() : new Uint8Array(0));
const num = (v, d = 0) => (v && typeof v.asNumber === "function" ? v.asNumber() : d);

// the file key from the empty open password (null when the PDF needs a password to open)
async function fileKey(L, enc, id0) {
  const N = (s) => L.PDFName.of(s), V = num(enc.lookup(N("V"))), R = num(enc.lookup(N("R"))), O = bytesOf(enc.lookup(N("O"))), U = bytesOf(enc.lookup(N("U")));
  if (R >= 5) {
    const pw = new Uint8Array(0), uvs = U.slice(32, 40), uks = U.slice(40, 48);
    const h = R >= 6 ? await hash2B(pw, uvs) : await sha("SHA-256", cat(pw, uvs));
    if (!h.every((b, i) => b === U[i])) return null;
    const k = R >= 6 ? await hash2B(pw, uks) : await sha("SHA-256", cat(pw, uks));
    return { key: await aesDecrypt(k, new Uint8Array(16), bytesOf(enc.lookup(N("UE"))), false), V, R };
  }
  const P = num(enc.lookup(N("P"))), n = R === 2 ? 5 : Math.max(5, Math.min(16, num(enc.lookup(N("Length")), 40) / 8));
  const em = enc.lookup(N("EncryptMetadata")), noMeta = R >= 4 && em && em.toString() === "false";
  const pb = new Uint8Array(4); new DataView(pb.buffer).setInt32(0, P, true);
  let h = md5(cat(PAD, O.slice(0, 32), pb, id0, noMeta ? new Uint8Array([255, 255, 255, 255]) : new Uint8Array(0)));
  if (R >= 3) for (let i = 0; i < 50; i++) h = md5(h.slice(0, n));
  const key = h.slice(0, n);
  // check it against U (the empty password must open the file)
  let ok;
  if (R === 2) ok = rc4(key, PAD).every((b, i) => b === U[i]);
  else { let x = rc4(key, md5(cat(PAD, id0))); for (let i = 1; i <= 19; i++) x = rc4(key.map((b) => b ^ i), x); ok = x.every((b, i) => b === U[i]); }
  return ok ? { key, V, R } : null;
}

// how strings and streams are encrypted: "rc4", "aes128", "aes256" or null (Identity)
function methods(L, enc, V) {
  const N = (s) => L.PDFName.of(s);
  if (V === 5) return { str: "aes256", stm: "aes256" };
  if (V < 4) return { str: "rc4", stm: "rc4" };
  const cf = enc.lookup(N("CF")), pick = (name) => {
    const f = enc.lookup(N(name)), fname = f ? f.toString().replace(/^\//, "") : "Identity";
    if (fname === "Identity") return null;
    const d = cf && cf.lookup(N(fname)), m = d && d.lookup(N("CFM")) ? d.lookup(N("CFM")).toString() : "/V2";
    return m === "/AESV2" ? "aes128" : m === "/AESV3" ? "aes256" : m === "/None" ? null : "rc4";
  };
  return { str: pick("StrF"), stm: pick("StmF") };
}
function objKey(base, method, n, g) {
  if (method === "aes256") return base;
  const k = md5(cat(base, new Uint8Array([n & 255, (n >> 8) & 255, (n >> 16) & 255, g & 255, (g >> 8) & 255]), method === "aes128" ? new Uint8Array([0x73, 0x41, 0x6C, 0x54]) : new Uint8Array(0)));
  return k.slice(0, Math.min(base.length + 5, 16));
}
async function decryptData(method, key, data) {
  if (!method) return data;
  if (method === "rc4") return rc4(key, data);
  if (data.length < 16) return new Uint8Array(0);
  return aesDecrypt(key, data.slice(0, 16), data.slice(16));
}
// the bytes a literal string ( ... ) stands for, from just after "(" to its closing ")"
function literalBytes(s, i) {
  const out = []; let depth = 1;
  for (; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c === 92) {   // backslash
      const d = s[++i];
      if (d === "n") out.push(10); else if (d === "r") out.push(13); else if (d === "t") out.push(9); else if (d === "b") out.push(8); else if (d === "f") out.push(12);
      else if (d === "\r") { if (s[i + 1] === "\n") i++; }
      else if (d === "\n") { /* line continuation */ }
      else if (d >= "0" && d <= "7") { let o = d; while (o.length < 3 && s[i + 1] >= "0" && s[i + 1] <= "7") o += s[++i]; out.push(parseInt(o, 8) & 255); }
      else out.push(d.charCodeAt(0));
      continue;
    }
    if (c === 40) depth++;
    else if (c === 41 && --depth === 0) return { bytes: new Uint8Array(out), end: i + 1 };
    if (c === 13) { c = 10; if (s.charCodeAt(i + 1) === 10) i++; }
    out.push(c);
  }
  return null;
}
const toHex = (u) => "<" + hex(u) + ">";

export async function decryptPdfBytes(L, bytes) {
  const doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
  const ctx = doc.context, encRef = ctx.trailerInfo.Encrypt;
  if (!encRef) return null;
  const enc = ctx.lookup(encRef);
  if (!(enc instanceof L.PDFDict) || String(enc.lookup(L.PDFName.of("Filter"))) !== "/Standard") throw new Error("This PDF uses an encryption handler other than the standard one.");
  const idArr = ctx.trailerInfo.ID ? ctx.lookup(ctx.trailerInfo.ID) : null, id0 = idArr && idArr.size && idArr.size() ? bytesOf(idArr.lookup(0)) : new Uint8Array(0);
  const fk = await fileKey(L, enc, id0);
  if (!fk) throw new Error("This PDF needs a password to open.");
  const how = methods(L, enc, fk.V), encNum = encRef instanceof L.PDFRef ? encRef.objectNumber : -1;
  const em = enc.lookup(L.PDFName.of("EncryptMetadata")), metaPlain = em && em.toString() === "false";
  // the file as one binary string, walked object by object
  let s = ""; for (let k = 0; k < bytes.length; k += 8192) s += String.fromCharCode.apply(null, bytes.subarray(k, k + 8192));
  const edits = [], head = /(\d+)\s+(\d+)\s+obj\b/g;
  let m, objects = 0;
  while ((m = head.exec(s))) {
    const n = +m[1], g = +m[2]; let i = head.lastIndex;
    const strings = []; let dictEnd = -1, streamAt = -1, endobj = -1;
    // the object's own text: note its strings, find "stream" or "endobj"
    while (i < s.length) {
      const c = s[i];
      if (c === "%") { while (i < s.length && s[i] !== "\n" && s[i] !== "\r") i++; continue; }
      if (c === "(") { const r = literalBytes(s, i + 1); if (!r) break; strings.push({ a: i, b: r.end, bytes: r.bytes }); i = r.end; continue; }
      if (c === "<" && s[i + 1] !== "<") { const e = s.indexOf(">", i); if (e < 0) break; const h = s.slice(i + 1, e).replace(/[^0-9a-fA-F]/g, ""); const hh = h.length % 2 ? h + "0" : h; const u = new Uint8Array(hh.length / 2); for (let k = 0; k < u.length; k++) u[k] = parseInt(hh.substr(k * 2, 2), 16); strings.push({ a: i, b: e + 1, bytes: u }); i = e + 1; continue; }
      if (c === "<" || c === ">") { i += 2; continue; }
      if (c === "s" && s.startsWith("stream", i) && /[\s>]/.test(s[i - 1] || " ")) { dictEnd = i; streamAt = i + 6; break; }
      if (c === "e" && s.startsWith("endobj", i)) { endobj = i; break; }
      i++;
    }
    if (endobj < 0 && streamAt < 0) continue;
    objects++;
    const own = n === encNum;
    let after = endobj;
    if (streamAt >= 0) {
      let d0 = streamAt; if (s[d0] === "\r") d0++; if (s[d0] === "\n") d0++;
      const dictText = s.slice(m.index, dictEnd), lm = dictText.match(/\/Length\s+(\d+)(\s+\d+\s+R)?/);
      let d1 = -1;
      if (lm && !lm[2]) { const len = +lm[1]; if (/^\s*endstream/.test(s.slice(d0 + len, d0 + len + 20))) d1 = d0 + len; }
      if (d1 < 0) { const e = s.indexOf("endstream", d0); if (e < 0) continue; d1 = e; if (s[d1 - 1] === "\n") d1--; if (s[d1 - 1] === "\r") d1--; }
      const isXref = /\/Type\s*\/XRef\b/.test(dictText), isMeta = /\/Type\s*\/Metadata\b/.test(dictText), identity = /\/Crypt\b/.test(dictText) && /\/Identity\b/.test(dictText);
      if (!own && !isXref && !(isMeta && metaPlain) && !identity && how.stm) {
        const raw = new Uint8Array(d1 - d0); for (let k = 0; k < raw.length; k++) raw[k] = s.charCodeAt(d0 + k) & 255;
        const plain = await decryptData(how.stm, objKey(fk.key, how.stm, n, g), raw);
        edits.push({ a: d0, b: d1, bytes: plain });
        if (lm && !lm[2]) { const la = m.index + lm.index, lb = la + lm[0].length; edits.push({ a: la, b: lb, text: "/Length " + plain.length }); }
      }
      after = s.indexOf("endobj", d1); if (after < 0) after = d1;
      if (!own && !isXref && how.str) for (const st of strings) edits.push({ a: st.a, b: st.b, text: toHex(await decryptData(how.str, objKey(fk.key, how.str, n, g), st.bytes)) });
    } else if (!own && how.str) for (const st of strings) edits.push({ a: st.a, b: st.b, text: toHex(await decryptData(how.str, objKey(fk.key, how.str, n, g), st.bytes)) });
    head.lastIndex = Math.max(head.lastIndex, after + 6);
  }
  if (!objects) throw new Error("No objects found to decrypt.");
  // put the file back together with the plain strings and streams
  edits.sort((x, y) => x.a - y.a);
  const parts = []; let at = 0, total = 0;
  const pushStr = (t) => { const u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k) & 255; parts.push(u); total += u.length; };
  for (const e of edits) { if (e.a < at) continue; pushStr(s.slice(at, e.a)); if (e.bytes) { parts.push(e.bytes); total += e.bytes.length; } else pushStr(e.text); at = e.b; }
  pushStr(s.slice(at));
  const plain = new Uint8Array(total); let o = 0; for (const p of parts) { plain.set(p, o); o += p.length; }
  // read it again and save it without the encryption
  const out = await L.PDFDocument.load(plain, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
  delete out.context.trailerInfo.Encrypt;
  const enc2 = out.context.trailerInfo; if (enc2.Encrypt) enc2.Encrypt = undefined;
  return out.save({ useObjectStreams: false, updateFieldAppearances: false, addDefaultPage: false });
}
