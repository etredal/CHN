#!/usr/bin/env python3
"""Draw the four picture-book illustrations for 雨夜列车上的陌生人 (hsk5_night_train).

Writes client/src/assets/illustrations/hsk5_night_train/act{1..4}.svg. The scenes use
a simple one-point perspective camera so trains, platforms and corridors recede
properly; everything is seeded, so re-running gives the same pictures.

The reader shows each picture at 16:9 on phones and crops it to 2:1 on wider
screens (about 25px off the top and bottom of the 800x450 canvas), so nothing
important sits at the very top or bottom edge.

    python3 tools/draw_night_train_art.py
"""
import math
import os
import random

W, H = 800, 450
OUT = os.path.join(os.path.dirname(__file__), '..', 'client', 'src', 'assets', 'illustrations', 'hsk5_night_train')


def f(v):
    return f'{v:.1f}'.rstrip('0').rstrip('.')


def pts(points):
    return ' '.join(f'{f(x)},{f(y)}' for x, y in points)


def poly(points, fill, extra=''):
    return f'<polygon points="{pts(points)}" fill="{fill}"{extra}/>'


class Cam:
    """One-point perspective: world X right, Y down, Z away from the viewer (metres)."""

    def __init__(self, cx, cy, focal):
        self.cx, self.cy, self.focal = cx, cy, focal

    def p(self, x, y, z):
        return (self.cx + self.focal * x / z, self.cy + self.focal * y / z)

    def quad_x(self, x, y0, y1, z0, z1):
        """A rectangle in the plane X = x (a wall facing sideways)."""
        return [self.p(x, y0, z0), self.p(x, y0, z1), self.p(x, y1, z1), self.p(x, y1, z0)]

    def quad_y(self, y, x0, x1, z0, z1):
        """A rectangle in the plane Y = y (a floor or ceiling)."""
        return [self.p(x0, y, z0), self.p(x1, y, z0), self.p(x1, y, z1), self.p(x0, y, z1)]

    def quad_z(self, z, x0, x1, y0, y1):
        """A rectangle facing the viewer."""
        a, b = self.p(x0, y0, z), self.p(x1, y1, z)
        return [a, (b[0], a[1]), b, (a[0], b[1])]


def svg(title, defs, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">\n'
            f'  <title>{title}</title>\n  <defs>\n{defs}\n  </defs>\n{body}\n</svg>\n')


def rain(rng, n, angle=-12, color='#b9cdef', ymin=0, ymax=H, lmin=10, lmax=34, op=(0.12, 0.45)):
    out = []
    dx = math.sin(math.radians(angle))
    dy = math.cos(math.radians(angle))
    for _ in range(n):
        x, y = rng.uniform(-40, W + 40), rng.uniform(ymin, ymax)
        length = rng.uniform(lmin, lmax)
        w = 0.6 + (length - lmin) / (lmax - lmin) * 0.9
        out.append(f'<line x1="{f(x)}" y1="{f(y)}" x2="{f(x + dx * length)}" y2="{f(y + dy * length)}" '
                   f'stroke-width="{f(w)}" stroke-opacity="{rng.uniform(*op):.2f}"/>')
    return f'<g stroke="{color}" stroke-linecap="round">' + ''.join(out) + '</g>'


# --------------------------------------------------------------------------- Act I

