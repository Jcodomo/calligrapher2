"""Build "Quickhand Signature": an original thin-marker handwriting font.

Every glyph is a set of pen strokes (point lists). Smooth strokes go through a
Catmull-Rom spline; angular ones stay straight. Strokes are inked with a
monoline pen that swells slightly mid-stroke, slanted ~10 degrees, then
unioned with skia-pathops.
"""
import math
import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

PEN = 40          # pen width (felt-tip marker)
WOBBLE = 10       # hand jitter on interior points
SLANT = 0.17      # x shear per unit y
SB = 14           # side bearing (signatures are tight)
XSCALE = 1.0      # letter width multiplier
SEED = 0          # changes the wobble pattern
CURSIVE = False   # add baseline joining strokes so letters connect
JOIN_Y = 120      # height where neighbouring letters meet
JOIN_LEN = 52     # connector length past the letter body

# '!' prefix on a stroke = keep straight segments (corners), otherwise smooth.
G = {
 # ---- lowercase (x-height 280) ----
 "a": [[(200,240),(150,280),(60,240),(30,120),(60,10),(130,10),(200,90)], [(205,280),(198,120),(205,25),(245,0)]],
 "b": [[(40,620),(30,300),(25,0)], [(30,140),(90,260),(170,270),(210,170),(170,40),(90,0),(30,30)]],
 "c": [[(200,240),(150,280),(70,250),(30,140),(60,30),(130,0),(210,40)]],
 "d": [[(200,230),(140,280),(60,240),(30,120),(60,10),(140,20),(200,100)], [(215,620),(205,250),(202,40),(245,0)]],
 "e": [[(40,130),(170,160),(200,230),(150,280),(70,250),(30,140),(60,30),(140,0),(210,40)]],
 "f": [[(220,600),(170,640),(120,600),(100,400),(90,0),(75,-250)], "!", [(20,280),(190,290)]],
 "g": [[(200,240),(150,280),(60,240),(30,140),(60,40),(130,40),(200,110)], [(205,280),(200,0),(180,-200),(110,-260),(40,-220)]],
 "h": [[(40,620),(30,300),(25,0)], [(30,140),(80,250),(150,280),(195,220),(200,100),(215,0)]],
 "i": [[(60,280),(55,120),(75,0)], [(60,385),(66,392)]],
 "j": [[(80,280),(75,0),(55,-200),(0,-260)], [(80,385),(86,392)]],
 "k": ["!", [(40,620),(30,300),(25,0)], "!", [(190,280),(35,120),(200,0)]],
 "l": [[(50,620),(40,300),(45,60),(95,0)]],
 "m": [[(30,280),(25,0)], [(30,190),(80,270),(130,250),(140,0)], [(140,190),(190,270),(245,250),(255,0)]],
 "n": [[(30,280),(25,0)], [(30,190),(90,270),(160,260),(180,150),(190,0)]],
 "o": [[(120,280),(45,240),(25,130),(60,20),(130,0),(195,60),(200,180),(160,270),(118,282)]],
 "p": [[(35,280),(25,-260)], [(30,180),(90,270),(170,265),(205,160),(165,40),(90,10),(30,50)]],
 "q": [[(200,240),(150,280),(60,240),(30,120),(60,10),(130,10),(200,90)], [(205,280),(195,-260)]],
 "r": [[(30,280),(25,0)], [(30,180),(80,260),(140,285),(180,260)]],
 "s": [[(180,250),(120,285),(50,250),(60,170),(150,120),(180,50),(120,0),(30,30)]],
 "t": [[(90,500),(80,200),(85,40),(150,0)], "!", [(20,290),(180,300)]],
 "u": [[(30,280),(25,100),(60,10),(130,10),(190,100)], [(195,280),(190,100),(210,0)]],
 "v": ["!", [(20,280),(100,0),(200,280)]],
 "w": ["!", [(10,280),(70,0),(130,200),(190,0),(250,280)]],
 "x": ["!", [(20,280),(200,0)], "!", [(200,280),(20,0)]],
 "y": [[(20,280),(30,120),(70,20),(130,20),(190,100)], [(200,280),(190,0),(160,-200),(90,-260),(30,-220)]],
 "z": ["!", [(30,280),(200,285),(20,0),(210,10)]],
 # ---- uppercase (cap 600, tall and narrow) ----
 "A": ["!", [(10,0),(130,600),(250,0)], "!", [(60,220),(210,240)]],
 "B": [[(40,600),(30,0)], [(40,600),(170,590),(210,480),(150,330),(40,320)], [(150,330),(230,230),(200,60),(110,0),(30,10)]],
 "C": [[(250,520),(190,600),(100,580),(30,420),(20,200),(70,40),(160,0),(260,60)]],
 "D": [[(40,600),(30,0)], [(30,600),(150,580),(240,450),(250,200),(180,50),(90,0),(20,10)]],
 "E": [[(220,590),(60,600),(40,330),(30,0),(230,10)], "!", [(45,320),(180,320)]],
 "F": ["!", [(230,600),(40,600),(30,0)], "!", [(40,320),(180,320)]],
 "G": [[(250,520),(190,600),(100,580),(30,420),(20,200),(70,40),(160,0),(250,50),(260,250)], "!", [(260,250),(160,250)]],
 "H": [[(40,600),(30,0)], [(230,600),(220,0)], "!", [(35,310),(225,320)]],
 "I": [[(100,600),(90,0)], "!", [(30,600),(170,600)], "!", [(20,0),(160,0)]],
 "J": [[(220,600),(210,100),(160,0),(70,10),(20,100)]],
 "K": ["!", [(40,600),(30,0)], "!", [(230,600),(40,260)], "!", [(110,330),(240,0)]],
 "L": [[(50,600),(40,60),(30,0),(230,10)]],
 "M": ["!", [(20,0),(50,600),(150,200),(250,600),(280,0)]],
 "N": ["!", [(30,0),(40,600),(220,0),(230,600)]],
 "O": [[(140,600),(50,540),(15,330),(40,100),(130,0),(220,60),(260,300),(230,520),(135,602)]],
 "P": [[(40,600),(30,0)], [(40,600),(180,590),(230,470),(180,330),(40,310)]],
 "Q": [[(140,600),(50,540),(15,330),(40,100),(130,0),(220,60),(260,300),(230,520),(135,602)], "!", [(150,120),(270,-40)]],
 "R": [[(40,600),(30,0)], [(40,600),(180,590),(230,470),(180,330),(40,310)], "!", [(120,315),(240,0)]],
 "S": [[(230,540),(160,600),(70,580),(40,470),(110,350),(210,250),(220,100),(140,0),(20,40)]],
 "T": ["!", [(10,600),(270,600)], [(140,600),(130,0)]],
 "U": [[(30,600),(30,150),(80,20),(160,10),(220,120),(230,600)]],
 "V": ["!", [(10,600),(130,0),(250,600)]],
 "W": [[(10,600),(20,200),(60,20),(110,30),(140,300)], [(140,300),(170,30),(220,20),(260,200),(270,600)]],
 "X": ["!", [(20,600),(240,0)], "!", [(240,600),(20,0)]],
 "Y": ["!", [(10,600),(130,300)], "!", [(250,600),(130,300),(120,0)]],
 "Z": ["!", [(30,600),(250,600),(20,0),(260,0)]],
 # ---- punctuation ----
 ".": [[(30,10),(36,16)]],
 ",": [[(40,20),(30,-60)]],
 "-": ["!", [(20,250),(150,255)]],
 "'": [[(40,620),(35,500)]],
}
# Looped / flowing forms used only by the cursive styles.
CURSIVE_G = {
 "b": [[(30,140),(95,330),(115,520),(85,630),(45,610),(30,300),(25,0)], [(30,140),(90,260),(170,270),(210,170),(170,40),(90,0),(30,30)]],
 "h": [[(30,140),(95,330),(115,520),(85,630),(45,610),(30,300),(25,0)], [(30,140),(80,250),(150,280),(195,220),(200,100),(215,0)]],
 "k": [[(30,140),(95,330),(115,520),(85,630),(45,610),(30,300),(25,0)], [(30,120),(120,250),(180,240),(150,170),(40,140),(120,120),(200,0)]],
 "l": [[(0,40),(70,250),(110,500),(85,630),(45,610),(35,300),(45,60),(95,0)]],
 "d": [[(200,230),(140,280),(60,240),(30,120),(60,10),(140,20),(200,100)], [(150,560),(215,620),(205,250),(202,40),(245,0)]],
 "g": [[(200,240),(150,280),(60,240),(30,140),(60,40),(130,40),(200,110)], [(205,280),(200,0),(180,-200),(120,-262),(70,-220),(120,-90),(240,10)]],
 "y": [[(20,280),(30,120),(70,20),(130,20),(190,100)], [(200,280),(190,0),(170,-200),(110,-262),(60,-220),(110,-90),(230,10)]],
 "j": [[(80,280),(75,0),(55,-200),(10,-262),(-20,-210),(50,-80),(150,10)], [(80,385),(86,392)]],
 "f": [[(20,0),(80,250),(150,560),(170,640),(130,630),(100,400),(90,0),(75,-250),(40,-200),(90,-40),(180,20)], "!", [(20,280),(170,290)]],
 "r": [[(20,170),(60,285),(90,245),(125,270),(150,230),(150,120),(160,0)]],
 "e": [[(30,100),(150,170),(185,240),(140,280),(70,250),(30,140),(60,30),(140,0),(210,40)]],
 "s": [[(40,220),(130,290),(110,200),(170,110),(150,30),(80,0),(20,30)]],
 "t": [[(110,520),(90,250),(85,60),(110,0),(170,20)], "!", [(30,290),(190,300)]],
}

