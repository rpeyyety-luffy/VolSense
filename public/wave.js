// wave.js - the 3D "volatility wave" banner (display only, no AI here).
// Wave HEIGHT and SPEED come from today's VIX; COLOUR comes from the prediction (green DOWN, red UP).
// If this file fails (no 3D support, CDN down), the banner just shows its CSS gradient
// and the prediction (script.js) still works - the two files don't depend on each other.

// Three.js = popular 3D library. Fixed version, so it never changes under us.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js";

const canvas = document.getElementById("wave");
const banner = canvas.parentElement;
const isPhone = window.innerWidth < 600;
// Respect the device setting "reduce motion" (accessibility): then the wave stays still
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const COLS = isPhone ? 60 : 110;   // fewer points on phones -> smooth + saves battery
const ROWS = isPhone ? 30 : 45;
const SPACING = 0.35;              // distance between neighbouring points
const BACKGROUND = 0x0b1220;       // same navy as the banner in style.css

let waveHeight = 0.5;  // replaced by today's VIX below
let waveSpeed = 0.6;
let activeMarket = document.documentElement.dataset.market || "india";
let predictionData = null;

function updateForMarket() {
  if (!predictionData) return;
  const data = activeMarket === "us" ? predictionData.us : predictionData;
  if (!data) return;
  const level = Math.min(Math.max((data.vix - 10) / 20, 0), 1);
  waveHeight = 0.25 + 0.75 * level;
  waveSpeed = 0.4 + 0.8 * level;
  material.color.set(data.prediction === "UP" ? 0xff5c5c : 0x3ddc97);
  if (reduceMotion) updateWave(0);
}

// 1. Scene (the 3D world), camera (our viewpoint), renderer (draws onto the canvas)
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(BACKGROUND, 8, 22);    // far points fade out -> sense of depth
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
camera.position.set(0, 3.5, 10);                  // slightly above, looking down at the wave
camera.lookAt(0, 0, 0);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));  // sharp, but not too heavy

// 2. A flat grid of points (like graph paper). Each point stores x, y, z -> 3 numbers.
const positions = new Float32Array(COLS * ROWS * 3);
for (let row = 0; row < ROWS; row++) {
  for (let col = 0; col < COLS; col++) {
    const i = (row * COLS + col) * 3;
    positions[i] = (col - COLS / 2) * SPACING;      // x: left <-> right
    positions[i + 2] = (row - ROWS / 2) * SPACING;  // z: far <-> near   (y = height, set later)
  }
}
const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
const material = new THREE.PointsMaterial({ color: 0x3ddc97, size: 0.05, transparent: true, opacity: 0.9 });
scene.add(new THREE.Points(geometry, material));

// Keep the 3D picture the same size as the banner (also when the window is resized)
function resize() {
  const width = banner.clientWidth, height = banner.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// 3. Move every point up/down: its height is a mix of 3 sine waves (smooth up-and-down maths)
function updateWave(t) {
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], z = positions[i + 2];
    positions[i + 1] = waveHeight * (
      0.6 * Math.sin(x * 0.6 + t * waveSpeed) +
      0.4 * Math.sin(z * 0.9 + t * waveSpeed * 1.3) +
      0.3 * Math.sin((x + z) * 0.3 + t * waveSpeed * 0.7));
  }
  geometry.attributes.position.needsUpdate = true;  // tell Three.js the points moved
  renderer.render(scene, camera);
}

// 4. Redraw about 60 times a second. requestAnimationFrame pauses by itself in hidden tabs.
function animate(ms) {
  updateWave(ms / 1000);   // ms -> seconds
  requestAnimationFrame(animate);
}

// Use today's data: calm VIX (~10) = low, slow wave; high VIX (30+) = tall, fast wave
fetch("prediction.json", { cache: "no-store" })
  .then((response) => response.json())
  .then((data) => {
    predictionData = data;
    updateForMarket();
  })
  .catch(() => {});   // no data -> keep the default calm green wave; nothing breaks

document.addEventListener("marketchange", (event) => {
  activeMarket = event.detail.market;
  updateForMarket();
});

if (reduceMotion) updateWave(0); else requestAnimationFrame(animate);