def act1():
    """虹桥站, midnight: rain on the glass roof, the Z282 sleeper waiting, Lin Zhou hurrying."""
    rng = random.Random(1)
    cam = Cam(585, 205, 330)
    body = []

    defs = '''    <linearGradient id="a1sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#070d1c"/><stop offset=".55" stop-color="#18284a"/><stop offset="1" stop-color="#2b3b63"/>
    </linearGradient>
    <radialGradient id="a1haze" cx=".73" cy=".46" r=".5">
      <stop offset="0" stop-color="#ffd9a0" stop-opacity=".55"/><stop offset=".35" stop-color="#c99a72" stop-opacity=".18"/><stop offset="1" stop-color="#1b2a4a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="a1floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3a4766"/><stop offset=".25" stop-color="#26314c"/><stop offset="1" stop-color="#10172a"/>
    </linearGradient>
    <linearGradient id="a1coach" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e9edf1"/><stop offset=".52" stop-color="#cfd6de"/><stop offset=".53" stop-color="#2f5f9e"/><stop offset=".62" stop-color="#2f5f9e"/><stop offset=".63" stop-color="#b9c2cc"/><stop offset="1" stop-color="#8d97a3"/>
    </linearGradient>
    <linearGradient id="a1coachfade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0d1526" stop-opacity=".35"/><stop offset=".5" stop-color="#0d1526" stop-opacity="0"/><stop offset=".85" stop-color="#1a2848" stop-opacity=".25"/><stop offset="1" stop-color="#1a2848" stop-opacity=".6"/>
    </linearGradient>
    <linearGradient id="a1shade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0a1222" stop-opacity=".05"/><stop offset=".8" stop-color="#0a1222" stop-opacity=".55"/><stop offset="1" stop-color="#0a1222" stop-opacity=".7"/>
    </linearGradient>
    <linearGradient id="a1win" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff0c2"/><stop offset="1" stop-color="#f0a948"/>
    </linearGradient>
    <linearGradient id="a1sign" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#11192b"/><stop offset="1" stop-color="#070b14"/>
    </linearGradient>
    <linearGradient id="a1coat" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#1c2233"/><stop offset=".6" stop-color="#121725"/><stop offset="1" stop-color="#3b3f52"/>
    </linearGradient>
    <filter id="a1blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="a1soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
    <filter id="a1glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="14"/></filter>'''

    body.append(f'<rect width="{W}" height="{H}" fill="url(#a1sky)"/>')

    # The canopy: a vaulted glass roof on steel arches, receding.
    roof_y = -3.9
    for i, z in enumerate([z for z in (2.2, 3.4, 5, 7.5, 11, 16, 24, 36, 55, 85)]):
        a = cam.p(-6, roof_y + 1.6, z)
        b = cam.p(9, roof_y + 1.6, z)
        top = cam.p(1.5, roof_y - 1.2, z)
        w = max(1.2, 14 / z)
        body.append(f'<path d="M{f(a[0])} {f(a[1])} Q{f(top[0])} {f(top[1] - (b[0] - a[0]) * 0.08)} {f(b[0])} {f(b[1])}" '
                    f'fill="none" stroke="#5b6f99" stroke-opacity="{0.35 + 0.5 / (1 + i * 0.4):.2f}" stroke-width="{f(w)}"/>')
    # Glass panels' long ribs running away from the viewer.
    for x in (-5, -2.5, 0, 2.5, 5, 7.5):
        yy = roof_y + 1.6 - (1 - ((x - 1.5) / 7.5) ** 2) * 2.4
        a, b = cam.p(x, yy, 2.2), cam.p(x, yy, 90)
        body.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="#4a5d86" stroke-opacity=".55" stroke-width="2"/>')
    # Water sheeting down the glass, caught by the lamps.
    body.append('<g stroke="#9fb6e2" stroke-opacity=".18" stroke-width="1">' + ''.join(
        f'<line x1="{f(x)}" y1="{f(rng.uniform(0, 40))}" x2="{f(x + rng.uniform(-3, 3))}" y2="{f(rng.uniform(55, 110))}"/>'
        for x in [rng.uniform(0, W) for _ in range(40)]) + '</g>')

    # Warm haze around the far end of the platform.
    body.append(f'<rect width="{W}" height="{H}" fill="url(#a1haze)"/>')

    # Platform floor.
    floor_y = 1.55
    body.append(poly(cam.quad_y(floor_y, -1.9, 12, 1.0, 400), 'url(#a1floor)'))
    # Tactile yellow strip along the edge.
    body.append(poly(cam.quad_y(floor_y, -1.85, -1.45, 1.0, 400), '#d9b24a', ' fill-opacity=".75"'))
    # Floor tile seams.
    seams = []
    for z in (1.6, 2.3, 3.2, 4.4, 6, 8.2, 11.5, 16, 23, 33, 50):
        a, b = cam.p(-1.45, floor_y, z), cam.p(12, floor_y, z)
        seams.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}"/>')
    body.append('<g stroke="#5a6789" stroke-opacity=".3" stroke-width="1">' + ''.join(seams) + '</g>')

    # The train: a blue-and-white sleeper coach, its side in the plane X = -2.1.
    tx = -2.1
    top_y, bot_y = -2.75, 1.35
    z0, z1 = 0.55, 260
    for y0, y1, col in ((top_y, 0.15, '#dfe5ec'), (-2.45, -2.33, '#2f5f9e'), (0.15, 0.5, '#2c5b9a'), (0.5, 0.58, '#e9edf2'), (0.58, bot_y, '#a9b3bf')):
        body.append(poly(cam.quad_x(tx, y0, y1, z0, z1), col))
    # Lamp light falling on the coach from the platform, fading with distance.
    body.append(poly(cam.quad_x(tx, top_y, bot_y, z0, z1), 'url(#a1coachfade)'))
    # Roof curve.
    body.append(poly([cam.p(tx, top_y, z0), cam.p(tx, top_y, z1), cam.p(tx - 0.6, top_y - 0.35, z1), cam.p(tx - 0.6, top_y - 0.35, z0)], '#a7b1be'))
    # Underframe.
    body.append(poly(cam.quad_x(tx + 0.02, bot_y, bot_y + 0.5, z0, z1), '#141a26'))
    # Windows, one sleeper compartment after another; gaps between coaches.
    coach_len, gap = 25.5, 0.9
    zc = -19.0
    win_parts, glow_parts, door_parts, gap_parts = [], [], [], []
    while zc < 200:
        ze = zc + coach_len
        gap_parts.append(poly(cam.quad_x(tx, top_y - 0.2, bot_y + 0.1, ze, ze + gap), '#1b2433'))
        # Door near each end.
        door_parts.append(poly(cam.quad_x(tx, -1.7, 1.2, ze - 2.0, ze - 1.1), '#aab4c0'))
        door_parts.append(poly(cam.quad_x(tx, -1.45, -0.55, ze - 1.9, ze - 1.2), 'url(#a1win)', ' fill-opacity=".8"'))
        z = zc + 1.2
        while z + 1.0 < ze - 2.6:
            lit = rng.random() > 0.22
            q = cam.quad_x(tx, -1.45, -0.35, z, z + 1.05)
            if z > 2.0:
                win_parts.append(poly(q, 'url(#a1win)' if lit else '#2c3850', ' fill-opacity=".92"' if lit else ''))
                if lit and z < 60:
                    glow_parts.append(poly(q, '#ffcf7a'))
            z += 1.7
        zc = ze + gap
    body.extend(win_parts)
    body.extend(door_parts)
    body.extend(gap_parts)
    body.append(f'<g filter="url(#a1blur)" opacity=".55">{"".join(glow_parts)}</g>')
    # Shade the coach towards the camera edge a little.

    # Pillars and lamps down the right of the platform.
    lamps = []
    for z in (2.6, 6.5, 10.4, 14.3, 18.2, 22.1, 30, 38, 46, 54):
        x = 6.4
        a = cam.p(x, -3.9, z)
        b = cam.p(x, floor_y, z)
        w = 0.45 * cam.focal / z
        body.append(f'<rect x="{f(a[0] - w / 2)}" y="{f(a[1])}" width="{f(w)}" height="{f(b[1] - a[1])}" fill="#1a2338"/>')
        body.append(f'<rect x="{f(a[0] - w / 2)}" y="{f(a[1])}" width="{f(w * 0.28)}" height="{f(b[1] - a[1])}" fill="#3b4a6e" opacity=".7"/>')
        # A lamp on the pillar facing the platform.
        lx, ly = cam.p(x - 0.35, -1.2, z)
        lamps.append((lx, ly, cam.focal / z))
        # Its reflection pooling on the wet floor.
        rx, ry = cam.p(x - 0.6, floor_y, z)
        body.append(f'<ellipse cx="{f(rx)}" cy="{f(ry + 2 * cam.focal / z)}" rx="{f(0.22 * cam.focal / z)}" ry="{f(1.0 * cam.focal / z)}" fill="#ffcf85" opacity=".16" filter="url(#a1soft)"/>')
    for lx, ly, s in lamps:
        body.append(f'<circle cx="{f(lx)}" cy="{f(ly)}" r="{f(max(4, s * 1.1))}" fill="#ffcf85" opacity=".35" filter="url(#a1glow)"/>')
        body.append(f'<circle cx="{f(lx)}" cy="{f(ly)}" r="{f(max(1.2, s * 0.14))}" fill="#fff3d0"/>')

    # Platform sign hanging from the roof: Z282 上海虹桥 → 北京南.
    sx0, sy0 = cam.p(1.2, -2.35, 9)
    sx1, sy1 = cam.p(4.4, -1.75, 9)
    hang0, hang1 = cam.p(1.7, -3.8, 9), cam.p(3.9, -3.8, 9)
    sw, sh = sx1 - sx0, sy1 - sy0
    body.append(f'<g stroke="#2d3956" stroke-width="2"><line x1="{f(hang0[0])}" y1="{f(hang0[1])}" x2="{f(hang0[0])}" y2="{f(sy0)}"/>'
                f'<line x1="{f(hang1[0])}" y1="{f(hang1[1])}" x2="{f(hang1[0])}" y2="{f(sy0)}"/></g>')
    body.append(f'<rect x="{f(sx0 - 3)}" y="{f(sy0 - 3)}" width="{f(sw + 6)}" height="{f(sh + 6)}" rx="4" fill="#ff9f43" opacity=".25" filter="url(#a1soft)"/>')
    body.append(f'<rect x="{f(sx0)}" y="{f(sy0)}" width="{f(sw)}" height="{f(sh)}" rx="3" fill="url(#a1sign)" stroke="#39445e"/>')
    fs = sh * 0.42
    body.append(f'<text x="{f(sx0 + sw * 0.05)}" y="{f(sy0 + sh * 0.43)}" font-family="sans-serif" font-weight="700" font-size="{f(fs)}" fill="#ffb347">Z282</text>')
    body.append(f'<text x="{f(sx0 + sw * 0.95)}" y="{f(sy0 + sh * 0.43)}" text-anchor="end" font-family="\'Noto Sans SC\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif" font-size="{f(fs * 0.92)}" fill="#ffd27f">北京南</text>')
    body.append(f'<text x="{f(sx0 + sw * 0.05)}" y="{f(sy0 + sh * 0.86)}" font-family="\'Noto Sans SC\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif" font-size="{f(fs * 0.7)}" fill="#7fd1ff">23:58 开</text>')
    body.append(f'<text x="{f(sx0 + sw * 0.95)}" y="{f(sy0 + sh * 0.86)}" text-anchor="end" font-family="\'Noto Sans SC\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif" font-size="{f(fs * 0.7)}" fill="#7fd1ff">12 车</text>')

    # Reflections of the lit windows streaking across the wet platform.
    refl = []
    z = 1.6
    while z < 40:
        a = cam.p(-1.3, floor_y, z)
        b = cam.p(-1.3 + 2.6, floor_y, z + 0.4)
        refl.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}"/>')
        z += 1.7
    body.append(f'<g stroke="#f0b35c" stroke-opacity=".22" stroke-width="3" filter="url(#a1soft)">{"".join(refl)}</g>')

    # Lin Zhou, hurrying towards the train with his briefcase, coat flapping.
    gx, gy = 470, 420  # feet
    s = 1.0
    fig = f'''<g transform="translate({gx} {gy}) scale({s})">
    <ellipse cx="6" cy="2" rx="46" ry="7" fill="#05080f" opacity=".55"/>
    <path d="M-6 0 l-4 -78 q2 -6 8 -6 l10 0 q6 0 7 6 l6 76 l-10 2 l-7 -62 l-5 62 z" fill="#0c101b"/>
    <path d="M-26 -8 q-2 -2 0 -4 l18 0 l1 6 z" fill="#05070c"/><path d="M14 0 l20 -2 q3 2 0 4 l-20 1 z" fill="#05070c"/>
    <path d="M-20 -150 q12 -10 30 -8 q14 2 18 14 l10 70 q-8 6 -16 -2 l2 22 q-4 18 -34 20 q-24 -2 -30 -14 l10 -44 z" fill="url(#a1coat)"/>
    <path d="M-30 -66 q-10 10 -22 18 l6 6 q14 -8 22 -14" fill="#151a28"/>
    <path d="M22 -146 q12 18 14 52 l-8 6 q-6 -26 -16 -46 z" fill="#1a2030"/>
    <path d="M30 -96 l-2 28 q2 6 8 6 l4 -2 l2 -30 z" fill="#151a28"/>
    <rect x="22" y="-70" width="40" height="30" rx="3" fill="#3a2414"/>
    <rect x="22" y="-70" width="40" height="5" rx="2" fill="#5a3a22"/>
    <path d="M36 -70 v-6 h12 v6" fill="none" stroke="#2a180c" stroke-width="3"/>
    <path d="M-8 -152 q8 -6 18 -4 l-4 12 z" fill="#d9dde6"/>
    <circle cx="4" cy="-170" r="15" fill="#e0b48f"/>
    <path d="M-12 -166 q-4 -26 16 -26 q18 0 16 18 q-4 -8 -14 -8 q-6 2 -8 8 q-1 10 -4 14 q-4 -2 -6 -6 z" fill="#14100d" transform="translate(8 0) scale(-1 1)"/>
    <ellipse cx="11" cy="-168" rx="3" ry="4.5" fill="#c99a76"/>
    <path d="M-10 -172 q-2 6 -6 9 l5 1" fill="#e0b48f" stroke="#b98a68" stroke-width="1"/>
    <path d="M-8 -176 l-6 -1" stroke="#14100d" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M-6 -158 q-4 2 -7 0" stroke="#a87a5a" stroke-width="1.2" fill="none"/>
    <path d="M-20 -150 q12 -10 30 -8 q-12 4 -16 16 l-14 60 l-10 -6 z" fill="#2a3045" opacity=".7"/>
  </g>'''
    # Rim light from the train windows on his left side.
    body.append(fig)
    body.append(f'<path d="M{gx - 22} {gy - 146} q-10 40 -12 86" stroke="#ffc978" stroke-opacity=".55" stroke-width="2.5" fill="none" filter="url(#a1soft)"/>')
    body.append(f'<path d="M{gx - 9} {gy - 183} q-6 6 -6 16" stroke="#ffc978" stroke-opacity=".6" stroke-width="2" fill="none"/>')
    # His reflection in the puddle.
    body.append(f'<g transform="translate({gx} {gy + 4}) scale(1 -0.35)" opacity=".18" filter="url(#a1soft)"><rect x="-25" y="0" width="60" height="160" fill="#0c101b"/></g>')
    # Splashes where the rain hits the platform.
    splashes = []
    for _ in range(70):
        z = rng.uniform(1.4, 30)
        x = rng.uniform(-1.4, 8)
        px, py = cam.p(x, floor_y, z)
        r = 6 / z
        splashes.append(f'<ellipse cx="{f(px)}" cy="{f(py)}" rx="{f(r * 4)}" ry="{f(r)}"/>')
    body.append(f'<g fill="none" stroke="#a9c2ec" stroke-opacity=".35" stroke-width=".8">{"".join(splashes)}</g>')

    # Rain falling through the open sides of the canopy, near and far.
    body.append(rain(rng, 140, lmin=8, lmax=20, op=(0.08, 0.25)))
    body.append(rain(rng, 50, lmin=30, lmax=60, op=(0.12, 0.3), color='#d6e2f7'))

    # Vignette.
    body.append(f'<rect width="{W}" height="{H}" fill="url(#a1vig)"/>')
    defs += '''
    <radialGradient id="a1vig" cx=".55" cy=".5" r=".75">
      <stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#02050c" stop-opacity=".6"/>
    </radialGradient>'''

    return svg('Midnight at Shanghai Hongqiao: rain on the glass roof, the Z282 sleeper to Beijing waiting, '
               'Lin Zhou hurrying along the wet platform with his briefcase', defs, '\n'.join('  ' + b for b in body))