NAMES = {".": "period", ",": "comma", "-": "hyphen", "'": "quotesingle"}


def catmull(pts, n=20):
    if len(pts) < 3:
        return pts
    p = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                                    + (-a + 3 * b - 3 * c + d) * t ** 3)
                             for a, b, c, d in zip(p0, p1, p2, p3)))
    out.append(pts[-1])
    return out


def circle(cx, cy, r, n=24):
    return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def ink(pts, smooth):
    """Monoline marker stroke with a slight mid-stroke swell; round caps & joins."""
    line = catmull(pts) if smooth else pts
    if not smooth:  # densify straight segments
        dense = []
        for a, b in zip(line, line[1:]):
            for k in range(12):
                t = k / 12
                dense.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        dense.append(line[-1])
        line = dense
    n = len(line) - 1
    polys = []
    def w(i):
        return PEN * (0.82 + 0.22 * math.sin(math.pi * i / max(n, 1)))
    for i in range(n):
        (x0, y0), (x1, y1) = line[i], line[i + 1]
        dx, dy = x1 - x0, y1 - y0
        l = math.hypot(dx, dy) or 1
        a0, a1 = w(i) / 2, w(i + 1) / 2
        nx, ny = -dy / l, dx / l
        polys.append([(x0 + nx * a0, y0 + ny * a0), (x1 + nx * a1, y1 + ny * a1),
                      (x1 - nx * a1, y1 - ny * a1), (x0 - nx * a0, y0 - ny * a0)])
    caps = [line[0], line[-1]] + ([] if smooth else pts[1:-1])
    for (x, y) in caps:
        polys.append(circle(x, y, w(0) / 2 if (x, y) == line[0] else w(n) / 2 + 0.5))
    return polys


