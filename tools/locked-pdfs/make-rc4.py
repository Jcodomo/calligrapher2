# Test files (sample data only): RC4 encryption by pypdf, and an independent RC4-128 encryptor for a PDF whose objects
# are in compressed object streams (pypdf cannot write those). Owner password only: the files open without a password.
import hashlib, re, sys, os
from pypdf import PdfReader, PdfWriter

here = os.path.dirname(os.path.abspath(__file__))
P = lambda n: os.path.join(here, n)

for alg, name in (("RC4-128", "rc4-128.pdf"), ("RC4-40", "rc4-40.pdf")):
    r = PdfReader(P("plain.pdf")); w = PdfWriter(clone_from=r)
    w.encrypt(user_password="", owner_password="own3r", algorithm=alg, permissions_flag=-3904)
    with open(P(name), "wb") as f: w.write(f)

PAD = bytes([0x28,0xBF,0x4E,0x5E,0x4E,0x75,0x8A,0x41,0x64,0x00,0x4E,0x56,0xFF,0xFA,0x01,0x08,0x2E,0x2E,0x00,0xB6,0xD0,0x68,0x3E,0x80,0x2F,0x0C,0xA9,0xFE,0x64,0x53,0x69,0x7A])
def rc4(key, data):
    S = list(range(256)); j = 0
    for i in range(256): j = (j + S[i] + key[i % len(key)]) & 255; S[i], S[j] = S[j], S[i]
    out = bytearray(); i = j = 0
    for b in data: i = (i + 1) & 255; j = (j + S[i]) & 255; S[i], S[j] = S[j], S[i]; out.append(b ^ S[(S[i] + S[j]) & 255])
    return bytes(out)
md5 = lambda b: hashlib.md5(b).digest()
ID0 = bytes.fromhex("0123456789abcdeffedcba9876543210"); P_VAL = -3904; N = 16
# O (algorithm 3), owner "own3r", user ""
k = md5((b"own3r" + PAD)[:32])
for _ in range(50): k = md5(k[:N])
k = k[:N]; O = rc4(k, PAD)
for i in range(1, 20): O = rc4(bytes(b ^ i for b in k), O)
# file key (algorithm 2) and U (algorithm 5)
h = md5(PAD + O + (P_VAL & 0xffffffff).to_bytes(4, "little") + ID0)
for _ in range(50): h = md5(h[:N])
key = h[:N]
U = rc4(key, md5(PAD + ID0))
for i in range(1, 20): U = rc4(bytes(b ^ i for b in key), U)
U = U + bytes(16)

src = open(P("objstm.pdf"), "rb").read()
out = bytearray(src)
# encrypt every stream except the cross-reference stream; RC4 keeps lengths, so offsets stay valid
for m in re.finditer(rb"(\d+) (\d+) obj\s*<<(.*?)>>\s*stream\r?\n", src, re.S):
    n, g, d = int(m.group(1)), int(m.group(2)), m.group(3)
    if b"/XRef" in d: continue
    L = int(re.search(rb"/Length (\d+)", d).group(1)); a = m.end()
    ok = md5(key + n.to_bytes(3, "little") + g.to_bytes(2, "little"))[:min(N + 5, 16)]
    out[a:a + L] = rc4(ok, src[a:a + L])
# a direct Encrypt dictionary and the ID go into the cross-reference stream's dictionary (it starts where it did)
s = bytes(out); x = re.search(rb"(\d+ \d+ obj\s*<<)([^>]*?/Type /XRef)", s)
enc = b"/Encrypt << /Filter /Standard /V 2 /R 3 /Length 128 /P " + str(P_VAL).encode() + b" /O <" + O.hex().encode() + b"> /U <" + U.hex().encode() + b"> >> /ID [<" + ID0.hex().encode() + b"> <" + ID0.hex().encode() + b">] "
s = s[:x.end(1)] + enc + s[x.end(1):]
open(P("objstm-rc4.pdf"), "wb").write(s)
print("made", [f for f in os.listdir(here) if f.endswith(".pdf")])
