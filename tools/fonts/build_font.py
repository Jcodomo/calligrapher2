"""Build "Stamp Modern" — a high-contrast Didone-style numeral font (0-9 / . - space).

Glyphs are drawn from centerline strokes whose width follows vertical stress
(vertical tangent = thick, horizontal tangent = hairline), plus ball terminals
and bracketed serifs, then unioned with skia-pathops.
"""
import math
import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 1000
CAP = 700          # lining figure height
THICK = 86         # ~12% of cap
THIN = 24          # ~3.5% of cap
ADV = 500          # tabular digit advance (tightened)
N = 90             # samples per stroke


# ---------- primitives -------------------------------------------------------
def width_for(dx, dy, thin=THIN, thick=THICK):
    l = math.hypot(dx, dy) or 1
    return thin + (thick - thin) * (abs(dy) / l) ** 1.6


def stroke(fn, thin=THIN, thick=THICK, n=N, wfn=None):
    """Polygon around centerline fn(t), t in [0,1]."""
    pts = [fn(i / n) for i in range(n + 1)]
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, n)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        w = wfn(i / n, dx, dy) if wfn else width_for(dx, dy, thin, thick)
        nx, ny = -dy / l * w / 2, dx / l * w / 2
        left.append((x + nx, y + ny))
        right.append((x - nx, y - ny))
    return left + right[::-1]


SQ = 2.35  # superellipse exponent: fuller, less pointed bowls


def se(a, rx, ry):
    c, s_ = math.cos(a), math.sin(a)
    return (rx * math.copysign(abs(c) ** (2 / SQ), c), ry * math.copysign(abs(s_) ** (2 / SQ), s_))


def arc(cx, cy, rx, ry, a0, a1):
    def f(t):
        dx, dy = se(math.radians(a0 + (a1 - a0) * t), rx, ry)
        return (cx + dx, cy + dy)
    return f


def arc_pt(cx, cy, rx, ry, a):
    dx, dy = se(math.radians(a), rx, ry)
    return cx + dx, cy + dy


def bez(p0, p1, p2, p3):
    def f(t):
        u = 1 - t
        return tuple(u**3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t**3 * d
                     for a, b, c, d in zip(p0, p1, p2, p3))
    return f


def ellipse(cx, cy, rx, ry, reverse=False, n=120):
    pts = [(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n))
           for i in range(n)]
    return pts[::-1] if reverse else pts


def circle(cx, cy, r):
    return ellipse(cx, cy, r, r, n=48)


def area(poly):
    return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1])) / 2


def ccw(poly):
    return poly if area(poly) > 0 else poly[::-1]


def bracketed_serif(cx, stem_w, half_len, h=26, bracket=34):
    """Flat foot serif with curved brackets into a stem centered at cx."""
    x0, x1 = cx - stem_w / 2, cx + stem_w / 2
    pts = [(cx - half_len, 0), (cx + half_len, 0), (cx + half_len, h)]
    for i in range(13):  # right bracket (concave curve)
        t = i / 12
        a = math.radians(90 * t)
        pts.append((x1 + bracket * (1 - math.sin(a)), h + bracket * (1 - math.cos(a))))
    pts += [(x1, h + bracket + 2), (x0, h + bracket + 2)]
    for i in range(13):  # left bracket (mirror of right)
        a = math.radians(90 * (1 - i / 12))
        pts.append((x0 - bracket * (1 - math.sin(a)), h + bracket * (1 - math.cos(a))))
    pts.append((cx - half_len, h))
    return pts


# ---------- glyphs -----------------------------------------------------------
# Shared design rules so every figure matches:
#   body box x 72..478 (center 275), height 0..700, round overshoot 12
#   THICK on vertical tangents, THIN on horizontal, all balls r=BALL
L, R, CX = 72, 478, 275
TOP, BOT = 712, -12          # outer extremes for round strokes
BALL = 40
SERIF_H = 24


def ring(cx, cy, rx, ry, n=160):
    """Closed stressed stroke on an elliptical centerline -> outer + inner contours."""
    pts = [arc_pt(cx, cy, rx, ry, 360 * i / n) for i in range(n)]
    outer, inner = [], []
    for i, (x, y) in enumerate(pts):
        a, b = pts[i - 1], pts[(i + 1) % n]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        w = width_for(dx, dy)
        nx, ny = dy / l * w / 2, -dx / l * w / 2   # outward for ccw
        outer.append((x + nx, y + ny))
        inner.append((x - nx, y - ny))
    return [ccw(outer), ccw(inner)[::-1]]