def area(p):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))


def jitter(pts, seed):
    """Deterministic small wobble on interior points so letters feel hand-drawn."""
    out = []
    for i, (x, y) in enumerate(pts):
        if 0 < i < len(pts) - 1:
            h = math.sin(seed * 12.9898 + i * 78.233) * 43758.5453
            r1 = (h - math.floor(h)) * 2 - 1
            h2 = math.sin(seed * 39.346 + i * 11.135) * 24634.6345
            r2 = (h2 - math.floor(h2)) * 2 - 1
            x, y = x + r1 * WOBBLE, y + r2 * WOBBLE
        out.append((x, y))
    return out


def connectors(strokes, ch):
    """Entry/exit strokes that end exactly on the glyph edges at JOIN_Y."""
    pts = [(x * XSCALE, y) for s in strokes if s != "!" for x, y in s]
    xs = [x for x, _ in pts]
    lo, hi = min(xs) - JOIN_LEN, max(xs) + JOIN_LEN
    near = lambda tx, ty: min(pts, key=lambda p: math.hypot(p[0] - tx, (p[1] - ty) * 1.4))
    out = []
    ex = near(max(xs), 0)            # leave from the bottom-right of the letter...
    d = hi - ex[0]                   # ...dip slightly, then sweep up in a long garland
    out.append([ex, (ex[0] + d * 0.3, ex[1] - 6), (ex[0] + d * 0.7, (ex[1] + JOIN_Y) * 0.45), (hi, JOIN_Y)])
    if ch.islower():
        en = near(min(xs), 170)     # arrive at the left side, mid x-height
        out.append([(lo, JOIN_Y), ((lo + en[0]) / 2, (JOIN_Y + en[1]) / 2 + 6), en])
    return out, lo, hi