# --------------------------------------------------------------------------- Act II

def act2():
    """The corridor in night mode: Lin Zhou at the folding window, an old man speaking behind him."""
    rng = random.Random(2)
    cam = Cam(500, 200, 300)
    body = []
    defs = """    <linearGradient id="a2sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#050a1a"/><stop offset=".6" stop-color="#14224a"/><stop offset="1" stop-color="#263a6a"/>
    </linearGradient>
    <linearGradient id="a2ceil" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1b1a22"/><stop offset="1" stop-color="#33302f"/>
    </linearGradient>
    <linearGradient id="a2rwall" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#3b2f2a"/><stop offset="1" stop-color="#5d4535"/>
    </linearGradient>
    <linearGradient id="a2lwall" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0" stop-color="#2b2730"/><stop offset="1" stop-color="#4a3f3c"/>
    </linearGradient>
    <linearGradient id="a2floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2b2023"/><stop offset="1" stop-color="#130e10"/>
    </linearGradient>
    <linearGradient id="a2rug" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5a2328"/><stop offset="1" stop-color="#2e1013"/>
    </linearGradient>
    <linearGradient id="a2door" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#6b4b33"/><stop offset="1" stop-color="#8a6243"/>
    </linearGradient>
    <linearGradient id="a2coat" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2a2220"/><stop offset="1" stop-color="#1a1514"/>
    </linearGradient>
    <linearGradient id="a2cardigan" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#5a4a3e"/><stop offset=".55" stop-color="#3a2f28"/><stop offset="1" stop-color="#211a16"/>
    </linearGradient>
    <radialGradient id="a2moonglow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#dfe8ff" stop-opacity=".5"/><stop offset="1" stop-color="#dfe8ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="a2vig" cx=".5" cy=".45" r=".75">
      <stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#040306" stop-opacity=".7"/>
    </radialGradient>
    <filter id="a2blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="a2soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter>
    <filter id="a2glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="10"/></filter>"""

    floor, ceil = 1.6, -0.72
    lx, rx = -0.62, 0.95
    zn, zf = 0.3, 21.0
    win_lo, win_hi = 0.72, -0.34  # Y of the window's bottom and top edges

    # Shell of the corridor.
    body.append(poly(cam.quad_y(ceil, lx, rx, zn, zf), 'url(#a2ceil)'))
    body.append(poly(cam.quad_x(lx, ceil, floor, zn, zf), 'url(#a2lwall)'))
    body.append(poly(cam.quad_x(rx, ceil, floor, zn, zf), 'url(#a2rwall)'))
    body.append(poly(cam.quad_y(floor, lx, rx, zn, zf), 'url(#a2floor)'))
    body.append(poly(cam.quad_y(floor, lx + 0.25, rx - 0.22, zn, zf), 'url(#a2rug)'))
    # Rug border.
    for x in (lx + 0.3, rx - 0.27):
        a, b = cam.p(x, floor, zn), cam.p(x, floor, zf)
        body.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="#b58a4a" stroke-opacity=".35" stroke-width="1.5"/>')
    # The end door with its small window, glowing faintly from the next coach.
    body.append(poly(cam.quad_z(zf, lx, rx, ceil, floor), '#3a2c26'))
    body.append(poly(cam.quad_z(zf - 0.01, -0.15, 0.45, ceil + 0.05, floor), '#5a4030'))
    body.append(poly(cam.quad_z(zf - 0.02, -0.05, 0.35, -0.35, 0.25), '#e8b46a', ' fill-opacity=".75"'))
    ex, ey = cam.p(0.15, -0.05, zf)
    body.append(f'<circle cx="{f(ex)}" cy="{f(ey)}" r="22" fill="#ffc77a" opacity=".35" filter="url(#a2glow)"/>')

    # Windows on the left wall: the night outside, seen through every one of them.
    windows = [(0.36, 0.78)]
    z = 1.0
    while z < zf - 1.5:
        windows.append((z, z + 1.25))
        z += 2.05
    clip = ''.join(poly(cam.quad_x(lx, win_hi, win_lo, a, b), '#000') for a, b in windows)
    defs += f'\n    <clipPath id="a2win">{clip}</clipPath>'
    night = [f'<rect width="{W}" height="{H}" fill="url(#a2sky)"/>']
    for _ in range(200):
        sx, sy = rng.uniform(0, 480), rng.uniform(0, 250)
        night.append(f'<circle cx="{f(sx)}" cy="{f(sy)}" r="{rng.uniform(.4, 1.3):.2f}" fill="#dfe6ff" opacity="{rng.uniform(.3, .9):.2f}"/>')
    night.append('<circle cx="372" cy="150" r="60" fill="url(#a2moonglow)"/><circle cx="372" cy="150" r="11" fill="#f3f5ff"/>'
                 '<circle cx="376" cy="147" r="9" fill="#d9e0f5" opacity=".35"/>')
    # Hills and the dark plain rushing by, a few farm lights streaked by the speed.
    night.append('<path d="M0 222 Q120 205 240 216 T330 206 T410 214 T480 204 V450 H0 Z" fill="#101a33"/>')
    night.append('<path d="M0 240 Q150 232 280 238 T420 232 T480 236 V450 H0 Z" fill="#080d1d"/>')
    for _ in range(16):
        sx, sy = rng.uniform(0, 470), rng.uniform(225, 330)
        night.append(f'<rect x="{f(sx)}" y="{f(sy)}" width="{f(rng.uniform(6, 22))}" height="1.6" rx=".8" fill="#ffcf85" opacity="{rng.uniform(.4, .9):.2f}"/>')
    # Telegraph poles flicking past (motion blurred).
    for x in (250,):
        night.append(f'<rect x="{x}" y="0" width="10" height="450" fill="#060913" opacity=".55" filter="url(#a2blur)"/>')
    body.append(f'<g clip-path="url(#a2win)">{"".join(night)}</g>')
    # Window frames, sills and curtains.
    for i, (a, b) in enumerate(windows):
        q = cam.quad_x(lx, win_hi, win_lo, a, b)
        body.append(f'<polygon points="{pts(q)}" fill="none" stroke="#7a6252" stroke-width="{f(max(1.5, 9 / a))}"/>')
        m0, m1 = cam.p(lx, win_hi, (a + b) / 2), cam.p(lx, win_lo, (a + b) / 2)
        body.append(f'<line x1="{f(m0[0])}" y1="{f(m0[1])}" x2="{f(m1[0])}" y2="{f(m1[1])}" stroke="#7a6252" stroke-width="{f(max(1, 4 / a))}"/>')
        body.append(poly(cam.quad_y(win_lo, lx, lx + 0.12, a - 0.05, b + 0.05), '#a07a55'))
        # Curtains tied back at each side.
        for zz, d in (((a, 1), (b, -1)) if i else ((b, -1),)):
            c = [cam.p(lx + 0.02, win_hi - 0.08, zz - 0.12 * d), cam.p(lx + 0.02, win_hi - 0.08, zz + 0.22 * d),
                 cam.p(lx + 0.04, 0.1, zz + 0.05 * d), cam.p(lx + 0.03, win_lo + 0.1, zz + 0.15 * d), cam.p(lx + 0.02, win_lo + 0.1, zz - 0.12 * d)]
            body.append(poly(c, '#6d2a2c', ' opacity=".9"'))
        # Fold-down seat under the window.
        sz = (a + b) / 2
        body.append(poly(cam.quad_y(1.05, lx, lx + 0.32, sz - 0.25, sz + 0.25), '#2a2224'))
        # Moonlight thrown across the floor and the far wall.
        mq = [cam.p(lx + 0.4, floor, a + 0.5), cam.p(rx, floor, a + 1.1), cam.p(rx, floor, b + 1.1), cam.p(lx + 0.4, floor, b + 0.5)]
        body.append(poly(mq, '#9fb4ff', ' fill-opacity=".09"'))
        wq = [cam.p(rx, 0.1, a + 1.3), cam.p(rx, 0.1, b + 1.3), cam.p(rx, floor, b + 1.1), cam.p(rx, floor, a + 1.1)]
        body.append(poly(wq, '#9fb4ff', ' fill-opacity=".07"'))
    # Handrail along the left wall.
    a, b = cam.p(lx + 0.05, 0.95, zn), cam.p(lx + 0.05, 0.95, zf)
    body.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="#c49a5c" stroke-width="3" stroke-opacity=".8"/>')

    # Compartment doors on the right, one ajar with a warm reading light inside.
    z = 1.6
    k = 0
    while z < zf - 1.2:
        d0, d1 = z, z + 0.75
        body.append(poly(cam.quad_x(rx - 0.005, -0.5, floor, d0, d1), 'url(#a2door)'))
        body.append(poly(cam.quad_x(rx - 0.01, -0.35, 0.25, d0 + 0.12, d1 - 0.12), '#2a1c16', ' fill-opacity=".85"'))
        n = cam.p(rx - 0.01, -0.62, (d0 + d1) / 2)
        body.append(f'<circle cx="{f(n[0])}" cy="{f(n[1])}" r="{f(max(1, 7 / z))}" fill="#e9c27a" opacity=".5"/>')
        if k == 2:
            ajar = cam.quad_x(rx - 0.012, -0.5, floor, d1 - 0.12, d1)
            body.append(poly(ajar, '#ffcf85', ' fill-opacity=".85"'))
            lq = [cam.p(rx, floor, d1 - 0.12), cam.p(rx - 0.9, floor, d1 + 0.2), cam.p(rx - 0.9, floor, d1 + 0.6), cam.p(rx, floor, d1)]
            body.append(poly(lq, '#ffcf85', ' fill-opacity=".18" filter="url(#a2soft)"'))
        z += 2.3
        k += 1
    # Night-mode lamps: small and dim along the ceiling, blue night-lights low on the wall.
    for z in (2.2, 4.6, 7.0, 9.4, 11.8, 14.2, 16.6, 19.0):
        c = cam.p(0.15, ceil, z)
        body.append(f'<ellipse cx="{f(c[0])}" cy="{f(c[1] + 1)}" rx="{f(60 / z)}" ry="{f(10 / z)}" fill="#ffd08a" opacity=".55"/>')
        body.append(f'<ellipse cx="{f(c[0])}" cy="{f(c[1] + 6)}" rx="{f(140 / z)}" ry="{f(40 / z)}" fill="#ffd08a" opacity=".12" filter="url(#a2glow)"/>')
        nl = cam.p(rx - 0.01, 1.35, z + 0.3)
        body.append(f'<circle cx="{f(nl[0])}" cy="{f(nl[1])}" r="{f(max(1, 14 / z))}" fill="#7fb2ff" opacity=".8"/>')
        body.append(f'<circle cx="{f(nl[0])}" cy="{f(nl[1])}" r="{f(60 / z)}" fill="#7fb2ff" opacity=".18" filter="url(#a2glow)"/>')

    # Lin Zhou at the window, hands on the rail, gazing out; his faint reflection in the glass.
    lz = 3.3
    fx, fy = cam.p(lx + 0.34, floor, lz)
    sc = cam.focal / lz / 100  # pixels per centimetre at his depth
    body.append(f'<g transform="translate({f(fx)} {f(fy)}) scale({sc:.3f})">'
                '<ellipse cx="0" cy="0" rx="34" ry="6" fill="#000" opacity=".4"/>'
                '<path d="M-14 0 l-2 -84 h30 l-2 84 h-8 l-4 -70 l-4 70 z" fill="#14111a"/>'
                '<path d="M-22 -150 q22 -12 44 0 l4 70 q-26 8 -54 0 z" fill="#2c3346"/>'
                '<path d="M-22 -148 q-14 10 -24 46 l8 4 q10 -22 20 -30" fill="#262c3d"/>'
                '<path d="M20 -148 q8 14 6 40 l-8 0 l-2 -24" fill="#1d2230"/>'
                '<path d="M-48 -104 l-6 4 l4 6 l8 -4 z" fill="#c99b78"/>'
                '<path d="M-7 -152 h14 v-10 h-14 z" fill="#b8896a"/>'
                '<ellipse cx="0" cy="-174" rx="14" ry="16" fill="#120d0c"/>'
                '<path d="M-14 -172 q-3 10 3 16 q-2 -8 -1 -16 z" fill="#c99b78"/>'
                '<ellipse cx="12" cy="-172" rx="3" ry="5" fill="#b8896a"/>'
                '<path d="M-22 -150 q-14 10 -24 46" stroke="#a9bfff" stroke-width="3" stroke-opacity=".6" fill="none"/>'
                '<path d="M-14 -186 q-6 10 -2 22" stroke="#a9bfff" stroke-width="2.5" stroke-opacity=".6" fill="none"/>'
                '<path d="M-22 -150 q22 -12 44 0" stroke="#a9bfff" stroke-width="2" stroke-opacity=".3" fill="none"/>'
                '</g>')
    rf = cam.p(lx, -0.05, lz - 0.15)
    body.append(f'<ellipse cx="{f(rf[0])}" cy="{f(rf[1])}" rx="7" ry="9" fill="#c9b6a2" opacity=".14" filter="url(#a2soft)"/>')

    # The older man, close behind us on the right, notebook in hand, about to speak.
    oz = 2.05
    ox, oy = cam.p(0.48, floor, oz)
    sc = cam.focal / oz / 100
    body.append(f'<g transform="translate({f(ox)} {f(oy)}) scale({sc:.3f})">'
                '<path d="M-20 -2 l-2 -78 h38 l-1 78 h-12 l-5 -64 l-5 64 z" fill="#161214"/>'
                '<path d="M-30 -140 q30 -16 58 -2 q8 30 6 66 q-34 8 -70 0 q-2 -36 6 -64 z" fill="url(#a2cardigan)"/>'
                '<path d="M-30 -140 q-12 10 -14 44 l-2 22 l10 2 l6 -40" fill="#4a3c32"/>'
                '<path d="M28 -140 q10 6 12 40 l-2 30 l-10 -2 l-2 -40" fill="#2a211c"/>'
                # notebook held at his side
                '<rect x="-56" y="-82" width="16" height="26" rx="2" fill="#6b3a1e" transform="rotate(-8 -48 -70)"/>'
                '<path d="M-44 -82 l-6 0" stroke="#c49a5c" stroke-width="1.2"/>'
                '<path d="M-46 -76 q4 -4 8 0" fill="#d7b294"/>'
                # head, three-quarter from behind, grey hair, glasses arm catching the light
                '<path d="M-8 -146 h18 v-8 h-18 z" fill="#b48a6c"/>'
                '<ellipse cx="0" cy="-168" rx="15" ry="16" fill="#8f8a84"/>'
                '<path d="M-15 -170 q0 -18 15 -18 q15 0 15 18 q0 10 -6 14 q-9 3 -18 0 q-6 -4 -6 -14 z" fill="#b9b6b0"/>'
                '<path d="M-15 -170 q0 -18 15 -18 q6 0 10 4 q-14 0 -20 10 q-4 8 -2 16 q-3 -4 -3 -12 z" fill="#e6e4df"/>'
                '<ellipse cx="-15" cy="-166" rx="3" ry="5" fill="#b48a6c"/>'
                '<path d="M-13 -168 l-6 -1" stroke="#d9b45a" stroke-width="1.4"/>'
                '<path d="M-20 -170 q-3 3 -1 6" stroke="#d9b45a" stroke-width="1.4" fill="none"/>'
                '<path d="M-30 -138 q-10 30 -12 60" stroke="#a9bfff" stroke-width="2.5" stroke-opacity=".45" fill="none"/>'
                '<path d="M-14 -180 q-6 8 -3 18" stroke="#a9bfff" stroke-width="2" stroke-opacity=".5" fill="none"/>'
                '</g>')

    body.append(f'<rect width="{W}" height="{H}" fill="url(#a2vig)"/>')
    return svg('The sleeper-train corridor in night mode: Lin Zhou alone at a window over the dark plain, '
               'an old man with a leather notebook standing behind him', defs, '\n'.join('  ' + b for b in body))


