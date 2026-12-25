import * as THREE from 'three';
import { heightGLSL } from './land.js';

export const VIEWS = 8;

/**
 * Photographs every tree from eight sides into one atlas (colour + normals) when the site starts.
 * Past the near range a tree becomes a single card that picks the right photograph and is still lit
 * and shaded by the real sun, so a whole forest costs a handful of triangles per tree.
 */
export function bakeImpostors(renderer, trees, cell) {
  const rows = trees.length;
  const make = () => {
    const t = new THREE.WebGLRenderTarget(cell * VIEWS, cell * rows, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter });
    t.texture.colorSpace = THREE.NoColorSpace;
    t.texture.anisotropy = 4;
    t.texture.generateMipmaps = false;
    return t;
  };
  const color = make();
  const normal = make();
  // Each view is drawn into one small antialiased target and copied across. Antialiasing the whole
  // atlas would hold hundreds of megabytes that phones do not have.
  const stamp = new THREE.WebGLRenderTarget(cell, cell, { samples: 4 });
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { t: { value: stamp.texture } },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv); }',
    }),
  );
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene().add(quad);
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const shader = (card, mode) =>
    new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, tint: { value: new THREE.Color(1, 1, 1) } },
      defines: { MODE: mode, ...(card ? { CARD: '' } : {}) },
      side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 color; varying vec2 vUv; varying vec3 vN; varying vec3 vC; void main() { vUv = uv; vN = normal; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform vec3 tint; varying vec2 vUv; varying vec3 vN; varying vec3 vC;
        void main() {
          vec4 c = vec4(tint, 1.0);
          #ifdef CARD
            c *= texture2D(map, vUv);
            if (c.a < 0.42) discard;
          #endif
          c.rgb *= vC;
          // Square root keeps the dark greens from banding in eight bits.
          gl_FragColor = MODE == 0 ? vec4(sqrt(max(c.rgb, 0.0)), 1.0) : vec4(normalize(vN) * 0.5 + 0.5, 1.0);
        }`,
    });
  const old = renderer.getClearColor(new THREE.Color());
  const oldA = renderer.getClearAlpha();
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  const box = new THREE.Box3();
  const metas = trees.map(({ geo, map, barkTint, mean }) => {
    box.setFromBufferAttribute(geo.leaves.attributes.position);
    if (geo.bark.attributes.position.count) box.union(new THREE.Box3().setFromBufferAttribute(geo.bark.attributes.position));
    const r = Math.max(Math.abs(box.min.x), box.max.x, Math.abs(box.min.z), box.max.z, (box.max.y + 0.3) / 2) * 1.04;
    return { r, mean, geo, map, barkTint };
  });
  const leaf = new THREE.Mesh();
  const bark = new THREE.Mesh();
  scene.add(leaf, bark);

  function bake() {
    for (const [target, mode] of [[color, 0], [normal, 1]]) {
      leaf.material = shader(true, mode);
      bark.material = shader(false, mode);
      metas.forEach(({ r, geo, map, barkTint, mean }, row) => {
        leaf.geometry = geo.leaves;
        bark.geometry = geo.bark;
        leaf.material.uniforms.map.value = map;
        bark.material.uniforms.tint.value.copy(barkTint);
        cam.left = -r;
        cam.right = r;
        cam.top = 2 * r - 0.3;
        cam.bottom = -0.3;
        cam.updateProjectionMatrix();
        for (let v = 0; v < VIEWS; v++) {
          const a = (v / VIEWS) * Math.PI * 2;
          cam.position.set(Math.sin(a) * 30, 0, Math.cos(a) * 30);
          cam.lookAt(0, 0, 0);
          // Empty texels carry the crown's own colour, so no dark or pale halo appears when minified.
          renderer.setClearColor(mode ? new THREE.Color(0.5, 1, 0.5) : mean, 0);
          renderer.setRenderTarget(stamp);
          renderer.clear();
          renderer.render(scene, cam);
          target.viewport.set(v * cell, row * cell, cell, cell);
          // Smaller versions are built once, with the very last copy.
          target.texture.generateMipmaps = row === metas.length - 1 && v === VIEWS - 1;
          renderer.setRenderTarget(target);
          renderer.render(quadScene, cam);
        }
      });
      leaf.material.dispose();
      bark.material.dispose();
      target.viewport.set(0, 0, target.width, target.height);
    }
    stamp.dispose();
    renderer.setRenderTarget(null);
    renderer.setClearColor(old, oldA);
    renderer.autoClear = auto;
  }
  bake();
  return { color: color.texture, normal: normal.texture, rows, radius: metas.map((m) => m.r) };
}

export function createImpostors(shared, atlas, items, near) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  items.sort((a, b) => b.z - a.z);
  const place = new Float32Array(items.length * 4);
  const look = new Float32Array(items.length * 4);
  const tint = new Float32Array(items.length * 3);
  items.forEach((it, i) => {
    place.set([it.x, it.y, it.z, it.scale * atlas.radius[it.row]], i * 4);
    look.set([it.yaw, it.row, it.scale, it.near ?? near], i * 4);
    tint.set(it.tint, i * 3);
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4));
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { tColor: { value: atlas.color }, tNormal: { value: atlas.normal }, uRows: { value: atlas.rows } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aPlace, aLook; attribute vec3 aTint;
        uniform float uRows;
        varying vec2 vAt; varying vec3 vTint; varying float vYaw; varying float vFade; varying float vUp;`)
      .replace('#include <begin_vertex>', `
        vec2 to = cameraPosition.xz - aPlace.xz;
        float d = length(to); to /= d;
        vec2 right = vec2(to.y, -to.x);
        float view = floor(mod((atan(to.x, to.y) - aLook.x) / 6.2831853 * ${VIEWS}.0 + 0.5, ${VIEWS}.0));
        vAt = vec2((view + position.x * 0.498 + 0.5) / ${VIEWS}.0, (aLook.y + 0.002 + position.y * 0.996) / uRows);
        vTint = aTint; vYaw = aLook.x; vUp = position.y;
        vFade = smoothstep(aLook.w - 1.4, aLook.w, d);
        vec3 transformed = aPlace.xyz + vec3(right.x * position.x, 0.0, right.y * position.x) * aPlace.w;
        transformed.y += position.y * 2.0 * aPlace.w - 0.3 * aLook.z;
        if (vFade <= 0.0 || aPlace.z > cameraPosition.z + 6.0) transformed = vec3(0.0, -999.0, 0.0);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tColor, tNormal; uniform vec3 uSunColor, uSunDir;
        varying vec2 vAt; varying vec3 vTint; varying float vYaw; varying float vFade; varying float vUp;
        float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        if (ign(gl_FragCoord.xy) > vFade) discard;
        vec4 tc = texture2D(tColor, vAt);
        // Coverage thins out in small mips; sharpen it back so far trees stay full.
        float a = clamp((tc.a - 0.36) / max(fwidth(tc.a), 0.08) + 0.5, 0.0, 1.0);
        if (a < 0.05) discard;
        vec4 diffuseColor = vec4(tc.rgb * tc.rgb * vTint, a);`)
      .replace('#include <normal_fragment_begin>', `
        vec3 nt = texture2D(tNormal, vAt).rgb * 2.0 - 1.0;
        float cy = cos(vYaw), sy = sin(vYaw);
        vec3 nw = normalize(vec3(cy * nt.x + sy * nt.z, nt.y, -sy * nt.x + cy * nt.z));
        // Break the smooth ball of the crown into clumps, so sun and shade fall unevenly across it.
        // The painted colour already knows where the gaps are: dark leaves sit deep, bright ones face out.
        float deep = dot(tc.rgb, vec3(0.3, 0.6, 0.1));
        nw = normalize(nw + vec3(dFdx(deep), dFdy(deep), 0.0) * 2.2);
        vec3 normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <aomap_fragment>', `
        vec3 sunV = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
        float back = pow(max(dot(-normalize(vViewPosition), sunV), 0.0), 3.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * (0.05 + back * 0.32) * smoothstep(0.1, 0.7, vUp);
        reflectedLight.directSpecular *= 0.1;
        reflectedLight.indirectSpecular *= 0.25;
        reflectedLight.indirectDiffuse *= mix(0.68, 1.12, smoothstep(0.0, 0.75, vUp));
        reflectedLight.directDiffuse *= mix(0.72, 1.16, smoothstep(0.12, 0.42, deep)) * mix(0.78, 1.0, smoothstep(0.1, 0.55, vUp));`);
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;
  // Items are sorted along the river, so what is behind the camera is simply not submitted.
  mesh.userData.update = (z) => {
    let lo = 0;
    while (lo < items.length && items[lo].z > z + 8) lo++;
    mesh.userData.skip = lo;
    const shift = (name, size, src) => {
      const at = g.attributes[name];
      at.array.set(src.subarray(lo * size));
      at.needsUpdate = true;
    };
    if (mesh.userData.last === lo) return;
    mesh.userData.last = lo;
    shift('aPlace', 4, mesh.userData.src.place);
    shift('aLook', 4, mesh.userData.src.look);
    shift('aTint', 3, mesh.userData.src.tint);
    g.instanceCount = items.length - lo;
  };
  mesh.userData.src = { place: place.slice(), look: look.slice(), tint: tint.slice() };
  g.instanceCount = items.length;
  return mesh;
}