def glyph_for(strokes, seed=1, ch=""):
    if CURSIVE and ch in CURSIVE_G:
        strokes = CURSIVE_G[ch]
    polys, straight = [], False
    edges = None
    if CURSIVE and ch.isalpha():
        extra, lo, hi = connectors(strokes, ch)
        for e in extra:
            polys += ink(e, smooth=True)
        edges = (lo, hi)
    for s in strokes:
        if s == "!":
            straight = True
            continue
        polys += ink(jitter([(x * XSCALE, y) for x, y in s], seed + SEED + len(polys)), smooth=not straight)
        straight = False
    xs = [x for p in polys for x, _ in p]
    shift = SB - min(xs) if edges is None else -edges[0]
    path = pathops.Path()
    pen = path.getPen()
    for p in polys:
        p = [(x + shift + y * SLANT, y) for x, y in p]
        if area(p) < 0:
            p = p[::-1]
        pen.moveTo((round(p[0][0]), round(p[0][1])))
        for x, y in p[1:]:
            pen.lineTo((round(x), round(y)))
        pen.closePath()
    path.simplify(fix_winding=True)
    tt = TTGlyphPen(None)
    path.draw(tt)
    adv = round(max(xs) - min(xs) + 2 * SB + 6) if edges is None else round(edges[1] - edges[0])
    return tt.glyph(), adv


def build(out="QuickhandSignature-Regular.ttf", style="Regular"):
    names = {ch: NAMES.get(ch, ch) for ch in G}
    order = [".notdef", "space"] + [names[c] for c in G]
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    glyphs = {".notdef": TTGlyphPen(None).glyph(), "space": TTGlyphPen(None).glyph()}
    adv = {".notdef": 400, "space": 170}
    for ch, strokes in G.items():
        glyphs[names[ch]], adv[names[ch]] = glyph_for(strokes, ord(ch), ch)
    fb.setupCharacterMap({32: "space", **{ord(c): names[c] for c in G}})
    fb.setupGlyf(glyphs)
    metrics = {}
    for n in order:
        g = glyphs[n]
        g.recalcBounds(fb.font["glyf"])
        metrics[n] = (adv[n], getattr(g, "xMin", 0))
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=800, descent=-320)
    fb.setupNameTable({"familyName": "Quickhand Signature", "styleName": style,
                       "version": "Version 1.000"})
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-320, usWinAscent=860, usWinDescent=340,
                sCapHeight=600, sxHeight=280)
    fb.setupPost()
    fb.save(out)
    print("wrote", out)


VARIANTS = {
    "Regular": dict(PEN=40, SLANT=0.17, WOBBLE=10, XSCALE=1.0, SEED=0),
    "Fine":    dict(PEN=24, SLANT=0.17, WOBBLE=8,  XSCALE=1.0, SEED=0),
    "Bold":    dict(PEN=58, SLANT=0.17, WOBBLE=10, XSCALE=1.05, SEED=0),
    "Upright": dict(PEN=38, SLANT=0.03, WOBBLE=10, XSCALE=1.0, SEED=3),
    "Loose":   dict(PEN=36, SLANT=0.24, WOBBLE=22, XSCALE=1.1, SEED=7),
    "Narrow":  dict(PEN=34, SLANT=0.20, WOBBLE=9,  XSCALE=0.78, SEED=11),
    "Cursive":     dict(PEN=34, SLANT=0.26, WOBBLE=4, XSCALE=1.08, SEED=5, CURSIVE=True, JOIN_LEN=70),
    "CursiveFine": dict(PEN=22, SLANT=0.26, WOBBLE=4, XSCALE=1.08, SEED=5, CURSIVE=True, JOIN_LEN=70),
}

if __name__ == "__main__":
    for style, params in VARIANTS.items():
        globals().update(dict(CURSIVE=False, JOIN_LEN=52), **params)
        build(f"QuickhandSignature-{style}.ttf", style)
