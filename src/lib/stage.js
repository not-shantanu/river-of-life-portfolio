import * as THREE from 'three';

const stages = new Set();
const start = performance.now();
const windowPointer = { x: 0, y: 0 };
let running = false;

window.addEventListener('pointermove', (e) => {
  windowPointer.x = e.clientX;
  windowPointer.y = e.clientY;
});

function loop() {
  requestAnimationFrame(loop);
  const t = (performance.now() - start) / 1000;
  for (const s of stages) {
    if (!s.visible || !s.onFrame) continue;
    const r = s.canvas.getBoundingClientRect();
    const nx = ((windowPointer.x - r.left) / r.width) * 2 - 1;
    const ny = -(((windowPointer.y - r.top) / r.height) * 2 - 1);
    s.pointer.set(THREE.MathUtils.clamp(nx, -1.5, 1.5), THREE.MathUtils.clamp(ny, -1.5, 1.5));
    s.onFrame(t);
  }
}

// Renders only while on screen; each canvas gets its own WebGL context.
export function createStage(canvas, { dpr = 1.75, alpha = false, antialias = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias, alpha, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dpr));

  const stage = {
    canvas,
    renderer,
    visible: false,
    pointer: new THREE.Vector2(),
    onFrame: null,
    onResize: null,
    resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      stage.onResize?.(w, h);
    },
  };

  new ResizeObserver(() => stage.resize()).observe(canvas);
  new IntersectionObserver(([entry]) => (stage.visible = entry.isIntersecting), { rootMargin: '120px' }).observe(canvas);

  stages.add(stage);
  if (!running) {
    running = true;
    loop();
  }
  return stage;
}

const fullscreenVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export function createShaderStage(canvas, fragmentShader, { dpr = 1.5, mouseEase = 0.06 } = {}) {
  const stage = createStage(canvas, { dpr, antialias: false });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2() },
  };
  const material = new THREE.ShaderMaterial({ vertexShader: fullscreenVertex, fragmentShader, uniforms });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  stage.onResize = () => stage.renderer.getDrawingBufferSize(uniforms.uRes.value);
  stage.onFrame = (t) => {
    uniforms.uTime.value = t;
    uniforms.uMouse.value.lerp(stage.pointer, mouseEase);
    stage.renderer.render(scene, camera);
  };
  stage.resize();
  return { stage, uniforms };
}
