// Hero 3D: nuvem de pontos amostrada da malha LiDAR REAL de um bovino (PondiFarm).
// O ficheiro .bin vem do scan_boi_limpo.glb: cabeçalho <uint32 nVerts, uint32 nIdx>,
// depois float32[nVerts*3] (posições em metros) e uint32[nIdx] (triângulos).
import * as THREE from "../vendor/three.module.min.js";

// Sobre o fundo azul vivo, a base da nuvem é azul-claro para manter contraste.
const BLUE = new THREE.Color("#9fd6ff");
const ORANGE = new THREE.Color("#f7941d");
// Lado do scan virado para a câmara (o iPhone captou um só lado do animal).
const BASE_YAW = 0;

async function loadScan(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`scan ${url}: HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const [nVerts, nIdx] = new Uint32Array(buf, 0, 2);
  const pos = new Float32Array(buf, 8, nVerts * 3);
  const idx = new Uint32Array(buf, 8 + nVerts * 12, nIdx);
  return { pos, idx };
}

// Amostragem uniforme na superfície (ponderada pela área de cada triângulo),
// para a malha esparsa virar uma nuvem densa como a do scanner na app.
function sampleSurface(pos, idx, count) {
  const tris = idx.length / 3;
  const cdf = new Float32Array(tris);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();
  let total = 0;
  for (let t = 0; t < tris; t++) {
    a.fromArray(pos, idx[t * 3] * 3); b.fromArray(pos, idx[t * 3 + 1] * 3); c.fromArray(pos, idx[t * 3 + 2] * 3);
    total += ab.subVectors(b, a).cross(ac.subVectors(c, a)).length() * 0.5;
    cdf[t] = total;
  }
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = Math.random() * total;
    let lo = 0, hi = tris - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; }
    a.fromArray(pos, idx[lo * 3] * 3); b.fromArray(pos, idx[lo * 3 + 1] * 3); c.fromArray(pos, idx[lo * 3 + 2] * 3);
    let u = Math.random(), v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    out[i * 3] = a.x + (b.x - a.x) * u + (c.x - a.x) * v;
    out[i * 3 + 1] = a.y + (b.y - a.y) * u + (c.y - a.y) * v;
    out[i * 3 + 2] = a.z + (b.z - a.z) * u + (c.z - a.z) * v;
  }
  return out;
}

const vert = /* glsl */ `
  uniform float uTime, uScan, uIntro, uPR, uSize;
  attribute vec3 aFrom;
  attribute float aRand;
  varying float vGlow, vH, vA;
  void main() {
    float k = smoothstep(0.0, 1.0, clamp(uIntro * 1.6 - aRand * 0.6, 0.0, 1.0));
    vec3 p = mix(aFrom, position, k);
    p += 0.006 * vec3(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 30.0), 0.0);
    vH = position.y;
    float d = abs(position.y - uScan);
    vGlow = exp(-d * d * 260.0);
    vA = k;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (uSize + vGlow * 2.5) * uPR * (3.0 / -mv.z);
  }`;

const frag = /* glsl */ `
  uniform vec3 uA, uB;
  uniform float uMinY, uMaxY;
  varying float vGlow, vH, vA;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float h = clamp((vH - uMinY) / (uMaxY - uMinY), 0.0, 1.0);
    vec3 col = mix(uA, uB, smoothstep(0.35, 1.0, h));
    col = mix(col, vec3(1.0, 0.86, 0.62), vGlow * 0.9);
    float alpha = (1.0 - smoothstep(0.15, 0.5, r)) * (0.75 + vGlow * 0.25) * vA;
    gl_FragColor = vec4(col, alpha);
  }`;

export async function initHero(canvas, { reduced = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (err) {
    console.error("[hero3d] WebGL indisponível:", err);
    document.documentElement.classList.add("no-webgl");
    return;
  }
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.9, 7.2);

  const small = window.matchMedia("(max-width: 860px)").matches;
  let scan;
  try {
    scan = await loadScan(new URL("../assets/3d/scan_boi.bin", import.meta.url));
  } catch (err) {
    console.error("[hero3d] falha ao carregar o scan:", err);
    document.documentElement.classList.add("no-webgl");
    return;
  }

  // O scan traz uma faixa do chão: tirar os triângulos rentes ao solo (Y é o eixo vertical,
  // como no ARKit) para a amostragem ficar no animal; o chão volta como grelha.
  let groundY = Infinity;
  for (let i = 1; i < scan.pos.length; i += 3) groundY = Math.min(groundY, scan.pos[i]);
  const keep = [];
  for (let t = 0; t < scan.idx.length; t += 3) {
    const ys = [scan.idx[t], scan.idx[t + 1], scan.idx[t + 2]].map((v) => scan.pos[v * 3 + 1]);
    if (Math.max(...ys) > groundY + 0.07) keep.push(scan.idx[t], scan.idx[t + 1], scan.idx[t + 2]);
  }
  scan.idx = new Uint32Array(keep);

  // Normalizar: centrar no corpo e escalar para ~3.4 unidades na maior medida horizontal.
  const bb = new THREE.Box3();
  const v3 = new THREE.Vector3();
  for (const i of scan.idx) bb.expandByPoint(v3.fromArray(scan.pos, i * 3));
  bb.min.y = groundY;
  const size = new THREE.Vector3(), ctr = new THREE.Vector3();
  bb.getSize(size); bb.getCenter(ctr);
  // Eixo principal do corpo no plano do chão (PCA 2D): alinhar o comprimento com X
  // para a vista lateral — o scan é de um só lado do animal.
  let sxx = 0, szz = 0, sxz = 0, n = 0;
  for (const i of scan.idx) {
    const dx = scan.pos[i * 3] - ctr.x, dz = scan.pos[i * 3 + 2] - ctr.z;
    sxx += dx * dx; szz += dz * dz; sxz += dx * dz; n++;
  }
  const theta = 0.5 * Math.atan2(2 * sxz / n, (sxx - szz) / n);
  const cs = Math.cos(theta), sn = Math.sin(theta);
  const length = Math.hypot(size.x, size.z);
  const scale = (small ? 3.4 : 2.7) / Math.min(length, Math.max(size.x, size.z) * 1.25);
  const xf = (arr, o) => {
    const x = arr[o] - ctr.x, y = arr[o + 1] - ctr.y, z = arr[o + 2] - ctr.z;
    arr[o] = (x * cs + z * sn) * scale;
    arr[o + 1] = y * scale;
    arr[o + 2] = (-x * sn + z * cs) * scale;
  };

  const N = small ? 14000 : 26000;
  const pts = sampleSurface(scan.pos, scan.idx, N);
  const from = new Float32Array(N * 3), rand = new Float32Array(N);
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < N; i++) {
    xf(pts, i * 3);
    minY = Math.min(minY, pts[i * 3 + 1]); maxY = Math.max(maxY, pts[i * 3 + 1]);
    const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), rr = 4 + Math.random() * 3;
    from[i * 3] = rr * Math.sin(ph) * Math.cos(th);
    from[i * 3 + 1] = rr * Math.cos(ph);
    from[i * 3 + 2] = rr * Math.sin(ph) * Math.sin(th);
    rand[i] = Math.random();
  }
  // Pivô = centróide dos pontos da superfície (domina o corpo, ignora restos de chão).
  let cxm = 0, czm = 0;
  for (let i = 0; i < N; i++) { cxm += pts[i * 3]; czm += pts[i * 3 + 2]; }
  cxm /= N; czm /= N;
  for (let i = 0; i < N; i++) { pts[i * 3] -= cxm; pts[i * 3 + 2] -= czm; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
  geo.setAttribute("aFrom", new THREE.BufferAttribute(from, 3));
  geo.setAttribute("aRand", new THREE.BufferAttribute(rand, 1));

  const uniforms = {
    uTime: { value: 0 }, uScan: { value: minY }, uIntro: { value: reduced ? 1 : 0 },
    uPR: { value: pr }, uSize: { value: small ? 3.0 : 3.4 },
    uA: { value: BLUE }, uB: { value: ORANGE }, uMinY: { value: minY }, uMaxY: { value: maxY },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const cloud = new THREE.Points(geo, mat);

  // Malha original em arame, discreta, por baixo da nuvem.
  const meshGeo = new THREE.BufferGeometry();
  const mp = Float32Array.from(scan.pos);
  for (let o = 0; o < mp.length; o += 3) { xf(mp, o); mp[o] -= cxm; mp[o + 2] -= czm; }
  meshGeo.setAttribute("position", new THREE.BufferAttribute(mp, 3));
  meshGeo.setIndex(new THREE.BufferAttribute(scan.idx, 1));
  const wire = new THREE.LineSegments(
    new THREE.WireframeGeometry(meshGeo),
    new THREE.LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );

  // Anel do scanner que varre o animal de baixo para cima.
  const ringPts = [];
  for (let i = 0; i <= 96; i++) { const t = (i / 96) * Math.PI * 2; ringPts.push(new THREE.Vector3(Math.cos(t) * 1.8, 0, Math.sin(t) * 0.8)); }
  const ring = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(ringPts),
    new THREE.LineBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending })
  );

  // Grelha do chão (plano do solo detetado pela app).
  const grid = new THREE.GridHelper(8, 24, 0x9fd6ff, 0x9fd6ff);
  grid.material.transparent = true; grid.material.opacity = 0.12; grid.position.y = (groundY - ctr.y) * scale;

  // Poeira de dados à volta.
  const dustN = small ? 300 : 700, dp = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) { dp[i * 3] = (Math.random() - 0.5) * 14; dp[i * 3 + 1] = (Math.random() - 0.5) * 8; dp[i * 3 + 2] = (Math.random() - 0.5) * 8; }
  const dust = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(dp, 3)),
    new THREE.PointsMaterial({ color: 0x8fd0ff, size: 0.018, transparent: true, opacity: 0.45, depthWrite: false })
  );

  const rig = new THREE.Group();
  rig.add(cloud, wire, ring, grid);
  scene.add(rig, dust);

  // Interação: arrastar roda o animal; o rato inclina ligeiramente a câmara.
  let rotY = 0, velY = 0, dragging = false, lastX = 0, mx = 0, my = 0;
  canvas.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (!dragging) return; velY = (e.clientX - lastX) * 0.005; rotY += velY; lastX = e.clientX; });
  const end = () => { dragging = false; };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
  window.addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });

  function layout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const narrow = w < 860;
    rig.position.set(narrow ? 0 : 1.55, narrow ? 1.1 : -0.05, 0);
    rig.scale.setScalar(narrow ? 0.5 : 1);
  }
  layout();
  new ResizeObserver(layout).observe(canvas);

  let visible = true, raf = 0;
  const t0 = performance.now();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) loop(); }).observe(canvas);

  function frame(now) {
    const t = (now - t0) / 1000;
    uniforms.uTime.value = t;
    if (!reduced) uniforms.uIntro.value = Math.min(1, t / 2.6);
    const span = maxY - minY + 0.4;
    const sy = minY - 0.2 + ((t * 0.45) % 1) * span;
    uniforms.uScan.value = sy;
    ring.position.y = sy;
    ring.material.opacity = 0.55 * Math.min(1, uniforms.uIntro.value * 2) * Math.sin(Math.PI * (sy - minY + 0.2) / span);
    wire.material.opacity = 0.07 * uniforms.uIntro.value;
    if (!dragging) { velY *= 0.95; rotY += velY; rotY *= 0.985; }
    // Oscila à volta da vista lateral; o arrasto soma-se e volta devagar ao centro.
    rig.rotation.y = BASE_YAW + (reduced ? 0 : 0.45 * Math.sin(t * 0.25)) + rotY;
    camera.position.x += (mx * 0.6 - camera.position.x) * 0.04;
    camera.position.y += (0.9 - my * 0.5 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
    dust.rotation.y = t * 0.01;
    renderer.render(scene, camera);
  }
  function loop() {
    raf = 0;
    if (!visible) return;
    frame(performance.now());
    if (!reduced) raf = requestAnimationFrame(loop);
  }
  loop();
}
