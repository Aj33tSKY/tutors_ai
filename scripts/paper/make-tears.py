#!/usr/bin/env python3
"""Writes the torn-paper edge drawings used between landing-page bands to public/paper/ (python3 scripts/paper/make-tears.py).

Each drawing is 2400 x 56 and tiles sideways. It is a coloured sheet torn along a wandering edge, with a paler fibrous paper core
showing past the colour (uneven width, sometimes thinning out), loose fibre hairs along the outer edge, and a soft shadow baked in
(a CSS drop-shadow on the pseudo-element left a faint line where it ended). The solid body runs past the bottom of the image so
nothing shows at its lower edge. Output is deterministic (fixed seed).
"""
import math, random
random.seed(7)
W, H = 2400, 56
def lattice(period):
    n = W // period
    vals = [random.uniform(-1, 1) for _ in range(n)]
    def f(x):
        t = x / period; i = int(t) % n; j = (i + 1) % n; u = t - int(t); u = u * u * (3 - 2 * u)
        return vals[i] * (1 - u) + vals[j] * u
    return f
def fractal(ap):
    fs = [(a, lattice(p)) for a, p in ap]
    return lambda x: sum(a * f(x) for a, f in fs)
base = fractal([(8, 600), (5, 170), (3.2, 52), (1.6, 17), (.8, 6)])
rimw = fractal([(5, 420), (3.5, 90), (2, 23), (1, 7)])
outer = fractal([(2.6, 70), (1.6, 21), (.9, 7), (.5, 3)])
xs = list(range(0, W + 1, 4))
bites = [(random.uniform(0, W), random.uniform(6, 16), random.uniform(2, 5)) for _ in range(34)]
def bite(x):
    s = 0
    for bx, w, d in bites:
        dx = min(abs(x - bx), W - abs(x - bx))
        if dx < w: s += d * (1 - dx / w) ** 1.6
    return s
