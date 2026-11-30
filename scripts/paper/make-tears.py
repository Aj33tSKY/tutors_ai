#!/usr/bin/env python3
"""Writes the torn-paper edge drawings used between landing-page bands to public/paper/ (python3 scripts/paper/make-tears.py).

Every join on the page has its own edge (its own random seed), so no two tears repeat. A drawing is 2800 x 56 and is a coloured sheet
torn along a wandering edge, with a paler fibrous core showing past the colour (uneven width, sometimes thinning out), loose fibre
hairs along the outer edge, and (top joins only) a soft shadow baked in. The solid body runs past the bottom of the image so nothing
shows at its lower edge. Bottom joins are the same drawing flipped by CSS, without a shadow. The closing section also gets a mask of
its own edge (the notes picture is torn by it) and a core-only drawing. Output is deterministic.
"""
import math, random
W, H = 2800, 56

class Edge:
    def __init__(self, seed):
        self.r = random.Random(seed)
        r = self.r
        def lattice(period):
            n = W // period; vals = [r.uniform(-1, 1) for _ in range(n)]
            def f(x):
                t = x / period; i = int(t) % n; j = (i + 1) % n; u = t - int(t); u = u * u * (3 - 2 * u)
                return vals[i] * (1 - u) + vals[j] * u
            return f
        def fractal(ap):
            fs = [(a, lattice(p)) for a, p in ap]; return lambda x: sum(a * f(x) for a, f in fs)
        # amplitudes and scales differ per edge, so some are calm and long, others busy and bitten
        k = r.uniform(.7, 1.4); busy = r.uniform(.6, 1.5)
        base = fractal([(8 * k, r.choice([500, 700, 900])), (5 * k, r.randint(130, 230)), (3.2 * busy, r.randint(40, 70)), (1.6 * busy, r.randint(12, 24)), (.8, 6)])
        rimw = fractal([(5, r.randint(300, 520)), (3.5, r.randint(70, 120)), (2, r.randint(18, 30)), (1, 7)])
        outer = fractal([(2.6, r.randint(55, 90)), (1.6, r.randint(16, 26)), (.9, 7), (.5, 3)])
        self.xs = list(range(0, W + 1, 4))
        bites = [(r.uniform(0, W), r.uniform(5, 18), r.uniform(1.5, 6)) for _ in range(r.randint(22, 46))]
        def bite(x):
            s = 0
            for bx, w, d in bites:
                dx = min(abs(x - bx), W - abs(x - bx))
                if dx < w: s += d * (1 - dx / w) ** 1.6
            return s
        thin = r.randint(5, 9); phase = r.randint(0, thin)
        self.Y1 = [36 + base(x % W) + bite(x) for x in self.xs]
        RW = [max(1.2, 6.8 + 1.5 * rimw(x % W) + (2.4 if (x // 90) % thin == phase else 0)) for x in self.xs]
        self.Y2 = [self.Y1[i] - RW[i] - max(0, outer(self.xs[i] % W)) for i in range(len(self.xs))]
        for a in (self.Y1, self.Y2): a[-1] = a[0]
        self.fib = []
        for _ in range(r.randint(300, 520)):
            i = r.randrange(len(self.xs)); x = self.xs[i]; y = self.Y2[i]
            L = r.uniform(1.5, 6.5); ang = r.uniform(-math.pi * .95, -math.pi * .05) + r.uniform(-.3, .3)
            self.fib.append(f"M{x},{y + 1:.1f}q{L * math.cos(ang) * .5:.1f},{L * math.sin(ang) * .5:.1f} {L * math.cos(ang):.1f},{L * math.sin(ang):.1f}")
        self.spk = []
        for _ in range(r.randint(150, 260)):
            i = r.randrange(len(self.xs)); x = self.xs[i] + r.uniform(-2, 2); y = r.uniform(self.Y2[i], self.Y1[i])
            self.spk.append(f"M{x:.1f},{y:.1f}h.7")
        self.disp = r.randint(1, 9)    # noise seed of the edge filter

    def pts(self, a, dy=0): return " ".join(f"{x},{y + dy:.1f}" for x, y in zip(self.xs, a))
    def rpts(self, a, dy=0): return " ".join(f"{x},{y + dy:.1f}" for x, y in reversed(list(zip(self.xs, a))))
    def defs(self, e):
        return (f'<defs><filter id="f" x="-1%" y="-10%" width="102%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="{e.disp}" result="n"/>'
                '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/><feGaussianBlur stdDeviation=".35"/></filter>'
                '<filter id="s" x="-1%" y="-60%" width="102%" height="220%"><feGaussianBlur stdDeviation="2.2"/></filter>')

def svg_wrap(body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="none">{body}</svg>'
def core_grad(core, op): return f'<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{core}" stop-opacity="{op * .5:.2f}"/><stop offset="1" stop-color="{core}" stop-opacity="{op}"/></linearGradient></defs>'
def details(e, core, hair):
    return (f'<path fill="none" stroke="{hair}" stroke-width=".55" stroke-linecap="round" opacity=".85" d="{"".join(e.fib)}"/>'
            f'<path fill="none" stroke="{hair}" stroke-width="1" stroke-linecap="round" opacity=".7" d="{"".join(e.spk)}"/>'
            f'<polyline fill="none" stroke="{core}" stroke-opacity=".75" stroke-width="1.1" points="{e.pts(e.Y1)}"/>')

def band(e, fill, core, core_op, hair, shadow):
    """A flat coloured sheet torn along the edge. `shadow` None for bottom joins."""
    top = e.pts(e.Y1)
    sh = f'<polygon filter="url(#s)" fill="{shadow}" points="0,72 {e.pts(e.Y2, -1.2)} {W},72"/>' if shadow else ""
    return svg_wrap(e.defs(e) + core_grad(core, core_op) + sh +
        f'<g filter="url(#f)"><polygon fill="url(#g)" points="{top} {e.rpts(e.Y2)}"/><polygon fill="{fill}" points="0,72 {top} {W},72"/>{details(e, core, hair)}</g>')

def fl(body, flip): return f'<g transform="translate(0 {H}) scale(1 -1)">{body}</g>' if flip else body

def mask(e, flip=False):
    return svg_wrap(e.defs(e) + '</defs>' + fl(f'<g filter="url(#f)"><polygon fill="#000" points="0,{H} {e.pts(e.Y1)} {W},{H}"/></g>', flip))

def core_only(e, core, core_op, hair, shadow, flip=False):
    return svg_wrap(e.defs(e) + core_grad(core, core_op) +
        fl(f'<g filter="url(#f)"><polygon fill="url(#g)" points="{e.pts(e.Y1)} {e.rpts(e.Y2)}"/>{details(e, core, hair)}</g>', flip))

LIGHT = dict(core="#e4d3b0", core_op=1, hair="#f2e6cc"); LSH = "rgba(30,14,70,.30)"
DARK = dict(core="#b9a782", core_op=.9, hair="#e6d8b8"); DSH = "rgba(0,0,0,.45)"
FILL = {"grey": ("#f4f2fa", "#1b1334"), "aubergine": ("#291447", "#291447")}
# one edge per join: (file stem, fill colour, with shadow?)
JOINS = [("demo-top", "grey", True, 101), ("demo-bottom", "grey", False, 202), ("lessons-top", "aubergine", True, 303),
         ("lessons-bottom", "aubergine", False, 404), ("how-top", "grey", True, 505)]
for stem, colour, shadowed, seed in JOINS:
    e = Edge(seed)
    for theme, style, shade in (("light", LIGHT, LSH), ("dark", DARK, DSH)):
        fill = FILL[colour][0 if theme == "light" else 1]
        open(f"public/paper/tear-{stem}-{theme}.svg", "w").write(band(e, fill, shadow=shade if shadowed else None, **style))
c = Edge(606)
open("public/paper/tear-cta-mask.svg", "w").write(mask(c))
open("public/paper/tear-cta-core-light.svg", "w").write(core_only(c, shadow=None, **LIGHT))
open("public/paper/tear-cta-core-dark.svg", "w").write(core_only(c, shadow=None, **DARK))

# Patterned bands (the backgrounds are pictures, so their torn edges are masks, not flat fills): lessons (top + bottom) and how (top).
for stem, seed, flip in (("lessons-top", 303, False), ("lessons-bottom", 404, True), ("how-top", 505, False)):
    e = Edge(seed)
    open(f"public/paper/mask-{stem}.svg", "w").write(mask(e, flip))
    open(f"public/paper/core-{stem}-light.svg", "w").write(core_only(e, shadow=None, flip=flip, **LIGHT))
    open(f"public/paper/core-{stem}-dark.svg", "w").write(core_only(e, shadow=None, flip=flip, **DARK))
