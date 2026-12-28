"""Draws a bank of cumulus clouds as a see-through picture that repeats sideways without a seam.
Usage: clouds.py 1600x480x300 day|dusk out.png seed"""
import sys, struct, zlib
import numpy as np

NX, NY, NZ = [int(v) for v in sys.argv[1].split('x')]
light, out, seed = sys.argv[2], sys.argv[3], int(sys.argv[4])
rng = np.random.default_rng(seed)
u = NX / 1600                       # One unit is a voxel at full size.
F = np.float32

# 1. Heaps of balls, with smaller balls growing on the upper side of larger ones.
balls = []
def grow(c, r, depth):
    balls.append((*c, r))
    if depth == 0:
        return
    for _ in range(rng.integers(6, 10)):
        th, up = rng.uniform(0, 2 * np.pi), rng.uniform(-.15, 1)
        h = np.sqrt(max(0, 1 - up * up))
        d = np.array([h * np.cos(th), up, h * np.sin(th) * .8])
        grow(np.array(c) + d * r * rng.uniform(.72, .95), r * rng.uniform(.42, .66), depth - 1)

HEAPS = [(150, 40, 150), (420, 10, 105), (640, 60, 165), (930, 5, 120), (1130, 35, 150), (1400, 15, 125), (1530, -20, 90),
         (300, -40, 130), (800, -40, 130), (1260, -40, 130), (540, -50, 110), (1020, -50, 110)]
for x, y, r in HEAPS:
    grow(np.array([x + rng.uniform(-20, 20), y, NZ / u / 2 + rng.uniform(-30, 30)]) * u, r * u * rng.uniform(.62, .8), 3)

sdf = np.full((NY, NZ, NX), 60 * u, F)
k = F(16 * u)
for bx, by, bz, r in balls:
    if r < 9 * u:
        continue
    m = r + 30 * u
    y0, y1 = max(0, int(by - m)), min(NY, int(by + m) + 1)
    z0, z1 = max(0, int(bz - m)), min(NZ, int(bz + m) + 1)
    if y0 >= y1 or z0 >= z1:
        continue
    xs = np.arange(int(bx - m), int(bx + m) + 1)
    xi = xs % NX
    d = np.sqrt((np.arange(y0, y1)[:, None, None] - by) ** 2 + (np.arange(z0, z1)[None, :, None] - bz) ** 2
                + (xs[None, None] - bx) ** 2).astype(F) - F(r)
    sub = sdf[y0:y1, z0:z1]
    box = sub[:, :, xi]
    h = np.clip(.5 + .5 * (box - d) / k, 0, 1)
    sub[:, :, xi] = box * (1 - h) + d * h - k * h * (1 - h)
print('balls', len(balls), flush=True)

# 2. Cauliflower detail: cell noise that repeats, at several sizes.
def cells(period, n):
    p = rng.random((n, n, n, 3))
    g = (np.arange(period) + .5) / period * n
    i = np.floor(g).astype(int)
    f = g - i
    best = np.full((period,) * 3, 9., F)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                q = p[np.ix_((i + a) % n, (i + b) % n, (i + c) % n)]
                best = np.minimum(best, ((a + q[..., 0] - f[:, None, None]) ** 2 + (b + q[..., 1] - f[None, :, None]) ** 2
                                         + (c + q[..., 2] - f[None, None]) ** 2).astype(F))
    return np.sqrt(best)

for period, n, amount in ((NX // 5, 7, 17), (NX // 8, 10, 8), (NX // 10, 17, 3.6), (NX // 16, 20, 1.8)):
    vol = cells(period, n)
    vol = vol[np.ix_(np.arange(NY) % period, np.arange(NZ) % period, np.arange(NX) % period)]
    sdf += (vol - F(.45)) * F(amount * u * 1.6)
dens = np.clip(-sdf / F(20 * u), 0, 1).astype(F)
edge = np.minimum(np.arange(NZ), np.arange(NZ)[::-1]) / (12 * u)
dens *= np.clip(edge, 0, 1).astype(F)[None, :, None]    # Nothing is cut off by the front or the back.
del sdf, vol
dens *= F(.075 / u)
print('density', flush=True)

# 3. Light: how much cloud lies between each point and the sun, and between it and the open sky.
def shift(a, sx, sz):
    i, j = int(np.floor(sx)), int(np.floor(sz))
    f, g = F(sx - i), F(sz - j)
    a = np.roll(a, -i, 1) * (1 - f) + np.roll(a, -i - 1, 1) * f
    pad = np.pad(a, ((4, 5), (0, 0)))
    return pad[4 + j:4 + j + NZ] * (1 - g) + pad[5 + j:5 + j + NZ] * g

def through(dx, dz):
    """Optical depth towards a light that moves dx, dz for each step up."""
    tau = np.zeros_like(dens)
    cur = np.zeros((NZ, NX), F)
    step = F(np.sqrt(1 + dx * dx + dz * dz))
    subs = max(1, int(np.ceil(max(abs(dx), abs(dz)))))
    for y in range(NY - 2, -1, -1):
        for s in range(subs):
            d = dens[y + 1] * F(1 - s / subs) + dens[y] * F(s / subs)
            cur = shift(cur + d * step / subs, dx / subs, dz / subs).astype(F)
        tau[y] = cur
    return tau

SUN = {'day': (-.75, -.62), 'dusk': (-2.1, -.75)}[light]
sun = through(*SUN)
print('sun', flush=True)
sky = np.zeros_like(dens)
for a, b in ((0, 0), (1.2, -.4), (-1.2, -.4), (0, -1.5)):
    sky += np.exp(-F(.22) * through(a, b)) / 4
print('sky', flush=True)

# 4. Look at it from the front.
C = {'day': dict(sun=(1.04, 1.02, .985), sky=(.50, .69, 1.0), low=(.66, .82, 1.0), k=(.86, .80)),
     'dusk': dict(sun=(1.12, .70, .50), sky=(.52, .42, .72), low=(.93, .60, .66), k=(1.08, .62))}[light]
rgb = np.zeros((NY, NX, 3), F)
trans = np.ones((NY, NX), F)
hgt = (np.arange(NY) / NY).astype(F)[:, None]
for z in range(NZ):
    a = 1 - np.exp(-dens[:, z])
    t = sun[:, z]
    s = F(.50) * np.exp(-t) + F(.28) * np.exp(-F(.25) * t) + F(.22) * np.exp(-F(.05) * t)
    w = trans * a
    for i in range(3):
        rgb[..., i] += w * (F(C['sun'][i] * C['k'][0]) * s + F(C['sky'][i] * C['k'][1]) * sky[:, z] + F(C['low'][i] * .34) * (1 - hgt * F(.8)))
    trans *= 1 - a
alpha = 1 - trans
rgb /= np.maximum(alpha, 1e-3)[..., None]
rgb = rgb / (1 + np.maximum(rgb - .8, 0) * .55)     # A soft shoulder, so that the brightest parts keep their shape.

px = np.dstack([np.clip(rgb, 0, 1), np.clip(alpha * 1.01, 0, 1)])[::-1]
px = (px * 255 + .5).astype(np.uint8)
raw = b''.join(b'\0' + row.tobytes() for row in px)
def chunk(t, d):
    return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
with open(out, 'wb') as f:
    f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', NX, NY, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))
print('done', flush=True)
