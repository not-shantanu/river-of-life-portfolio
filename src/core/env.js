import * as THREE from 'three';

// Studio-style environment built from emissive "light former" panels, baked into a PMREM.
export function lightformerEnvironment(renderer, { background, formers }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  const plane = new THREE.PlaneGeometry(1, 1);
  const disc = new THREE.CircleGeometry(0.5, 48);

  for (const f of formers) {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(f.color).multiplyScalar(f.intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(f.shape === 'circle' ? disc : plane, material);
    mesh.position.set(...f.position);
    mesh.scale.set(...f.scale, 1);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0).texture;
  pmrem.dispose();
  return texture;
}
