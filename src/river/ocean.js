import * as THREE from 'three';
import { noise } from '../lib/noise.js';
import { LEN, riverX, heightAt } from './land.js';
import { rng } from '../lib/jsnoise.js';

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
  };

  // Sea in every direction past the beach — a wide plane, not a puddle disc.
  const oceanGeo = new THREE.PlaneGeometry(2800, 2000, 160, 120);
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
      varying vec3 vW;
      varying vec2 vUv;
      varying float vWave;
      varying vec3 vN;
      ${noise}
      #include <fog_pars_vertex>
      float waveH(vec2 xz) {
        float w1 = snoise(vec3(xz * 0.035, uTime * 0.35));
        float w2 = snoise(vec3(xz * 0.09 + 4.0, uTime * 0.55));
        float w3 = snoise(vec3(xz * 0.22, uTime * 0.9));
        return w1 * 0.55 + w2 * 0.28 + w3 * 0.12;
      }
      void main() {
        vUv = uv;
        vec3 p = position;
        float r = length(p.xz);
        float amp = 0.55 + smoothstep(30.0, 160.0, r) * 1.4;
        vWave = waveH(p.xz);
        float e = 0.45;
        float hx = waveH(p.xz + vec2(e, 0.0)) - waveH(p.xz - vec2(e, 0.0));
        float hz = waveH(p.xz + vec2(0.0, e)) - waveH(p.xz - vec2(0.0, e));
        vN = normalize(vec3(-hx * amp, e * 2.0, -hz * amp));
        p.y += vWave * amp;
        vW = (modelMatrix * vec4(p, 1.0)).xyz;
        vN = normalize(mat3(modelMatrix) * vN);
        vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyTop;
      uniform vec3 uHorizon;
      varying vec3 vW;
      varying vec2 vUv;
      varying float vWave;
      varying vec3 vN;
      ${noise}
      #include <fog_pars_fragment>
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 deep = vec3(0.04, 0.16, 0.30);
        vec3 mid = vec3(0.08, 0.32, 0.46);
        vec3 shallow = vec3(0.20, 0.55, 0.58);
        vec3 col = mix(shallow, mid, smoothstep(0.0, 0.35, r));
        col = mix(col, deep, smoothstep(0.25, 0.7, r));
        vec3 R = reflect(-V, N);
        vec3 sky = mix(uHorizon, uSkyTop, smoothstep(0.0, 0.55, R.y));
        col = mix(col, sky, fres * 0.85 + 0.08);
        float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 80.0) * 0.55;
        col += uSunColor * spec;
        float foam = smoothstep(0.62, 0.95, vWave) * 0.35;
        col = mix(col, vec3(0.90, 0.94, 0.95), clamp(foam, 0.0, 0.55));
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(0, -0.05, -1000);
  ocean.renderOrder = 2;
  group.add(ocean);

  // Beach where the river arrives. Sea continues past it in every direction.
  const sandMat = new THREE.MeshStandardMaterial({
    color: '#d8c6a0',
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.15,
  });
  const beach = new THREE.Mesh(new THREE.CircleGeometry(70, 96), sandMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(0, 0.1, -8);
  beach.receiveShadow = true;
  group.add(beach);

  // Rocky outcrops — high segment count
  const random = rng(77);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#6e6860', roughness: 0.88, flatShading: false });
  for (let i = 0; i < 8; i++) {
    const a = random() * Math.PI * 2;
    const rad = 28 + random() * 36;
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + random() * 2.8, 3), rockMat);
    const p = rock.geometry.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const vx = p.getX(k);
      const vy = p.getY(k);
      const vz = p.getZ(k);
      const n = Math.sin(vx * 3.1 + i) * 0.12 + Math.cos(vz * 2.7) * 0.1;
      p.setXYZ(k, vx * (1 + n), vy * (0.55 + random() * 0.2), vz * (1 + n));
    }
    rock.geometry.computeVertexNormals();
    rock.position.set(Math.cos(a) * rad, 0.2, Math.sin(a) * rad * 0.7 - 5);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Lighthouse on a spit
  const lightHouse = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 1.2, 48), new THREE.MeshStandardMaterial({ color: '#cfc6b8', roughness: 0.85 }));
  base.position.y = 0.6;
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
  const beacon = new THREE.PointLight('#ffd7a0', 4.5, 80, 2);
  beacon.position.y = 15.2;
  lightHouse.add(beacon);
  lightHouse.position.set(48, heightAt(xMouth + 48, zMouth - 20), -25);
  group.add(lightHouse);

  // Distant ship silhouette
  const ship = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.CapsuleGeometry(2.4, 14, 8, 24),
    new THREE.MeshStandardMaterial({ color: '#2c3238', roughness: 0.7 }),
  );
  hull.rotation.z = Math.PI / 2;
  hull.position.y = 1.2;
  hull.scale.set(1, 1, 0.55);
  ship.add(hull);
  const superstructure = new THREE.Mesh(
    new THREE.BoxGeometry(6, 3.5, 4, 4, 3, 3),
    new THREE.MeshStandardMaterial({ color: '#d8d2c6', roughness: 0.8 }),
  );
  superstructure.position.set(-2, 4, 0);
  ship.add(superstructure);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 3.2, 32), new THREE.MeshStandardMaterial({ color: '#8a3a32' }));
  funnel.position.set(-1, 7, 0);
  ship.add(funnel);
  ship.position.set(-70, 0.5, -90);
  ship.rotation.y = 0.4;
  group.add(ship);

  return {
    group,
    materials: [oceanMat],
    update() {},
  };
}
