import * as THREE from 'three';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs a download up to three times, so one dropped request on a train does not end the visit. */
export async function retry(job, tries = 3, patience = 20000) {
  for (let i = 1; ; i++) {
    try {
      // A stalled download counts as a failed one.
      let late;
      const limit = new Promise((_, no) => (late = setTimeout(() => no(new Error('Download timed out')), patience)));
      return await Promise.race([job(), limit]).finally(() => clearTimeout(late));
    } catch (e) {
      if (i >= tries) throw e;
      await wait(400 * i * i);
    }
  }
}

/** Half floats can be filtered on every WebGL2 device; 32-bit floats cannot on many phones. */
export function toHalf(src, out = new Uint16Array(src.length)) {
  for (let i = 0; i < src.length; i++) out[i] = THREE.DataUtils.toHalfFloat(src[i]);
  return out;
}
