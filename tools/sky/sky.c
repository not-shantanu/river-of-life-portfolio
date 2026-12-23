// Offline sky renderer: physically based atmosphere (Rayleigh, Mie, ozone, multiple scattering) and
// ray-marched volumetric clouds. Each mood becomes one panorama that the site samples for free.
// Build: gcc -O3 -march=native -ffast-math -fopenmp sky.c -o sky -lm
// Usage: ./sky W H out.f32 sunAz sunEl coverage density cirrus mie seed cloudBase cloudTop
// Output: float32 RGB rows, v=0 at the horizon. Layout: u = .5 + (phi + .6 sin phi)/2pi, phi from -Z; elev = 90deg * v^1.5
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v3(float x, float y, float z) { V r = {x, y, z}; return r; }
static inline V add(V a, V b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V mul(V a, V b) { return v3(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline V sc(V a, float s) { return v3(a.x * s, a.y * s, a.z * s); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V vexp(V a) { return v3(expf(a.x), expf(a.y), expf(a.z)); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float ss(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
#define PI 3.14159265f

/* ---- atmosphere, kilometres ---- */
static const float RG = 6360, RT = 6460;
static float MIE = 0.004f;
static V medium(float h, V *rs, float *ms) {
  float dr = expf(-h / 8.f), dm = expf(-h / 1.2f), oz = fmaxf(0, 1 - fabsf(h - 25) / 15);
  *rs = sc(v3(0.005802f, 0.013558f, 0.0331f), dr);
  *ms = MIE * dm;
  return add(add(*rs, sc(v3(1, 1, 1), MIE * 1.11f * dm)), sc(v3(0.00065f, 0.001881f, 0.000085f), oz));
}
static float hitTop(float r, float mu) { return -r * mu + sqrtf(fmaxf(0, r * r * (mu * mu - 1) + RT * RT)); }
static float hitGround(float r, float mu) { float d = r * r * (mu * mu - 1) + RG * RG; if (d < 0 || mu > 0) return -1; return -r * mu - sqrtf(d); }
#define TW 256
#define TH 64
static V TL[TH][TW], ML[32][32];
static V transN(float r, float mu) {
  if (hitGround(r, mu) > 0) return v3(0, 0, 0);
  float L = hitTop(r, mu), dt = L / 60; V od = v3(0, 0, 0), rs; float ms;
  for (int i = 0; i < 60; i++) { float t = (i + .5f) * dt, rr = sqrtf(r * r + t * t + 2 * r * mu * t); od = add(od, sc(medium(rr - RG, &rs, &ms), dt)); }
  return vexp(sc(od, -1));
}
static V bil(V *T, int w, int h, float x, float y) {
  x = cl(x * (w - 1), 0, w - 1.001f); y = cl(y * (h - 1), 0, h - 1.001f); int i = x, j = y; x -= i; y -= j;
  V a = add(sc(T[j * w + i], 1 - x), sc(T[j * w + i + 1], x)), b = add(sc(T[(j + 1) * w + i], 1 - x), sc(T[(j + 1) * w + i + 1], x));
  return add(sc(a, 1 - y), sc(b, y));
}
// mu parametrised with extra resolution near the horizon.
static float muEnc(float mu) { return .5f + .5f * copysignf(sqrtf(fabsf(mu)), mu); }
static V trans(float h, float mu) { return bil(&TL[0][0], TW, TH, muEnc(mu), sqrtf(cl(h / 100, 0, 1))); }
static V multi(float h, float mu) { return bil(&ML[0][0], 32, 32, .5f + .5f * mu, cl(h / 100, 0, 1)); }
static float phR(float c) { return 3 / (16 * PI) * (1 + c * c); }
static float hg(float c, float g) { float k = 1 + g * g - 2 * g * c; return (1 - g * g) / (4 * PI * k * sqrtf(k)); }
static void luts(void) {
#pragma omp parallel for
  for (int j = 0; j < TH; j++) for (int i = 0; i < TW; i++) { float e = i / (TW - 1.f) * 2 - 1; float mu = copysignf(e * e, e), h = j / (TH - 1.f); TL[j][i] = transN(RG + .01f + h * h * 99.9f, mu); }
#pragma omp parallel for
  for (int j = 0; j < 32; j++) for (int i = 0; i < 32; i++) {
    float mus = i / 31.f * 2 - 1, r = RG + .02f + j / 31.f * 99.5f; V L = v3(0, 0, 0), F = v3(0, 0, 0); int N = 64;
    V S = v3(sqrtf(1 - mus * mus), mus, 0);
    for (int k = 0; k < N; k++) {
      float cy = 1 - 2 * (k + .5f) / N, a = k * 2.39996f, sy = sqrtf(1 - cy * cy); V d = v3(cosf(a) * sy, cy, sinf(a) * sy);
      float tg = hitGround(r, cy), Lm = tg > 0 ? tg : hitTop(r, cy), dt = Lm / 20; V T = v3(1, 1, 1);
      for (int s = 0; s < 20; s++) {
        float t = (s + .5f) * dt; V p = v3(d.x * t, r + d.y * t, d.z * t); float rr = sqrtf(dot(p, p)), ms; V rs, e = medium(rr - RG, &rs, &ms);
        V sca = add(rs, v3(ms, ms, ms)), st = vexp(sc(e, -dt)); V in = v3((1 - st.x) / e.x, (1 - st.y) / e.y, (1 - st.z) / e.z); in = mul(mul(in, T), sca);
        F = add(F, sc(in, 1.f / N)); L = add(L, sc(mul(in, trans(rr - RG, dot(p, S) / rr)), 1.f / N / (4 * PI) )); T = mul(T, st);
      }
      if (tg > 0) { V p = v3(d.x * tg, r + d.y * tg, d.z * tg); float m = dot(p, S) / RG; if (m > 0) L = add(L, sc(mul(T, trans(0, m)), m * .2f / PI / N)); }
    }
    ML[j][i] = v3(L.x / (1 - F.x), L.y / (1 - F.y), L.z / (1 - F.z));
  }
}
static V SUN; static const float ILL = 20;
// Radiance gathered along a ray up to `maxd` km; T returns transmittance.
static V scatter(V d, float maxd, V *Tout) {
  float r = RG + .15f, L = hitTop(r, d.y); float tg = hitGround(r, d.y); if (tg > 0) L = tg; if (L > maxd) L = maxd;
  int N = 48; V S = v3(0, 0, 0), T = v3(1, 1, 1); float c = dot(d, SUN), pr = phR(c), pm = .92f * hg(c, .76f) + .08f * hg(c, .93f), prev = 0;
  for (int i = 0; i < N; i++) {
    float f = (i + 1.f) / N, t1 = L * f * f, dt = t1 - prev, t = prev + dt * .5f; prev = t1;
    V p = v3(d.x * t, r + d.y * t, d.z * t); float rr = sqrtf(dot(p, p)), ms; V rs, e = medium(rr - RG, &rs, &ms);
    float mus = dot(p, SUN) / rr; V ts = trans(rr - RG, mus), mm = multi(rr - RG, mus);
    V src = add(mul(ts, add(sc(rs, pr), v3(ms * pm, ms * pm, ms * pm))), mul(mm, add(rs, v3(ms, ms, ms))));
    V st = vexp(sc(e, -dt)); V in = v3((1 - st.x) / e.x, (1 - st.y) / e.y, (1 - st.z) / e.z);
    S = add(S, mul(mul(src, in), T)); T = mul(T, st);
  }
  *Tout = T; return sc(S, ILL);
}

/* ---- noise ---- */
static unsigned hsh(int x, int y, int z, int s) { unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u + s * 1274126177u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2246822519u; return h ^ (h >> 13); }
static float rnd(int x, int y, int z, int s) { return (hsh(x, y, z, s) & 0xffffff) / 16777216.f; }
static int md(int a, int n) { a %= n; return a < 0 ? a + n : a; }
static float grad(int x, int y, int z, int s, float a, float b, float c) { float t = rnd(x, y, z, s) * 2 - 1, p = rnd(x, y, z, s + 91) * 2 * PI, q = sqrtf(1 - t * t); return a * q * cosf(p) + b * q * sinf(p) + c * t; }
static float perlin(float x, float y, float z, int n, int s) {
  int i = floorf(x), j = floorf(y), k = floorf(z); float a = x - i, b = y - j, c = z - k, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10), w = c * c * c * (c * (c * 6 - 15) + 10), r = 0;
  for (int m = 0; m < 8; m++) { int p = m & 1, q = m >> 1 & 1, o = m >> 2; r += (p ? u : 1 - u) * (q ? v : 1 - v) * (o ? w : 1 - w) * grad(md(i + p, n), md(j + q, n), md(k + o, n), s, a - p, b - q, c - o); }
  return r * 1.5f;
}
static float worley(float x, float y, float z, int n, int s) {
  int i = floorf(x), j = floorf(y), k = floorf(z); float m = 9;
  for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) for (int c = -1; c < 2; c++) { int X = md(i + a, n), Y = md(j + b, n), Z = md(k + c, n); float dx = i + a + rnd(X, Y, Z, s) - x, dy = j + b + rnd(X, Y, Z, s + 7) - y, dz = k + c + rnd(X, Y, Z, s + 13) - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
  return 1 - cl(sqrtf(m), 0, 1);
}
#define N3 128
static float *SH, *DT; static int SEED;
static float rem(float v, float a, float b, float c, float d) { return c + (v - a) * (d - c) / (b - a); }
static void noises(void) {
  SH = malloc(N3 * N3 * N3 * 4); DT = malloc(N3 * N3 * N3 * 4);
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < N3; k++) for (int j = 0; j < N3; j++) for (int i = 0; i < N3; i++) {
    float x = i / (float)N3, y = j / (float)N3, z = k / (float)N3, p = 0, a = .5f;
    for (int o = 0; o < 5; o++) { int n = 4 << o; p += a * perlin(x * n, y * n, z * n, n, 5 + o); a *= .55f; }
    p = cl(p * .5f + .5f, 0, 1);
    float w0 = .625f * worley(x * 4, y * 4, z * 4, 4, 21) + .25f * worley(x * 8, y * 8, z * 8, 8, 22) + .125f * worley(x * 16, y * 16, z * 16, 16, 23);
    float pw = rem(p, 0, 1, w0, 1); float w1 = .625f * worley(x * 8, y * 8, z * 8, 8, 31) + .25f * worley(x * 16, y * 16, z * 16, 16, 32) + .125f * worley(x * 32, y * 32, z * 32, 32, 33);
    SH[(k * N3 + j) * N3 + i] = cl(rem(pw, w1 * .55f - .1f, 1, 0, 1), 0, 1);
    DT[(k * N3 + j) * N3 + i] = .55f * worley(x * 6, y * 6, z * 6, 6, 41) + .3f * worley(x * 13, y * 13, z * 13, 13, 42) + .15f * worley(x * 28, y * 28, z * 28, 28, 43);
  }
}
static float tri(const float *T, float x, float y, float z) {
  x *= N3; y *= N3; z *= N3; int i = floorf(x), j = floorf(y), k = floorf(z); float a = x - i, b = y - j, c = z - k;
#define G(p, q, r) T[((((k + r) & 127) * N3 + ((j + q) & 127)) * N3) + ((i + p) & 127)]
  return mixf(mixf(mixf(G(0, 0, 0), G(1, 0, 0), a), mixf(G(0, 1, 0), G(1, 1, 0), a), b), mixf(mixf(G(0, 0, 1), G(1, 0, 1), a), mixf(G(0, 1, 1), G(1, 1, 1), a), b), c);
}
static float fbm2(float x, float y, int s, int oct) { float r = 0, a = .5f; for (int o = 0; o < oct; o++) { r += a * perlin(x, y, 3.7f + o, 4096, s + o); x *= 2.03f; y *= 2.03f; a *= .5f; } return r; }

/* ---- clouds, kilometres ---- */
static float COV, DENS, CIR, BASE, TOP;
static float cloud(V p, int fine) {
  float h = (p.y - BASE) / (TOP - BASE); if (h <= 0 || h >= 1) return 0;
  float w = fbm2(p.x * .11f + SEED * 3.3f, p.z * .11f + SEED, 50, 4) * 1.1f + .5f;
  float big = ss(.2f, .8f, w);
  float cov = cl(COV * (.45f + 1.1f * big), 0, 1);
  float hmax = .35f + .65f * big;                       // small clouds stay low, big ones tower
  float prof = ss(0, .07f, h) * (1 - ss(hmax * .55f, hmax, h));
  float s = tri(SH, p.x / 7.3f, p.y / 7.3f, p.z / 7.3f) * prof;
  float d = rem(s, 1 - cov, 1, 0, 1); if (d <= 0) return 0; d *= cov;
  if (fine) { float e = tri(DT, p.x / 1.7f, p.y / 1.7f, p.z / 1.7f), e2 = tri(DT, p.x / .47f + .3f, p.y / .47f, p.z / .47f); e = e * .7f + e2 * .3f; float f = mixf(1 - e, e, cl(h * 5, 0, 1)); d = rem(d, (1 - f) * .42f, 1, 0, 1); if (d <= 0) return 0; }
  return cl(d * 2.2f, 0, 1) * DENS * (.55f + .9f * h);
}
int main(int c, char **a) {
  int W = atoi(a[1]), H = atoi(a[2]); float az = atof(a[4]) * PI / 180, el = atof(a[5]) * PI / 180;
  COV = atof(a[6]); DENS = atof(a[7]); CIR = atof(a[8]); MIE = atof(a[9]); SEED = atoi(a[10]); BASE = atof(a[11]); TOP = atof(a[12]);
  SUN = v3(sinf(az) * cosf(el), sinf(el), -cosf(az) * cosf(el));
  luts(); noises();
  // Mean sky radiance lights the shaded side of the clouds.
  V amb = v3(0, 0, 0), T; float ws = 0;
  for (int i = 0; i < 64; i++) { float y = (i + .5f) / 64, q = i * 2.39996f, s = sqrtf(1 - y * y); amb = add(amb, sc(scatter(v3(cosf(q) * s, y, sinf(q) * s), 1e4, &T), 1)); ws += 1; } amb = sc(amb, 1 / ws);
  V hor = v3(0, 0, 0); for (int i = 0; i < 16; i++) { float q = i * PI / 8; hor = add(hor, sc(scatter(v3(cosf(q), .06f, sinf(q)), 1e4, &T), 1 / 16.f)); }
  float *O = malloc(W * H * 12);
#pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    float e = PI / 2 * powf((j + .5f) / H, 1.5f), g = ((i + .5f) / W - .5f) * 2 * PI, ph = g / 1.6f;
    for (int k = 0; k < 8; k++) ph -= (ph + .6f * sinf(ph) - g) / (1 + .6f * cosf(ph));
    V d = v3(sinf(ph) * cosf(e), sinf(e), -cosf(ph) * cosf(e)); V L = scatter(d, 1e5, &T); float co = dot(d, SUN);
    // Cirrus: thin wind-combed ice sheet at 9 km.
    if (CIR > 0) {
      float t = 9 / fmaxf(d.y + .02f, .03f), x = d.x * t, z = d.z * t, w = fbm2(x * .05f + 7, z * .05f, 70, 3); float u = x * .8f + z * .6f + w * 9, v = -x * .6f + z * .8f + w * 5;
      float f = fbm2(u * .035f, v * .22f, 80 + SEED, 6), m = fbm2(x * .03f + 20 + SEED, z * .03f, 90, 3); float k = ss(.0f, .55f, f + m * .9f + .06f) * CIR * ss(.02f, .16f, d.y);
      V ts = trans(9, SUN.y - .012f); V q = add(sc(ts, ILL * (.55f * hg(co, .7f) + .10f)), sc(amb, .55f)); V Ta, In = scatter(d, t, &Ta); q = add(mul(q, Ta), In); L = add(sc(L, 1 - k), sc(q, k));
    }
    // Slightly curved layer so distant decks sink towards the horizon.
    float R = 2600, y0 = .15f; float cy = d.y; 
    float hb = R + BASE, ht = R + TOP, r0 = R + y0; float tb = -r0 * cy + sqrtf(r0 * r0 * (cy * cy - 1) + hb * hb), tt = -r0 * cy + sqrtf(r0 * r0 * (cy * cy - 1) + ht * ht);
    float far = 75; if (tb < far) {
      if (tt > far + 15) tt = far + 15; int N = 90 + (int)(110 * (1 - d.y)); float dt = (tt - tb) / N; float jit = rnd(i, j, 3, 9); V S = v3(0, 0, 0); float Tr = 1, dw = 0, dd = 0;
      for (int s = 0; s < N && Tr > .008f; s++) {
        float t = tb + (s + jit) * dt; V p = v3(d.x * t, 0, d.z * t); float px = d.x * t, py = r0 + d.y * t, pz = d.z * t; p.y = sqrtf(px * px + py * py + pz * pz) - R;
        float den = cloud(p, 1); if (den <= 0) continue;
        float od = 0, ls = .035f, tt2 = 0; for (int q = 0; q < 7; q++) { tt2 += ls * .5f; V lp = add(p, sc(SUN, tt2)); od += cloud(lp, q < 4) * ls; tt2 += ls * .5f; ls *= 1.75f; }
        float hh = cl((p.y - BASE) / (TOP - BASE), 0, 1); V tsun = trans(p.y, SUN.y + .012f); float I = 0, A = 1, B = 1, C = 1;
        for (int o = 0; o < 5; o++) { I += A * (.72f * hg(co, .8f * C) + .28f * hg(co, -.25f * C)) * expf(-od * B); A *= .62f; B *= .42f; C *= .55f; }
        float powder = 1 - .55f * expf(-den * .12f - od * 2.f);
        V src = add(sc(tsun, ILL * I * powder * 1.35f), add(sc(amb, (.35f + .75f * hh) * 1.0f), sc(hor, .16f * (1 - hh))));
        float st = expf(-den * dt); S = add(S, sc(src, Tr * (1 - st))); dw += Tr * (1 - st); dd += Tr * (1 - st) * t; Tr *= st;
      }
      if (dw > .001f) { dd /= dw; V Ta, In = scatter(d, dd, &Ta); float al = (1 - Tr) * (1 - ss(far * .55f, far, dd)); V col = add(mul(sc(S, 1 / dw), Ta), In); L = add(sc(L, 1 - al), sc(col, al)); }
    }
    float *o = O + (j * W + i) * 3; o[0] = L.x; o[1] = L.y; o[2] = L.z;
  }
  FILE *f = fopen(a[3], "wb"); fwrite(O, 12, W * H, f); fclose(f);
  V s = sc(trans(.15f, SUN.y), ILL); printf("%g %g %g %g %g %g\n", s.x, s.y, s.z, SUN.x, SUN.y, SUN.z); return 0;
}
