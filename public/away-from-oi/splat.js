// 把一张照片，重新变回一个有深度的地方。
// 三维数据来自 Apple 的 SHARP（单张图 → 3D Gaussian Splatting），
// 由 ../data/steps.splat 提供；渲染用 three.js + gaussian-splats-3d。

import * as THREE from 'three';
import * as GaussianSplats3D from './vendor/gaussian-splats-3d.module.js';

const SRC_H = 1646;          // 原照片高度（像素）
const FOCAL = 1257.08;       // SHARP 按 30mm 折算出的焦距（像素）
// 视野收一点点（×0.93），给视角留出可以挪动的余量，免得一动就露出重建的边
const VFOV = (2 * Math.atan((SRC_H / 2 / FOCAL) * 0.93) * 180) / Math.PI;  // ≈ 63.4°
const LOOK = new THREE.Vector3(0, 0, -150);
const SRC = './data/steps.splat';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let viewer = null;
let camera = null;
let raf = 0;
let built = false;
let building = null;
let prefetch = null;
let trigger = null;

let root, win, host, loader, pct, bar, closeBtn;

const s = { tx: 0, ty: 0, cx: 0, cy: 0, drag: false, last: 0 };

function cache() {
  root = document.getElementById('splat');
  win = document.getElementById('splat-window');
  host = document.getElementById('splat-canvas');
  loader = document.getElementById('splat-loader');
  pct = document.getElementById('splat-pct');
  bar = document.getElementById('splat-bar');
  closeBtn = document.getElementById('splat-close');
}

function setText(text, progress) {
  if (!pct) return;
  pct.textContent = progress >= 0 && progress < 1
    ? `${text} · ${Math.round(progress * 100)}%`
    : text;
  if (bar) bar.style.transform = `scaleX(${Math.max(0.02, Math.min(1, progress))})`;
}

async function fetchSplat(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  if (!res.body || !res.body.getReader) {
    onProgress(1);
    return URL.createObjectURL(await res.blob());
  }

  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onProgress(got / total);
  }
  onProgress(1);
  return URL.createObjectURL(new Blob(chunks, { type: 'application/octet-stream' }));
}

async function build() {
  const r = host.getBoundingClientRect();

  camera = new THREE.PerspectiveCamera(VFOV, r.width / r.height, 0.05, 5000);
  camera.position.set(0, 0, 0);
  camera.lookAt(LOOK);

  viewer = new GaussianSplats3D.Viewer({
    rootElement: host,
    camera,
    cameraUp: [0, 1, 0],
    initialCameraPosition: [0, 0, 0],
    initialCameraLookAt: [0, 0, -150],
    useBuiltInControls: false,
    sharedMemoryForWorkers: false,
    gpuAcceleratedSort: false,
    sceneRevealMode: GaussianSplats3D.SceneRevealMode.Instant,
    showLoadingUI: false,
    logLevel: GaussianSplats3D.LogLevel.None
  });

  setText('正在重建这张照片', 0);

  let url = null;
  if (prefetch) {
    url = await prefetch;
    prefetch = null;
  }
  if (!url) url = await fetchSplat(SRC, (p) => setText('正在重建这张照片', p));

  setText('正在长出深度', 1);
  await viewer.addSplatScene(url, {
    format: GaussianSplats3D.SceneFormat.Splat,
    showLoadingUI: false,
    splatAlphaRemovalThreshold: 1
  });

  URL.revokeObjectURL(url);
  viewer.start();

  // 画布要按窗口的真实尺寸再量一次，否则第一次开是歪的
  measure();
  window.dispatchEvent(new Event('resize'));
  built = true;
}

function measure() {
  if (!camera || !host) return;
  const r = host.getBoundingClientRect();
  if (!r.width || !r.height) return;
  camera.aspect = r.width / r.height;
  camera.updateProjectionMatrix();
}

function startLoop() {
  cancelAnimationFrame(raf);
  if (reduce) {
    camera.position.set(0, 0, 0);
    camera.lookAt(LOOK);
    return;
  }
  const tick = (t) => {
    raf = requestAnimationFrame(tick);
    s.cx += (s.tx - s.cx) * 0.055;
    s.cy += (s.ty - s.cy) * 0.055;

    let ox = s.cx;
    let oy = s.cy;
    if (!s.drag && t - s.last > 3400) {
      ox += Math.sin(t * 0.00019) * 0.06;
      oy += Math.cos(t * 0.00015) * 0.03;
    }
    camera.position.set(ox, oy, 0);
    camera.lookAt(LOOK);
  };
  raf = requestAnimationFrame(tick);
}

function onMove(e) {
  const r = win.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  const k = s.drag ? 2.2 : 0.9;
  // 只左右侧一侧身：上下动会碰到照片的下沿
  s.tx = Math.max(-1.4, Math.min(1.4, nx * k));
  s.ty = Math.max(-0.5, Math.min(0.5, -ny * 0.5));
  s.last = performance.now();
}

function open() {
  cache();
  trigger = document.activeElement;
  root.hidden = false;
  document.documentElement.classList.add('splat-open');
  s.last = performance.now();
  closeBtn.focus({ preventScroll: true });

  bind();

  (async () => {
    try {
      if (!built) {
        if (!building) building = build();
        await building;
        building = null;
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
        loader.classList.add('is-done');
      } else {
        viewer.start();
      }
      startLoop();
    } catch (err) {
      console.error(err);
      setText('这张照片没能站起来：' + err.message, 1);
      loader.classList.add('is-error');
    }
  })();
}

function shut() {
  cancelAnimationFrame(raf);
  raf = 0;
  root.hidden = true;
  document.documentElement.classList.remove('splat-open');
  if (viewer && built) viewer.stop();
  if (trigger && trigger.focus) trigger.focus({ preventScroll: true });
  trigger = null;
}

let bound = false;
function bind() {
  if (bound) return;
  bound = true;

  closeBtn.addEventListener('click', shut);

  root.addEventListener('pointerdown', (e) => {
    if (e.target === root || e.target.classList.contains('splat-stage')) shut();
  });

  document.addEventListener('keydown', (e) => {
    if (root.hidden) return;
    if (e.key === 'Escape') shut();
  });

  win.addEventListener('pointerdown', (e) => {
    s.drag = true;
    win.setPointerCapture?.(e.pointerId);
  });
  win.addEventListener('pointerup', () => { s.drag = false; });
  win.addEventListener('pointercancel', () => { s.drag = false; });
  win.addEventListener('pointermove', onMove, { passive: true });
  win.addEventListener('pointerleave', () => {
    s.drag = false;
    s.tx = 0;
    s.ty = 0;
  });
}

export function warm() {
  if (built || prefetch) return;
  cache();
  prefetch = fetchSplat(SRC, (p) => setText('正在重建这张照片', p)).catch((err) => {
    console.warn('预热失败，等点开再说', err);
    return null;
  });
}

export { open, shut };