# --------------------------------------------------------------------------- Act III

def scribble(rng, x0, y0, width, lines, gap, color, sw=1.3, op=.75):
    """Rows of handwriting-like strokes, roughly character-sized."""
    out = []
    for r in range(lines):
        y = y0 + r * gap
        x = x0
        end = x0 + width * (rng.uniform(.55, .8) if r == lines - 1 else rng.uniform(.9, 1))
        while x < end:
            cw = gap * rng.uniform(.55, .8)
            d = [f'M{f(x)} {f(y + rng.uniform(-2, 2))}']
            for _ in range(rng.randint(2, 4)):
                d.append(f'l{f(rng.uniform(-.2, 1) * cw * .5)} {f(rng.uniform(-.5, .5) * gap * .6)}')
            out.append(f'<path d="{"".join(d)}"/>')
            if rng.random() < .5:
                xx, yy = x + rng.uniform(0, cw * .6), y - gap * .25
                out.append(f'<path d="M{f(xx)} {f(yy)} v{f(gap * rng.uniform(.3, .55))}"/>')
            x += cw + gap * .18
    return (f'<g fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" '
            f'stroke-opacity="{op}">' + ''.join(out) + '</g>')


def act3():
    """The old man's things on the little table: notebook, a letter never sent, glasses, tea."""
    rng = random.Random(3)
    body = []
    defs = """    <linearGradient id="a3win" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#060a18"/><stop offset="1" stop-color="#16213f"/>
    </linearGradient>
    <linearGradient id="a3table" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#4b2c1b"/><stop offset="1" stop-color="#1f120b"/>
    </linearGradient>
    <radialGradient id="a3pool" cx=".42" cy=".62" r=".6">
      <stop offset="0" stop-color="#ffcf8a" stop-opacity=".55"/><stop offset=".5" stop-color="#e09a55" stop-opacity=".18"/><stop offset="1" stop-color="#e09a55" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="a3leather" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8b5030"/><stop offset="1" stop-color="#4a2512"/>
    </linearGradient>
    <linearGradient id="a3page" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#e9d6a8"/><stop offset=".9" stop-color="#f4e6c2"/><stop offset="1" stop-color="#c9b083"/>
    </linearGradient>
    <linearGradient id="a3page2" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0" stop-color="#e2cd9c"/><stop offset=".9" stop-color="#f1e2bb"/><stop offset="1" stop-color="#c2a878"/>
    </linearGradient>
    <linearGradient id="a3letter" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f2dfae"/><stop offset=".6" stop-color="#e6cc90"/><stop offset="1" stop-color="#c9a865"/>
    </linearGradient>
    <linearGradient id="a3tea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d9b04a" stop-opacity=".55"/><stop offset="1" stop-color="#8a6a1c" stop-opacity=".8"/>
    </linearGradient>
    <linearGradient id="a3glass" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".2" stop-color="#fff" stop-opacity=".05"/><stop offset=".8" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/>
    </linearGradient>
    <radialGradient id="a3vig" cx=".45" cy=".55" r=".75">
      <stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#080402" stop-opacity=".75"/>
    </radialGradient>
    <filter id="a3blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
    <filter id="a3soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.5"/></filter>
    <filter id="a3shadow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="a3paper"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 .45  0 0 0 0 .3  0 0 0 0 .1  0 0 0 .18 0"/>
      <feComposite in2="SourceGraphic" operator="in"/></filter>"""

    # The window behind the table: night streaming past, lights smeared by speed.
    body.append(f'<rect width="{W}" height="{H}" fill="#1a110c"/>')
    body.append('<rect x="40" y="0" width="720" height="190" fill="url(#a3win)"/>')
    streaks = []
    for _ in range(18):
        y = rng.uniform(110, 160)
        x = rng.uniform(20, 760)
        ln = rng.uniform(20, 90)
        col = rng.choice(['#ffcf85', '#ffb26b', '#9cc3ff', '#ffe3a8'])
        streaks.append(f'<rect x="{f(x)}" y="{f(y)}" width="{f(ln)}" height="{f(rng.uniform(1, 2.2))}" rx="1" fill="{col}" opacity="{rng.uniform(.5, .95):.2f}"/>')
    body.append(f'<g filter="url(#a3soft)">{"".join(streaks)}<path d="M40 150 Q200 135 380 148 T760 140 V190 H40 Z" fill="#05070f"/></g>')
    # Reflection of the lamp and of the old man's silhouette in the glass.
    body.append('<ellipse cx="250" cy="70" rx="26" ry="18" fill="#ffcf8a" opacity=".16" filter="url(#a3blur)"/>')
    body.append('<path d="M600 190 q4 -60 40 -70 q-6 -30 18 -36 q24 4 18 34 q34 10 40 72 z" fill="#c9a27a" opacity=".06" filter="url(#a3soft)"/>')
    # Frame and sill.
    body.append('<rect x="34" y="-10" width="732" height="200" rx="14" fill="none" stroke="#5a3b28" stroke-width="12"/>')
    body.append('<rect x="20" y="186" width="760" height="14" rx="4" fill="#6b4630"/>')

    # The table, with lamplight pooling on it.
    body.append('<path d="M-20 200 H820 L860 470 H-60 Z" fill="url(#a3table)"/>')
    grain = []
    for i in range(14):
        y = 205 + i * 18 + rng.uniform(-4, 4)
        grain.append(f'<path d="M-20 {f(y)} Q200 {f(y + rng.uniform(-6, 6))} 400 {f(y + rng.uniform(-4, 8))} T820 {f(y + rng.uniform(-6, 6))}"/>')
    body.append(f'<g fill="none" stroke="#120904" stroke-opacity=".35" stroke-width="1.2">{"".join(grain)}</g>')
    body.append(f'<rect width="{W}" height="{H}" fill="url(#a3pool)"/>')

    # Shadows of the objects.
    first_obj = len(body)
    body.append('<g fill="#0a0503" opacity=".55" filter="url(#a3shadow)">'
                '<path d="M118 270 L392 236 L420 410 L132 452 Z"/>'
                '<path d="M380 250 L610 236 L628 400 L398 420 Z"/>'
                '<ellipse cx="700" cy="330" rx="56" ry="14"/></g>')

    # The leather notebook, lying open.
    body.append('<g transform="rotate(-7 260 340)">'
                '<rect x="96" y="252" width="320" height="196" rx="10" fill="url(#a3leather)"/>'
                '<rect x="104" y="258" width="304" height="184" rx="7" fill="none" stroke="#c08a5a" stroke-opacity=".45" stroke-width="1.5" stroke-dasharray="5 4"/>'
                '<path d="M108 262 h146 v176 h-146 z" fill="url(#a3page)"/>'
                '<path d="M258 262 h146 v176 h-146 z" fill="url(#a3page2)"/>'
                '<rect x="108" y="262" width="296" height="176" fill="#000" filter="url(#a3paper)"/>'
                '<path d="M256 262 v176" stroke="#8a6a44" stroke-width="2"/>'
                '<path d="M254 262 v176" stroke="#5a4028" stroke-opacity=".4" stroke-width="6" filter="url(#a3soft)"/>'
                # ribbon bookmark
                '<path d="M300 438 l6 0 l2 34 l-5 -6 l-5 6 z" fill="#8c1f1f"/>'
                + scribble(rng, 122, 290, 118, 8, 17, '#3a2a1c', 1.05, .55)
                + scribble(rng, 272, 290, 118, 4, 17, '#3a2a1c', 1.05, .55) +
                # a faded photograph tucked into the right page
                '<g transform="rotate(9 340 390)"><rect x="296" y="352" width="92" height="66" fill="#efe6d2"/>'
                '<rect x="302" y="358" width="80" height="54" fill="#8d8272"/>'
                '<path d="M302 398 Q330 388 350 394 T382 392 V412 H302 Z" fill="#5d5448"/>'
                '<circle cx="330" cy="380" r="6" fill="#3c352d"/><path d="M322 400 q8 -16 16 0 z" fill="#3c352d"/>'
                '<circle cx="350" cy="383" r="5" fill="#3c352d"/><path d="M343 400 q7 -13 14 0 z" fill="#3c352d"/>'
                '<rect x="302" y="358" width="80" height="54" fill="#d9b77a" opacity=".25"/></g>'
                '</g>')

    # The yellowed letter, unfolded, its fold lines still there, and its envelope.
    body.append('<g transform="rotate(5 500 320)">'
                '<path d="M388 226 L612 226 L612 412 L388 412 Z" fill="url(#a3letter)"/>'
                '<rect x="388" y="226" width="224" height="186" fill="#000" filter="url(#a3paper)"/>'
                '<path d="M388 288 H612 M388 350 H612" stroke="#a88a52" stroke-opacity=".6" stroke-width="1.2"/>'
                '<path d="M388 289 H612 M388 351 H612" stroke="#fff3d0" stroke-opacity=".4" stroke-width="1"/>'
                # vertical red rules, like old Chinese letter paper
                + ''.join(f'<path d="M{x} 238 V400" stroke="#b5544a" stroke-opacity=".28" stroke-width="1"/>' for x in range(408, 600, 22)) +
                '<path d="M612 226 L612 412 L604 412 Q610 320 604 226 Z" fill="#a88452" opacity=".45"/>'
                + scribble(rng, 404, 250, 190, 8, 19, '#2b2318', 1.1, .62) +
                '<path d="M560 395 q10 -6 22 -2 q-8 6 -22 2" fill="none" stroke="#2b2318" stroke-opacity=".7" stroke-width="1.4"/>'
                '</g>')
    body.append('<g transform="rotate(-14 640 400)">'
                '<rect x="560" y="360" width="170" height="92" rx="2" fill="#e8d3a0"/>'
                '<rect x="560" y="360" width="170" height="92" fill="#000" filter="url(#a3paper)"/>'
                '<path d="M560 360 L645 410 L730 360" fill="none" stroke="#b89a64" stroke-width="1.5"/>'
                '<rect x="690" y="368" width="30" height="36" fill="#b8473a"/><rect x="694" y="372" width="22" height="28" fill="none" stroke="#f3e2b8" stroke-width="1.5"/>'
                '<circle cx="684" cy="392" r="14" fill="none" stroke="#3a2e40" stroke-opacity=".55" stroke-width="1.5"/>'
                '<path d="M664 386 q10 -4 18 0 t18 0 M664 392 q10 -4 18 0 t18 0" fill="none" stroke="#3a2e40" stroke-opacity=".45" stroke-width="1.2"/>'
                '<text x="684" y="395" text-anchor="middle" font-family="serif" font-size="7" fill="#3a2e40" fill-opacity=".6">1994</text>'
                '<rect x="574" y="372" width="54" height="10" fill="none" stroke="#c0453a" stroke-opacity=".5"/>'
                '</g>')

    # Wire-rimmed glasses, folded, catching the lamp.
    body.append('<g transform="translate(470 404) rotate(-6)">'
                '<ellipse cx="0" cy="18" rx="80" ry="10" fill="#0a0503" opacity=".35" filter="url(#a3soft)"/>'
                '<g fill="#fff" fill-opacity=".1"><ellipse cx="-30" cy="0" rx="26" ry="20"/><ellipse cx="30" cy="0" rx="26" ry="20"/></g>'
                '<g fill="none" stroke="#e8c26a" stroke-width="2.6"><ellipse cx="-30" cy="0" rx="26" ry="20"/><ellipse cx="30" cy="0" rx="26" ry="20"/>'
                '<path d="M-6 -4 q6 -8 12 0"/><path d="M-56 -4 L-20 -14 L40 -16"/><path d="M56 -4 L64 -8 L30 -14"/></g>'
                '<path d="M-44 -10 q6 -6 14 -6" stroke="#fff" stroke-opacity=".7" stroke-width="2" fill="none"/>'
                '<path d="M18 -12 q6 -4 12 -4" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none"/>'
                '</g>')

    # A tall glass of green tea in its holder, leaves settled, steam rising.
    body.append('<g transform="translate(700 330)">'
                '<path d="M-30 -112 h60 l-4 108 q-26 8 -52 0 z" fill="url(#a3tea)"/>'
                '<path d="M-30 -112 h60 l-4 108 q-26 8 -52 0 z" fill="url(#a3glass)"/>'
                '<ellipse cx="0" cy="-112" rx="30" ry="6" fill="#e9cf7a" fill-opacity=".35" stroke="#fff" stroke-opacity=".35"/>'
                '<g fill="#5a6a1c" opacity=".8"><ellipse cx="-10" cy="-14" rx="7" ry="3" transform="rotate(20 -10 -14)"/>'
                '<ellipse cx="8" cy="-10" rx="8" ry="3" transform="rotate(-25 8 -10)"/><ellipse cx="-2" cy="-60" rx="6" ry="2.5" transform="rotate(60 -2 -60)"/>'
                '<ellipse cx="12" cy="-84" rx="5" ry="2" transform="rotate(-40 12 -84)"/></g>'
                '<path d="M-26 -108 v96" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>'
                '<path d="M-34 -60 h68 l-4 58 q-30 10 -60 0 z" fill="#8a8f96" fill-opacity=".55"/>'
                '<path d="M-34 -60 h68" stroke="#c9ced6" stroke-width="2"/>'
                '<path d="M34 -52 q22 2 22 22 q0 18 -24 20" fill="none" stroke="#9aa0a8" stroke-width="6"/>'
                '<rect x="-36" y="-122" width="72" height="12" rx="4" fill="#8a8f96"/>'
                '<rect x="-36" y="-124" width="72" height="4" rx="2" fill="#c9ced6"/>'
                '</g>')
    body.append('<g fill="none" stroke="#f3e3c8" stroke-linecap="round" filter="url(#a3soft)">'
                '<path d="M692 196 q-12 -20 4 -38 t2 -40" stroke-opacity=".25" stroke-width="5"/>'
                '<path d="M712 200 q12 -22 -2 -42 t4 -36" stroke-opacity=".18" stroke-width="4"/></g>')

    body[first_obj:] = ['<g transform="translate(0 -16)">' + ''.join(body[first_obj:]) + '</g>']
    # Dust drifting in the lamplight.
    body.append('<g fill="#ffe7b8">' + ''.join(
        f'<circle cx="{f(rng.uniform(160, 560))}" cy="{f(rng.uniform(20, 230))}" r="{rng.uniform(.6, 1.8):.1f}" opacity="{rng.uniform(.2, .6):.2f}"/>'
        for _ in range(26)) + '</g>')
    body.append(f'<rect width="{W}" height="{H}" fill="url(#a3vig)"/>')
    return svg('On the little table by the train window: a worn leather notebook with an old photograph, '
               'a yellowed letter that was never sent and its envelope, wire-rimmed glasses and a glass of tea', defs,
               '\n'.join('  ' + b for b in body))


