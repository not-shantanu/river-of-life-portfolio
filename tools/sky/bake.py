"""Renders the five chapter skies and writes public/sky/*.webp plus sky.json (sun, ambient, horizon colours)."""
import subprocess, sys, json, os, numpy as np, cv2
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '../../public/sky'); os.makedirs(out, exist_ok=True)
exe = os.environ.get('SKY_BIN', os.path.join(here, 'sky')); W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (4096, 1024)
only = sys.argv[3:] 
# name, sunAz, sunEl, coverage, density, cirrus, mie, seed, base, top, direct sun through cloud, target key
MOODS = [
 ('nanded',   -38, 10, .40, 26, .50, .0080, 3, 1.5, 3.4, 1.0, 1.0),
 ('pune',      24, 46, .82, 30, .20, .0100, 8, 1.1, 4.4, .42, 0.92),
 ('mumbai',    42, 34, .47, 30, .45, .0060, 5, 1.3, 3.9, 1.0, 1.05),
 ('hyderabad', 40, 14, .42, 26, .45, .0090, 12, 1.6, 3.6, 1.0, 1.0),
 ('ocean',     11,  3.0, .37, 24, .70, .0085, 21, 1.4, 3.3, 1.0, 0.86),
]
path = os.path.join(out, 'sky.json'); meta = json.load(open(path)) if os.path.exists(path) else {}
for n, az, el, cov, den, cir, mie, seed, b, t, direct, key in MOODS:
    if only and n not in only: continue
    raw = f'/tmp/{n}.f32'
    r = subprocess.check_output([exe, *map(str, (W, H, raw, az, el, cov, den, cir, mie, seed, b, t))]).split()
    s = np.array(r, float); a = np.fromfile(raw, 'f4').reshape(H, W, 3)
    v = (np.arange(H) + .5) / H; e = np.pi / 2 * v ** 1.5; de = np.pi / 2 * 1.5 * v ** .5 / H
    g = ((np.arange(W) + .5) / W - .5) * 2 * np.pi; ph = g / 1.6
    for _ in range(10): ph -= (ph + .6 * np.sin(ph) - g) / (1 + .6 * np.cos(ph))
    dph = 2 * np.pi / W / (1 + .6 * np.cos(ph))
    w = (np.cos(e) * np.sin(e) * de)[:, None] * dph[None]; irr = (a * w[..., None]).sum((0, 1))
    sun = s[:3] * direct
    lum = lambda c: c @ np.array([.2126, .7152, .0722])
    gain = key * 1.55 / (lum(sun) * max(s[4], .22) + lum(irr)) 
    a *= gain; hor = a[(e > .006) & (e < .055)].mean(0)
    # 32 azimuth samples of horizon colour, uniform in phi.
    ps = (np.arange(32) + .5) / 32 * 2 * np.pi - np.pi; hs = np.stack([np.interp(ps, ph, cv2.GaussianBlur(hor[None].astype('f4'), (0, 0), W / 60, borderType=cv2.BORDER_REFLECT)[0][:, c]) for c in range(3)], 1)
    meta[n] = dict(sun=(sun * gain).tolist(), sunDir=s[3:].tolist(), sky=(irr * gain / np.pi).tolist(), horizon=np.round(hs, 4).tolist())
    rng = np.random.default_rng(1); enc = np.sqrt(a / (a + 1)) * 255 + rng.random(a.shape) - .5
    img = np.clip(enc, 0, 255).astype('u1')[::-1, :, ::-1]
    cv2.imwrite(os.path.join(out, n + '.webp'), img, [cv2.IMWRITE_WEBP_QUALITY, 93])
    small = cv2.resize(img, (1024, 256), interpolation=cv2.INTER_AREA); cv2.imwrite(os.path.join(out, n + '-s.webp'), small, [cv2.IMWRITE_WEBP_QUALITY, 93])
    print(n, 'gain', round(gain, 3), 'sun', meta[n]['sun'], 'sky', meta[n]['sky'], os.path.getsize(os.path.join(out, n + '.webp')) // 1024, 'KB', flush=True)
json.dump(meta, open(path, 'w'))