def bowl_ellipse(top_outer, bot_outer, left_outer=L, right_outer=R):
    """Centerline params for a bowl whose OUTER edge hits the given extremes."""
    cx = (left_outer + right_outer) / 2
    rx = (right_outer - left_outer) / 2 - THICK / 2
    cy = (top_outer + bot_outer) / 2
    ry = (top_outer - bot_outer) / 2 - THIN / 2
    return cx, cy, rx, ry


def g_zero():
    return ring(*bowl_ellipse(TOP, BOT, L + 6, R - 6))


def g_one():
    x0, x1 = CX - THICK / 2, CX + THICK / 2
    stem = [(x0, 0), (x1, 0), (x1, 712), (x1 - 26, 712), (x0, 670)]
    beak = [(x1 - 26, 712), (x0 + 4, 678), (CX - 130, 598), (CX - 142, 584),
            (CX - 126, 588), (x0 + 4, 640)]
    return [ccw(stem), ccw(beak), ccw(bracketed_serif(CX, THICK, 140, SERIF_H))]


def g_two():
    cx, cy, rx, ry = bowl_ellipse(TOP, 330)
    bowl = stroke(arc(cx, cy, rx, ry, 158, -34))
    p0 = arc_pt(cx, cy, rx, ry, -34)
    q = arc_pt(cx, cy, rx, ry, -40)
    p1 = (p0[0] + (q[0] - p0[0]) * 12, p0[1] + (q[1] - p0[1]) * 12)
    neck = stroke(bez(p0, p1, (200, 160), (L + 24, 22)),
                  wfn=lambda t, dx, dy: 78 - 40 * t)
    base = [(L, 0), (R, 0), (R, 30), (L, 30)]
    spur = [(R - 26, 0), (R, 0), (R, 130), (R - 10, 130)]
    sx, sy = arc_pt(cx, cy, rx, ry, 158)
    ball = circle(sx + 4, sy - BALL * 0.55, BALL)
    return [ccw(p) for p in (bowl, neck, base, spur, ball)]


def lower_bowl_with_ball(top_outer):
    """Shared open lower bowl used by 3 and 5: ends in the same ball bottom-left."""
    cx, cy, rx, ry = bowl_ellipse(top_outer, BOT)
    ex, ey = arc_pt(cx, cy, rx, ry, -150)
    return cx, cy, rx, ry, stroke(arc(cx, cy, rx, ry, 90, -150)), circle(ex + 4, ey + BALL * 0.55, BALL)


def g_three():
    cx, cy, rx, ry = bowl_ellipse(TOP, 384, L + 26, R - 30)
    top = stroke(arc(cx, cy, rx, ry, 158, -90))
    tx_, ty_ = arc_pt(cx, cy, rx, ry, 158)
    tball = circle(tx_ + 4, ty_ - BALL * 0.55, BALL)
    bcx, bcy, brx, bry, bot, bball = lower_bowl_with_ball(408)
    tongue = [(cx - 70, 384), (bcx + 10, 384), (bcx + 10, 384 + THIN), (cx - 70, 384 + THIN)]
    return [ccw(p) for p in (top, tball, bot, bball, tongue)]


def g_four():
    sx = R - 60
    x0, x1 = sx - THICK / 2, sx + THICK / 2
    stem = [(x0, 0), (x1, 0), (x1, 712), (x0, 712)]
    diag = [(x0, 712), (x0 + 30, 712), (L + 26, 214), (L, 214)]
    bar = [(L, 190), (R, 190), (R, 190 + 28), (L, 190 + 28)]
    return [ccw(stem), ccw(diag), ccw(bar), ccw(bracketed_serif(sx, THICK, 110, SERIF_H))]


def g_five():
    top = [(L + 40, 700 - 28), (R - 30, 700 - 28), (R - 16, 690), (R - 6, 722),
           (R - 30, 704), (L + 40, 700)]
    nx = L + 40
    neck = [(nx, 380), (nx + 34, 380), (nx + 34, 700), (nx, 700)]
    cx, cy, rx, ry = bowl_ellipse(470, BOT)
    bowl = stroke(arc(cx, cy, rx, ry, 145, -150))
    ex, ey = arc_pt(cx, cy, rx, ry, -150)
    ball = circle(ex + 4, ey + BALL * 0.55, BALL)
    return [ccw(p) for p in (top, neck, bowl, ball)]