# --------------------------------------------------------------------------- Act IV

def act4():
    """Dawn breaking through heavy cloud over the North China Plain, the train running on towards Beijing."""
    rng = random.Random(4)
    cam = Cam(400, 262, 520)
    hz = cam.cy
    sunx, suny = 520, 238
    body = []
    defs = f"""    <linearGradient id="a4sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#26335e"/><stop offset=".3" stop-color="#5b5f8e"/><stop offset=".5" stop-color="#c98a7a"/><stop offset=".62" stop-color="#f5b878"/><stop offset=".7" stop-color="#ffe0a0"/>
    </linearGradient>
    <radialGradient id="a4sun" cx="{sunx / W:.3f}" cy="{suny / H:.3f}" r=".55">
      <stop offset="0" stop-color="#fffbe8"/><stop offset=".06" stop-color="#fff1c2" stop-opacity=".95"/><stop offset=".25" stop-color="#ffc977" stop-opacity=".45"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="a4field" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d9b06a"/><stop offset=".25" stop-color="#9a8a48"/><stop offset=".6" stop-color="#5e6230"/><stop offset="1" stop-color="#2f3418"/>
    </linearGradient>
    <linearGradient id="a4mist" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe6b8" stop-opacity="0"/><stop offset=".5" stop-color="#ffe6b8" stop-opacity=".75"/><stop offset="1" stop-color="#ffe6b8" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="a4cloud" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3c3d62"/><stop offset=".7" stop-color="#6a5a74"/><stop offset="1" stop-color="#d8907a"/>
    </linearGradient>
    <linearGradient id="a4side" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#dfe3e6"/><stop offset=".55" stop-color="#c2c8cf"/><stop offset=".56" stop-color="#2d5b98"/><stop offset=".66" stop-color="#2d5b98"/><stop offset=".67" stop-color="#9aa3ad"/><stop offset="1" stop-color="#6c747e"/>
    </linearGradient>
    <radialGradient id="a4vig" cx=".55" cy=".5" r=".8">
      <stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1a0f10" stop-opacity=".45"/>
    </radialGradient>
    <filter id="a4blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
    <filter id="a4soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
    <filter id="a4haze" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5"/></filter>"""

    body.append(f'<rect width="{W}" height="{H}" fill="url(#a4sky)"/>')
    body.append(f'<rect width="{W}" height="{H}" fill="url(#a4sun)"/>')

    # Heavy cloud banks, lit gold along their undersides where the sun breaks through.
    def cloud(cx, cy, w, h, n, seed):
        r = random.Random(seed)
        blobs = []
        for _ in range(n):
            bx = cx + r.uniform(-w / 2, w / 2)
            by = cy + r.uniform(-h / 2, h / 4)
            rr = r.uniform(h * .35, h * .8)
            blobs.append(f'<ellipse cx="{f(bx)}" cy="{f(by)}" rx="{f(rr * 3)}" ry="{f(rr)}"/>')
        return ''.join(blobs)
    body.append('<g fill="url(#a4cloud)" opacity=".95" filter="url(#a4soft)">' + cloud(150, 70, 360, 60, 14, 1) + cloud(700, 60, 300, 55, 12, 2) + '</g>')
    body.append('<g fill="#3e3c60" opacity=".9" filter="url(#a4soft)">' + cloud(330, 30, 420, 50, 12, 3) + '</g>')
    body.append('<g fill="#6c5b77" opacity=".8" filter="url(#a4soft)">' + cloud(170, 150, 300, 26, 10, 4) + cloud(720, 160, 220, 24, 8, 5) + '</g>')
    # Bright rims where the light catches the cloud edges.
    body.append('<g fill="none" stroke="#ffd59a" stroke-linecap="round" filter="url(#a4soft)">'
                '<path d="M260 118 Q340 132 430 120" stroke-width="5" stroke-opacity=".7"/>'
                '<path d="M590 112 Q650 124 740 116" stroke-width="4" stroke-opacity=".6"/>'
                '<path d="M300 172 Q360 180 420 174" stroke-width="3" stroke-opacity=".55"/>'
                '<path d="M600 182 Q650 188 700 184" stroke-width="3" stroke-opacity=".5"/></g>')
    # Rays of light fanning out through the gap.
    rays = []
    for ang in (-150, -132, -118, -100, -84, -66, -50, -34):
        a1, a2 = math.radians(ang - 2.5), math.radians(ang + 2.5)
        L = 700
        rays.append(f'<polygon points="{sunx},{suny} {f(sunx + L * math.cos(a1))},{f(suny + L * math.sin(a1))} {f(sunx + L * math.cos(a2))},{f(suny + L * math.sin(a2))}"/>')
    body.append(f'<g fill="#fff1c8" opacity=".14" filter="url(#a4blur)">{"".join(rays)}</g>')
    body.append(f'<circle cx="{sunx}" cy="{suny}" r="16" fill="#fffdf2"/>')
    body.append(f'<circle cx="{sunx}" cy="{suny}" r="40" fill="#fff3cf" opacity=".5" filter="url(#a4blur)"/>')

    # Birds heading the same way as the train.
    birds = []
    for _ in range(9):
        bx, by, bs = rng.uniform(560, 720), rng.uniform(170, 215), rng.uniform(3, 6)
        birds.append(f'<path d="M{f(bx - bs)} {f(by - bs * .4)} q{f(bs * .5)} {f(bs * .1)} {f(bs)} {f(bs * .45)} q{f(bs * .5)} {f(-bs * .35)} {f(bs)} {f(-bs * .45)}"/>')
    body.append(f'<g fill="none" stroke="#3a2c38" stroke-width="1.3" stroke-linecap="round">{"".join(birds)}</g>')

    # The city on the horizon, faint in the haze: Beijing, nearly there.
    city = []
    x = 470
    while x < 800:
        w = rng.uniform(6, 16)
        h = rng.uniform(4, 22) if rng.random() < .8 else rng.uniform(22, 36)
        city.append(f'<rect x="{f(x)}" y="{f(hz - h)}" width="{f(w)}" height="{f(h + 2)}"/>')
        x += w + rng.uniform(0, 4)
    body.append(f'<g fill="#a98a8e" opacity=".55" filter="url(#a4soft)">{"".join(city)}</g>')

    # Ground: the plain, laid out in long fields running away to the horizon.
    gy = 6.0
    body.append(f'<rect x="0" y="{hz}" width="{W}" height="{H - hz}" fill="url(#a4field)"/>')
    # Field strips in alternating tones.
    for i, x in enumerate(range(-120, 160, 8)):
        if i % 3 == 0:
            q = cam.quad_y(gy, x, x + 8, 8, 2000)
            body.append(poly(q, '#c9a964' if i % 2 else '#5f6a2c', ' fill-opacity=".1"'))
    furrows = []
    for x in range(-160, 200, 3):
        a, b = cam.p(x, gy, 9), cam.p(x, gy, 1500)
        furrows.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}"/>')
    body.append(f'<g stroke="#2b2d14" stroke-opacity=".22" stroke-width="1">{"".join(furrows)}</g>')
    # Sun glinting off wet furrows towards the light.
    glints = []
    for _ in range(60):
        z = rng.uniform(30, 600)
        x = rng.uniform(-20, 80)
        px, py = cam.p(x, gy, z)
        glints.append(f'<ellipse cx="{f(px)}" cy="{f(py)}" rx="{f(260 / z + 1)}" ry=".7"/>')
    body.append(f'<g fill="#ffe9b0" opacity=".55">{"".join(glints)}</g>')

    # Rows of poplars marking the field edges, fading into the haze.
    for z, op in ((900, .35), (420, .5), (230, .7)):
        trees = []
        for x in [rng.uniform(-300, 300) for _ in range(int(40 * 230 / z) + 20)]:
            bx, by = cam.p(x, gy, z)
            if abs(bx - sunx) < 70 and z < 800:
                continue
            th = 520 * rng.uniform(10, 17) / z
            tw = th * rng.uniform(.22, .32)
            trees.append(f'<ellipse cx="{f(bx)}" cy="{f(by - th * .55)}" rx="{f(tw / 2)}" ry="{f(th * .5)}"/>')
            trees.append(f'<rect x="{f(bx - .6)}" y="{f(by - th * .2)}" width="1.2" height="{f(th * .2)}"/>')
        col = '#5b4a52' if z > 400 else '#3e3a30'
        body.append(f'<g fill="{col}" opacity="{op}">{"".join(trees)}</g>')
        my = cam.p(0, gy, z)[1]
        body.append(f'<rect x="0" y="{f(my - 14)}" width="{W}" height="22" fill="url(#a4mist)" opacity=".55"/>')

    # The embankment and track, curving gently away towards the sun.
    def track(t):
        """Centre of the track at distance t along it."""
        return (-30 + t * .28 + 0.0009 * t * t, 5.0, 26 + t)
    emb_l, emb_r = [], []
    for t in range(0, 2000, 20):
        x, y, z = track(t)
        emb_l.append(cam.p(x - 4, gy, z))
        emb_r.append(cam.p(x + 4, gy, z))
    tops_l = [cam.p(track(t)[0] - 2.2, 5.0, track(t)[2]) for t in range(0, 2000, 20)]
    tops_r = [cam.p(track(t)[0] + 2.2, 5.0, track(t)[2]) for t in range(0, 2000, 20)]
    body.append(poly(emb_l + tops_l[::-1], '#4a3f2c'))
    body.append(poly(tops_l + tops_r[::-1], '#7a6a56'))
    # Rails, glinting.
    for off in (-0.72, 0.72):
        rail = [cam.p(track(t)[0] + off, 4.85, track(t)[2]) for t in range(0, 2000, 10)]
        body.append(f'<polyline points="{pts(rail)}" fill="none" stroke="#ffe2a6" stroke-width="1.2" stroke-opacity=".8"/>')
    # Catenary masts along the line.
    masts = []
    for t in range(-20, 1200, 55):
        x, y, z = track(t)
        b = cam.p(x - 3.0, 5.0, z)
        tp = cam.p(x - 3.0, -2.6, z)
        arm = cam.p(x + 0.5, -2.2, z)
        masts.append(f'<line x1="{f(b[0])}" y1="{f(b[1])}" x2="{f(tp[0])}" y2="{f(tp[1])}" stroke-width="{f(max(.6, 160 / z))}"/>')
        masts.append(f'<line x1="{f(tp[0])}" y1="{f(tp[1] + 3 * 30 / z)}" x2="{f(arm[0])}" y2="{f(arm[1])}" stroke-width="{f(max(.5, 90 / z))}"/>')
    wire = [cam.p(track(t)[0] + 0.3, -1.9, track(t)[2]) for t in range(-20, 1400, 10)]

    # The train: coaches as boxes following the curve, lit gold on the side facing the sun.
    coaches = []
    t = 4.0
    n = 0
    while n < 14:
        t0, t1 = t, t + 25.5
        (x0, _, z0), (x1, _, z1) = track(t0), track(t1)
        top, bot = 1.0, 4.7
        near_l0, near_l1 = cam.p(x0 - 1.55, top, z0), cam.p(x1 - 1.55, top, z1)
        side = [cam.p(x0 - 1.55, top, z0), cam.p(x1 - 1.55, top, z1), cam.p(x1 - 1.55, bot, z1), cam.p(x0 - 1.55, bot, z0)]
        roof = [cam.p(x0 - 1.55, top, z0), cam.p(x1 - 1.55, top, z1), cam.p(x1 + 1.55, top, z1), cam.p(x0 + 1.55, top, z0)]
        end = [cam.p(x0 - 1.55, top, z0), cam.p(x0 + 1.55, top, z0), cam.p(x0 + 1.55, bot, z0), cam.p(x0 - 1.55, bot, z0)]
        parts = [poly(end, '#7d8590'), poly(side, 'url(#a4side)'), poly(roof, '#a9b0b9')]
        # Window band reflecting the dawn.
        k = 1.5
        while k < 24:
            ta, tb = t0 + k, t0 + k + 1.1
            (xa, _, za), (xb, _, zb) = track(ta), track(tb)
            parts.append(poly([cam.p(xa - 1.56, 1.9, za), cam.p(xb - 1.56, 1.9, zb), cam.p(xb - 1.56, 2.7, zb), cam.p(xa - 1.56, 2.7, za)], '#ffd78f', ' fill-opacity=".85"'))
            k += 1.8
        parts.append(f'<polyline points="{pts([near_l0, near_l1])}" stroke="#fff4d6" stroke-width="1.4" stroke-opacity=".8"/>')
        coaches.append(''.join(parts))
        t = t1 + 0.5
        n += 1
    # Draw far to near so nearer coaches overlap.
    body.append(f'<g stroke="#2a2830" stroke-opacity=".75">{"".join(m for m in masts[len(masts) // 2:])}</g>')
    body.extend(reversed(coaches))
    body.append(f'<g stroke="#2a2830" stroke-opacity=".85">{"".join(masts)}</g>')
    body.append(f'<polyline points="{pts(wire)}" fill="none" stroke="#2a2830" stroke-opacity=".5" stroke-width=".8"/>')

    # Morning mist lying low over the fields in front.
    body.append(f'<rect x="-40" y="{hz + 6}" width="{W + 80}" height="40" fill="url(#a4mist)" opacity=".5" filter="url(#a4haze)"/>')
    # Foreground: dark grass and seed heads on the bank, backlit.
    grass = []
    for _ in range(170):
        x = rng.uniform(-10, W + 10)
        hgt = rng.uniform(18, 70) * (1.3 if x < 180 or x > 640 else .7)
        lean = rng.uniform(-14, 14)
        grass.append(f'<path d="M{f(x)} {H + 2} q{f(lean * .3)} {f(-hgt * .6)} {f(lean)} {f(-hgt)}"/>')
    body.append(f'<path d="M0 {H} V{H - 38} Q200 {H - 52} 420 {H - 34} T{W} {H - 44} V{H} Z" fill="#1d1d10"/>')
    body.append(f'<g fill="none" stroke="#24230f" stroke-width="2" stroke-linecap="round">{"".join(grass)}</g>')
    tips = []
    for _ in range(40):
        x = rng.uniform(0, W)
        y = H - rng.uniform(40, 80) * (1.3 if x < 180 or x > 640 else .7)
        tips.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="2" ry="5" transform="rotate({rng.uniform(-25, 25):.0f} {f(x)} {f(y)})"/>')
    body.append(f'<g fill="#2b2812">{"".join(tips)}</g>')
    body.append(f'<g fill="none" stroke="#ffd48a" stroke-opacity=".35" stroke-width=".8">{"".join(grass[:60])}</g>')
    body.append(f'<rect width="{W}" height="{H}" fill="url(#a4vig)"/>')
    return svg('Dawn breaking through heavy clouds over the North China Plain: golden light on the fields, '
               'the sleeper train running on towards Beijing', defs, '\n'.join('  ' + b for b in body))


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, draw in (('act1', act1), ('act2', act2), ('act3', act3), ('act4', act4)):
        with open(os.path.join(OUT, f'{name}.svg'), 'w', encoding='utf-8') as fh:
            fh.write(draw())


if __name__ == '__main__':
    main()
