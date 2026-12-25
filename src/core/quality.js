// One place decides how much work the device gets. `?q=low|mid|high` overrides the guess.
const TIERS = {
  low: { name: 'low', dpr: 1.25, msaa: 0, ao: false, shadow: 1024, cascades: 2, grass: 0.3, ssr: 0, near: 38, atlas: 128, rays: false, small: true, pixels: 1.4e6 },
  phone: { name: 'phone', dpr: 1.9, msaa: 2, ao: false, shadow: 1024, cascades: 2, grass: 0.24, ssr: 8, near: 40, atlas: 128, rays: true, small: true, pixels: 1.4e6 },
  mid: { name: 'mid', dpr: 1.5, msaa: 4, ao: true, shadow: 1536, cascades: 2, grass: 0.6, ssr: 14, near: 52, atlas: 192, rays: true, pixels: 3.2e6 },
  high: { name: 'high', dpr: 2, msaa: 4, ao: true, shadow: 2048, cascades: 3, grass: 1, ssr: 22, near: 68, atlas: 256, rays: true, pixels: 4.6e6 },
};

export function detectQuality(gl) {
  const forced = new URLSearchParams(location.search).get('q');
  if (TIERS[forced]) return { ...TIERS[forced] };
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  const touch = matchMedia('(pointer: coarse)').matches;
  if (/swiftshader|llvmpipe|software/.test(gpu)) return { ...TIERS.low };
  if (touch) return { ...(/apple|adreno \(tm\) [78]\d\d|mali-g7[1-9]|immortalis/.test(gpu) ? TIERS.phone : TIERS.low) };
  // Graphics built into the processor share its memory, whatever they are called.
  if (/vega (3|6|7|8|9|10|11)\b|radeon\(tm\) graphics|radeon graphics/.test(gpu)) return { ...TIERS.mid };
  if (/intel.*(hd graphics|iris|intel\(r\) graphics)/.test(gpu)) return { ...TIERS.phone, pixels: 1.8e6 };
  if (/rtx|radeon (rx|pro)|apple m\d|arc\b/.test(gpu)) return { ...TIERS.high };
  return { ...TIERS.mid };
}
