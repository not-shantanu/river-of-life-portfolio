import * as THREE from 'three';
import { noise } from '../lib/noise.js';
import { LEN, riverX, heightAt, heightGLSL } from './land.js';
import { rng } from '../lib/jsnoise.js';
import { rockGeometry, rockMaterial } from './rocks.js';
import buildCuttySark from '../vendor/railisland-cutty-sark.js';

/**
 * Detailed ocean mouth at the end of the river:
 * high-res wave disc, foam rings, sand bars, rocks, lighthouse.
 */
export function createOcean(shared) {
  const group = new THREE.Group();
  const zMouth = -LEN * 0.97;
  const xMouth = riverX(zMouth);
  group.position.set(xMouth, 0, zMouth);

  const uniforms = {
    uTime: shared.uTime,
    uSunDir: shared.uSunDir,
    uSunColor: shared.uSunColor,
    uSkyTop: shared.uSkyTop,
    uHorizon: shared.uHorizon,
    uHeight: shared.uHeight,
    uHeightBounds: shared.uHeightBounds,
    uAmbient: shared.uAmbient,
    uMouth: { value: new THREE.Vector2(xMouth, zMouth) },
    uSkyCube: shared.uSkyCube,
  };

  // Sea in every direction past the beach — a wide plane, not a puddle disc.
  // Out to the far plane so the sea meets the physical horizon instead of a cut edge.
  const oceanGeo = new THREE.PlaneGeometry(17000, 9000, 260, 160);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...uniforms,
    },
    fog: true,
    transparent: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uMouth;
      varying vec3 vW;
      ${noise}
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position;
        vW = (modelMatrix * vec4(p, 1.0)).xyz;
        // Geometric swell only near the mouth, where the grid is fine enough to carry it.
        float near = 1.0 - smoothstep(120.0, 400.0, length(vW.xz - uMouth));
        vW.y += snoise(vec3(vW.xz * 0.03, uTime * 0.3)) * 0.2 * near;
        vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec2 uMouth;
      uniform vec3 uAmbient;
      uniform samplerCube uSkyCube;
      varying vec3 vW;
      ${noise}
      ${heightGLSL}
      #include <fog_pars_fragment>

      // Slope of a noise octave; fades out before it gets smaller than a pixel.
      vec2 chop(vec2 p, float f, float a, float speed, float fp) {
        float lod = 1.0 - smoothstep(0.15, 0.6, fp * f);
        if (lod <= 0.0) return vec2(0.0);
        vec3 q = vec3(p * f, uTime * speed);
        float e = 0.15;
        float c = snoise(q);
        return vec2(snoise(q + vec3(e, 0.0, 0.0)) - c, snoise(q + vec3(0.0, e, 0.0)) - c) * (a * f / e) * lod;
      }

      void main() {
        float depth = -landHeight(vW.xz);
        if (depth < -0.05) discard;
        vec2 p = vW.xz;
        float fp = max(length(fwidth(p)), 0.001);

        // Swell rolling in from the open sea: directional sine trains, band-limited by pixel footprint.
        vec2 g = vec2(0.0);
        for (int i = 0; i < 9; i++) {
          float fi = float(i);
          float ang = -1.75 + sin(fi * 2.3) * (0.4 + fi * 0.08);
          vec2 d = vec2(cos(ang), sin(ang));
          float k = 0.05 * pow(1.65, fi);
          float a = 0.6 / pow(1.85, fi);
          float lod = 1.0 - smoothstep(0.2, 0.9, fp * k);
          g += d * (k * a * cos(dot(d, p) * k - sqrt(9.8 * k) * uTime + fi * 1.9)) * lod;
        }
        g += chop(p, 0.18, 0.22, 0.25, fp);
        g += chop(p + 31.0, 0.6, 0.06, 0.5, fp);
        // Calmer inside the bay, so the shallows read as clear water rather than chop.
        float bay = smoothstep(0.0, 2.5, depth);
        vec3 N = normalize(vec3(-g.x * (0.35 + 0.65 * bay), 1.0, -g.y * (0.35 + 0.65 * bay)));

        vec3 V = normalize(cameraPosition - vW);
        float NdV = max(dot(N, V), 0.0);
        float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.015);
        vec3 sky = textureCube(uSkyCube, R).rgb;

        // Water body: turquoise over the sand shelf, deep blue offshore.
        float far = smoothstep(0.0, 700.0, length(p - uMouth));
        vec3 shallow = vec3(0.10, 0.34, 0.33);
        vec3 mid = vec3(0.03, 0.15, 0.20);
        vec3 deep = vec3(0.012, 0.06, 0.10);
        vec3 body = mix(shallow, mid, smoothstep(0.1, 2.2, depth));
        body = mix(body, deep, max(smoothstep(2.0, 9.0, depth), far));
        // Light scattered up through wave faces turned towards the sun.
        float sss = pow(max(dot(V, -normalize(uSunDir + vec3(0.0, -0.6, 0.0))), 0.0), 3.0) * max(N.y - 0.9, 0.0) * 6.0;
        body += vec3(0.03, 0.12, 0.11) * sss;
        vec3 col = body * uAmbient;
        col = mix(col, sky, F);

        // Sun glint: tight sparkles close by, a broad path towards the horizon.
        vec3 L = normalize(uSunDir);
        float shin = mix(900.0, 60.0, smoothstep(0.05, 2.5, fp));
        float glint = pow(max(dot(R, L), 0.0), shin) * shin * 0.02;
        col += uSunColor * glint * F * 6.0;

        // Surf on the beach and a ring around the stacks.
        float n = snoise(vec3(p * 0.3, uTime * 0.4));
        float surf = 1.0 - smoothstep(0.02, 0.32 + n * 0.12, depth);
        surf *= 0.55 + 0.45 * smoothstep(0.25, 0.8, snoise(vec3(p * 1.6, uTime * 0.7)));
        col = mix(col, vec3(0.92, 0.95, 0.96) * uAmbient, clamp(surf * 0.8, 0.0, 0.8));
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(0, -0.32, -4400);
  ocean.renderOrder = 2;
  group.add(ocean);

  // Sea stacks: wet, dark, no moss.
  const random = rng(77);
  const rockMat = rockMaterial({ color: '#6e6860', moss: 0 });
  for (let i = 0; i < 8; i++) {
    const a = random() * Math.PI * 2;
    const rad = 28 + random() * 36;
    const size = 1.2 + random() * 2.8;
    const rock = new THREE.Mesh(rockGeometry(30 + i, 3), rockMat);
    rock.scale.set(size, size * (0.75 + random() * 0.35), size);
    rock.rotation.y = random() * Math.PI * 2;
    rock.position.set(Math.cos(a) * rad, -0.35, Math.sin(a) * rad * 0.7 - 5);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Lighthouse on a spit
  const lightHouse = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.9, 4.2, 48), new THREE.MeshStandardMaterial({ color: '#cfc6b8', roughness: 0.85 }));
  base.position.y = -0.9;
  base.castShadow = true;
  lightHouse.add(base);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.5, 14, 64),
    new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.75 }),
  );
  tower.position.y = 8;
  tower.castShadow = true;
  lightHouse.add(tower);
  // Red bands
  for (const by of [4, 8, 12]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(1.52 - by * 0.02, 1.55 - by * 0.02, 0.7, 64),
      new THREE.MeshStandardMaterial({ color: '#c23b2e', roughness: 0.7 }),
    );
    band.position.y = by;
    lightHouse.add(band);
  }
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 1.6, 48),
    new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.4, roughness: 0.4, emissive: '#ffb46b', emissiveIntensity: 0.35 }),
  );
  lanternRoom.position.y = 15.2;
  lightHouse.add(lanternRoom);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.4, 48), new THREE.MeshStandardMaterial({ color: '#2a2a28', metalness: 0.5, roughness: 0.4 }));
  roof.position.y = 16.6;
  lightHouse.add(roof);
  lightHouse.position.set(48, Math.max(heightAt(xMouth + 48, zMouth - 25), 0), -25);
  group.add(lightHouse);

  // A clipper under full sail heading out to the open sea. Model waterline sits at y ≈ 6.3.
  const ship = buildCuttySark(THREE, [], false);
  const shipScale = 0.42;
  ship.scale.setScalar(shipScale);
  ship.position.set(-78, -0.32 - 6.3 * shipScale, -120);
  ship.rotation.y = 0.55;
  ship.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  group.add(ship);

  return {
    group,
    materials: [oceanMat],
    update() {},
  };
}