Y1 = [36 + base(x % W) + bite(x) for x in xs]                                   # edge of the coloured sheet
RW = [max(0.0, 3.4 + rimw(x % W) + (2.4 if (x // 90) % 7 == 3 else 0)) for x in xs]   # width of the exposed core
Y2 = [Y1[i] - RW[i] - max(0, outer(xs[i] % W)) for i in range(len(xs))]         # outer edge of the core
for arr in (Y1, Y2): arr[-1] = arr[0]
pts = lambda a: " ".join(f"{x},{y:.1f}" for x, y in zip(xs, a))
fib = []
for _ in range(420):
    i = random.randrange(len(xs)); x = xs[i]; y = Y2[i]
    L = random.uniform(1.5, 6.5); ang = random.uniform(-math.pi * .95, -math.pi * .05) + random.uniform(-.3, .3)
    fib.append(f"M{x},{y + 1:.1f}q{L * math.cos(ang) * .5:.1f},{L * math.sin(ang) * .5:.1f} {L * math.cos(ang):.1f},{L * math.sin(ang):.1f}")
spk = []
for _ in range(220):
    i = random.randrange(len(xs)); x = xs[i] + random.uniform(-2, 2); y = random.uniform(Y2[i], Y1[i])
    spk.append(f"M{x:.1f},{y:.1f}h.7")
def svg(fill, core, core_op, hair, shadow):
    top = pts(Y1); rev = " ".join(f"{x},{y:.1f}" for x, y in reversed(list(zip(xs, Y2))))
    shade = " ".join(f"{x},{y - 1.2:.1f}" for x, y in zip(xs, Y2))
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="none">
<defs><filter id="f" x="-1%" y="-10%" width="102%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/><feGaussianBlur stdDeviation=".35"/></filter>
<filter id="s" x="-1%" y="-60%" width="102%" height="220%"><feGaussianBlur stdDeviation="2.2"/></filter>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{core}" stop-opacity="{core_op * .5:.2f}"/><stop offset="1" stop-color="{core}" stop-opacity="{core_op}"/></linearGradient></defs>
<polygon filter="url(#s)" fill="{shadow}" points="0,72 {shade} {W},72"/>
<g filter="url(#f)">
<polygon fill="url(#g)" points="{top} {rev}"/>
<polygon fill="{fill}" points="0,72 {top} {W},72"/>
<path fill="none" stroke="{hair}" stroke-width=".55" stroke-linecap="round" opacity=".85" d="{''.join(fib)}"/>
<path fill="none" stroke="{hair}" stroke-width="1" stroke-linecap="round" opacity=".7" d="{''.join(spk)}"/>
<polyline fill="none" stroke="{core}" stroke-opacity=".5" stroke-width=".9" points="{top}"/>
</g></svg>"""
LIGHT = dict(core="#f6f1e8", core_op=.98, hair="#fbf7ef", shadow="rgba(30,14,70,.30)")
DARK = dict(core="#d9cdf0", core_op=.38, hair="#e6dcf7", shadow="rgba(0,0,0,.45)")
for name, fill, style in [("grey-light", "#f4f2fa", LIGHT), ("aubergine", "#291447", LIGHT), ("violet", "#a987f5", LIGHT),
                          ("grey-dark", "#1b1334", DARK), ("aubergine-dark", "#291447", DARK), ("violet-dark", "#a987f5", DARK)]:
    open(f"public/paper/tear-{name}.svg", "w").write(svg(fill, **style))

# Variants for the closing section, whose torn edge must cut through a picture rather than a flat colour:
#   tear-mask.svg  - opaque below the torn line (used as a CSS mask on the panel, so the picture itself is torn)
#   tear-core-*.svg - just the pale paper core, loose hairs and a soft shadow above the line (drawn over the previous section)
def mask_svg():
    top = pts(Y1)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="none">
<defs><filter id="f" x="-1%" y="-10%" width="102%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/><feGaussianBlur stdDeviation=".35"/></filter></defs>
<g filter="url(#f)"><polygon fill="#000" points="0,{H} {top} {W},{H}"/></g></svg>"""
def core_svg(core, core_op, hair, shadow):
    top = pts(Y1); rev = " ".join(f"{x},{y:.1f}" for x, y in reversed(list(zip(xs, Y2))))
    shade = " ".join(f"{x},{y - 1.2:.1f}" for x, y in zip(xs, Y2)); back = " ".join(f"{x},{y:.1f}" for x, y in reversed(list(zip(xs, Y1))))
    shade_hi = " ".join(f"{x},{y - 7:.1f}" for x, y in zip(xs, Y2)); shade_back = " ".join(f"{x},{y - 1:.1f}" for x, y in reversed(list(zip(xs, Y2))))
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="none">
<defs><filter id="f" x="-1%" y="-10%" width="102%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/><feGaussianBlur stdDeviation=".35"/></filter>
<filter id="s" x="-1%" y="-60%" width="102%" height="220%"><feGaussianBlur stdDeviation="2.2"/></filter>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{core}" stop-opacity="{core_op * .5:.2f}"/><stop offset="1" stop-color="{core}" stop-opacity="{core_op}"/></linearGradient></defs>
<polygon filter="url(#s)" fill="{shadow}" points="{shade_hi} {shade_back}"/>
<g filter="url(#f)">
<polygon fill="url(#g)" points="{top} {rev}"/>
<path fill="none" stroke="{hair}" stroke-width=".55" stroke-linecap="round" opacity=".85" d="{''.join(fib)}"/>
<path fill="none" stroke="{hair}" stroke-width="1" stroke-linecap="round" opacity=".7" d="{''.join(spk)}"/>
<polyline fill="none" stroke="{core}" stroke-opacity=".5" stroke-width=".9" points="{top}"/>
</g></svg>"""
open("public/paper/tear-mask.svg", "w").write(mask_svg())
open("public/paper/tear-core-light.svg", "w").write(core_svg(**LIGHT))
open("public/paper/tear-core-dark.svg", "w").write(core_svg(**DARK))
