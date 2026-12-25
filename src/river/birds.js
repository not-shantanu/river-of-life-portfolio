import * as THREE from 'three';
import { rng } from '../lib/jsnoise.js';

/** Two loose flocks that glide and beat their wings, always somewhere ahead of the boat. */
export function createBirds(shared, count = 26) {
  const random = rng(11);
  const g = new THREE.InstancedBufferGeometry();
  // Body in the middle, two joints per wing. x is the span, z runs beak to tail.
  const v = [0, 0, -0.32, 0, 0, 0.3, 0.42, 0, -0.1, 0.4, 0, 0.12, 1, 0, 0.1, -0.42, 0, -0.1, -0.4, 0, 0.12, -1, 0, 0.1];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 0, 5, 1, 1, 5, 6, 5, 7, 6]);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seed.set([random(), random(), random(), i < count * 0.6 ? 0 : 1], i * 4);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  const uniforms = { uTime: shared.uTime, uSkyAmbient: shared.uSkyAmbient, uCam: { value: new THREE.Vector3() } };
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime; uniform vec3 uCam; attribute vec4 aSeed; varying float vD;
        void main() {
          float s = aSeed.w;
          float a = uTime * mix(0.05, -0.04, s) + s * 2.6;
          vec2 c = vec2(cos(a), sin(a)) * mix(46.0, 70.0, s);
          vec2 dir = normalize(vec2(-sin(a), cos(a))) * mix(1.0, -1.0, s);
          vec3 slot = (aSeed.xyz - 0.5) * vec3(26.0, 7.0, 26.0);
          slot += vec3(sin(uTime * 0.5 + aSeed.x * 20.0), sin(uTime * 0.7 + aSeed.y * 30.0) * 0.8, cos(uTime * 0.4 + aSeed.z * 20.0)) * 1.4;
          vec3 at = vec3(uCam.x + c.x, mix(17.0, 26.0, s), uCam.z - 95.0 + c.y) + slot;
          float glide = smoothstep(-0.1, 0.5, sin(uTime * 0.6 + aSeed.x * 40.0));
          float beat = sin(uTime * (7.5 + aSeed.y * 2.0) + aSeed.z * 40.0) * mix(0.75, 0.08, glide) + 0.16;
          vec3 p = position; float w = abs(p.x);
          p.y += beat * w * (0.55 + 0.45 * w) ;
          p *= 0.46;
          vec3 f = vec3(dir.x, 0.0, dir.y), r = vec3(-f.z, 0.0, f.x);
          vec3 wp = at + r * p.x + vec3(0.0, p.y, 0.0) - f * p.z;
          vD = distance(wp, uCam);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: 'uniform vec3 uSkyAmbient; varying float vD; void main() { gl_FragColor = vec4(uSkyAmbient * mix(0.12, 0.6, smoothstep(60.0, 260.0, vD)), 1.0); }',
    }),
  );
  mesh.frustumCulled = false;
  return { mesh, update: (camera) => uniforms.uCam.value.copy(camera.position) };
}