def g_six():
    cx, cy, rx, ry = bowl_ellipse(470, BOT)
    rings = ring(cx, cy, rx, ry)
    lx = L + THICK / 2                       # bowl's left centerline
    srx = 250
    sry = (TOP - THIN / 2) - cy
    end = 74
    stem = stroke(arc(lx + srx, cy, srx, sry, 180, end))
    ex, ey = arc_pt(lx + srx, cy, srx, sry, end)
    ball = circle(ex - 4, ey - BALL * 0.55, BALL)
    return rings + [ccw(stem), ccw(ball)]


def g_seven():
    top = [(L, 700 - 28), (R, 700 - 28), (R, 700), (L, 700)]
    flag = [(L, 700), (L + 26, 700), (L + 26, 610), (L, 600)]
    leg = stroke(bez((R - 8, 690), (350, 480), (240, 260), (230, 40)),
                 wfn=lambda t, dx, dy: THIN + 8 + (THICK - THIN - 8) * t ** 0.7)
    foot = circle(230, 42, THICK / 2)
    return [ccw(p) for p in (top, flag, leg, foot)]


def g_eight():
    return (ring(*bowl_ellipse(TOP, 352, L + 40, R - 40)) +
            ring(*bowl_ellipse(372, BOT, L + 8, R - 8)))


def g_nine():
    return [[(2 * CX - x, 700 - y) for x, y in c] for c in g_six()]


def g_slash():
    ang = math.radians(69)
    y0, y1 = -138, 738
    dx = (y1 - y0) / math.tan(ang)
    w = 34 / math.sin(ang)
    x0 = 22
    return [ccw([(x0, y0), (x0 + w, y0), (x0 + w + dx, y1), (x0 + dx, y1)])]


def g_period():
    return [ccw(circle(140, BALL + 6, BALL + 6))]


def g_hyphen():
    return [ccw([(60, 250), (300, 250), (300, 282), (60, 282)])]



GLYPHS = {
    "zero": ("0", g_zero, ADV), "one": ("1", g_one, ADV), "two": ("2", g_two, ADV),
    "three": ("3", g_three, ADV), "four": ("4", g_four, ADV), "five": ("5", g_five, ADV),
    "six": ("6", g_six, ADV), "seven": ("7", g_seven, ADV), "eight": ("8", g_eight, ADV),
    "nine": ("9", g_nine, ADV), "slash": ("/", g_slash, 350), "period": (".", g_period, 280),
    "hyphen": ("-", g_hyphen, 360),
}


def to_glyph(contours, shift=0):
    path = pathops.Path()
    pen = path.getPen()
    for c in contours:
        pen.moveTo((round(c[0][0] + shift), round(c[0][1])))
        for x, y in c[1:]:
            pen.lineTo((round(x + shift), round(y)))
        pen.closePath()
    path.simplify(fix_winding=True)
    tt = TTGlyphPen(None)
    path.draw(tt)
    return tt.glyph()


def build(out="StampModern-Regular.ttf"):
    order = [".notdef", "space"] + list(GLYPHS)
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    cmap = {32: "space"}
    glyphs = {".notdef": TTGlyphPen(None).glyph(), "space": TTGlyphPen(None).glyph()}
    metrics = {".notdef": (500, 0), "space": (ADV // 2, 0)}
    for name, (ch, fn, adv) in GLYPHS.items():
        cmap[ord(ch)] = name
        shift = (adv - 550) / 2 if adv == ADV else 0
        g = to_glyph(fn(), shift)
        glyphs[name] = g
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    for name, (ch, fn, adv) in GLYPHS.items():
        g = glyphs[name]
        g.recalcBounds(fb.font["glyf"])
        metrics[name] = (adv, getattr(g, "xMin", 0))
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({"familyName": "Stamp Modern", "styleName": "Regular",
                       "version": "Version 1.000"})
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=850, usWinDescent=250,
                sCapHeight=CAP, sxHeight=480)
    fb.setupPost()
    fb.save(out)
    print("wrote", out)


if __name__ == "__main__":
    build()
