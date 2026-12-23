"""Builds public/tex from CC0 scans (ambientCG Ground037, Rock023) plus generated water and noise tiles."""
import cv2, numpy as np, os, sys
src = sys.argv[1]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/tex'); os.makedirs(out, exist_ok=True)
def save(n, a, q): cv2.imwrite(f'{out}/{n}.webp', np.clip(a, 0, 255).astype('u1'), [cv2.IMWRITE_WEBP_QUALITY, q])
for n, f in (('ground', 'ground037'), ('rock', 'rock023')):
    a = cv2.imread(f'{src}/{f}_alb_ht.png', -1); r = cv2.imread(f'{src}/{f}_nrm_rgh.png', -1)
    save(n, a[..., :3], 84)
    # Normal in RG, height in B, so one half-size tile carries both.
    m = np.dstack([a[..., 3], r[..., 1], r[..., 2]]); save(n + '-n', cv2.resize(m, (512, 512), interpolation=cv2.INTER_AREA), 88)
rng = np.random.default_rng(4); N = 512
k = np.fft.fftfreq(N) * N; kx, ky = np.meshgrid(k, k); kk = np.hypot(kx, ky); kk[0, 0] = 1
def field(p, lo, hi, aniso=0):
    s = kk ** -p * np.exp(-(lo / kk) ** 2) * np.exp(-(kk / hi) ** 2) * (1 + aniso * (ky / kk) ** 2); s[0, 0] = 0
    f = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * s).real; return f / f.std()
h = field(1.9, 3, 90, 1.2); h = h + .18 * h * h; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)); g = np.hypot(gx, gy).std() * 5
n = np.dstack([128 + h * 38, 128 - gy / g * 127, 128 - gx / g * 127]); cv2.imwrite(f'{out}/water.webp', np.clip(n, 0, 255).astype('u1'), [cv2.IMWRITE_WEBP_QUALITY, 90])
N = 256; k = np.fft.fftfreq(N) * N; kx, ky = np.meshgrid(k, k); kk = np.hypot(kx, ky); kk[0, 0] = 1
def rank(f): r = np.empty(f.size); r[np.argsort(f.ravel())] = np.linspace(0, 255, f.size); return r.reshape(f.shape)
a, b = field(1.7, 1.2, 200), field(1.7, 1.2, 200)
p = rng.random((90, 2)) * N; yy, xx = np.mgrid[:N, :N]; d = np.sort(np.stack([np.hypot((xx - q[0] + N / 2) % N - N / 2, (yy - q[1] + N / 2) % N - N / 2) for q in p]), 0)
w = 255 * np.exp(-(d[1] - d[0]) / 3.0)
cv2.imwrite(f'{out}/noise.png', np.dstack([w, rank(b), rank(a)]).astype('u1'))
