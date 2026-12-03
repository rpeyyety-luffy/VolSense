// forest.js - "Inside the model: the forest votes" (display only, no AI here).
// One small 3D tree for each of the Random Forest's 300 trees, coloured by how sure THAT tree is
// that VIX will rise today: blue = leans DOWN, grey = unsure, orange = leans UP.
// Data: "tree_probs" in prediction.json (written by model.py). Separate file: if it fails, nothing else breaks.

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js";

const block = document.getElementById("forest-block");
const canvas = document.getElementById("forest");
const box = canvas.parentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const RADIUS = 6.6;   // size of the round "field" the trees stand on

// Colours come from style.css, so they follow light / dark mode
let DOWN, MID, UP;
function cssColor(name) {
  return new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
}
function readColors() {
  DOWN = cssColor("--forest-down");
  MID = cssColor("--forest-mid");
  UP = cssColor("--forest-up");
}

// How sure a tree is (0..1) -> its colour. 0.5 = grey; 0.25 or less = full blue; 0.75 or more = full orange
function treeColor(p) {
  const sureness = Math.min(Math.abs(p - 0.5) / 0.25, 1);    // 0 = unsure, 1 = very sure
  return MID.clone().lerp(p < 0.5 ? DOWN : UP, sureness);    // lerp = blend between two colours
}

// A tiny "random-looking but always the same" number (0..1) for tree i, so the layout never changes
function hash(i) {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// 1. Scene, camera, renderer, lights
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 9, 17);   // far enough back that the whole round field fits
camera.lookAt(0, 0.3, 0);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.2));   // soft light from sky + ground
const sun = new THREE.DirectionalLight(0xffffff, 1.3);           // one "sun" for shading
sun.position.set(5, 10, 7);
scene.add(sun);

const forest = new THREE.Group();   // everything that rotates together
scene.add(forest);
const groundMaterial = new THREE.MeshLambertMaterial();
const ground = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS + 0.6, RADIUS + 0.6, 0.15, 64), groundMaterial);
ground.position.y = -0.075;
forest.add(ground);

let foliage, trunks, probs = [], layout = [];
const trunkMaterial = new THREE.MeshLambertMaterial();

function applyColors() {
  readColors();
  groundMaterial.color = cssColor("--forest-ground");
  trunkMaterial.color = cssColor("--forest-trunk");
  if (!foliage) return;
  probs.forEach(function (p, i) { foliage.setColorAt(i, treeColor(p)); });
  foliage.instanceColor.needsUpdate = true;
}

// 2. Build 300 trees. InstancedMesh = draw many copies of one shape in a single go (fast)
function buildForest() {
  const n = probs.length;
  const foliageShape = new THREE.ConeGeometry(0.24, 0.95, 7);
  foliageShape.translate(0, 0.7, 0);            // sit the cone on top of the trunk
  const trunkShape = new THREE.CylinderGeometry(0.05, 0.06, 0.25, 5);
  trunkShape.translate(0, 0.125, 0);
  foliage = new THREE.InstancedMesh(foliageShape, new THREE.MeshLambertMaterial(), n);
  trunks = new THREE.InstancedMesh(trunkShape, trunkMaterial, n);

  for (let i = 0; i < n; i++) {
    // "Sunflower" spiral: spreads n points evenly over a circle (each step turns by the golden angle)
    const r = RADIUS * Math.sqrt((i + 0.5) / n);
    const angle = i * 2.39996;
    layout.push({
      x: r * Math.cos(angle), z: r * Math.sin(angle),
      size: 0.8 + 0.4 * hash(i),                 // slightly different heights look natural
      turn: hash(i + 1000) * Math.PI * 2,
      delay: (r / RADIUS) * 0.8,                 // trees in the middle grow first
    });
  }
  forest.add(foliage, trunks);
  applyColors();
  setGrowth(reduceMotion ? 999 : 0);
}

// Place every tree; `t` = seconds since the growing started (trees grow from 0 to full height)
const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3();
const rotation = new THREE.Quaternion(), upAxis = new THREE.Vector3(0, 1, 0);
function setGrowth(t) {
  layout.forEach(function (tree, i) {
    const grown = Math.min(Math.max((t - tree.delay) / 0.5, 0.001), 1);   // 0.001..1
    const eased = 1 - Math.pow(1 - grown, 3);                               // fast start, soft finish
    position.set(tree.x, 0, tree.z);
    rotation.setFromAxisAngle(upAxis, tree.turn);
    scale.set(tree.size, tree.size * eased, tree.size);
    matrix.compose(position, rotation, scale);
    foliage.setMatrixAt(i, matrix);
    trunks.setMatrixAt(i, matrix);
  });
  foliage.instanceMatrix.needsUpdate = true;
  trunks.instanceMatrix.needsUpdate = true;
}

// 3. Size follows the box (also when the window changes size)
function resize() {
  const width = box.clientWidth, height = box.clientHeight;
  if (!width || !height) return;   // still hidden: nothing to draw yet
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}
new ResizeObserver(resize).observe(box);

// 4. Drag to rotate (mouse or finger)
let dragging = false, lastX = 0;
canvas.addEventListener("pointerdown", function (e) { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", function (e) {
  if (!dragging) return;
  forest.rotation.y += (e.clientX - lastX) * 0.01;   // move 100px -> turn 1 radian (~57°)
  lastX = e.clientX;
  if (reduceMotion) renderer.render(scene, camera);
});
canvas.addEventListener("pointerup", function () { dragging = false; });

// 5. Animation: grow once, then turn slowly. Runs ONLY while the forest is on screen (saves battery)
let running = false, startTime = null;
function frame(ms) {
  if (!running) return;
  if (startTime === null) startTime = ms;
  const t = (ms - startTime) / 1000;
  if (t < 2) setGrowth(t);                 // growing phase (about 1.3 seconds)
  if (!dragging) forest.rotation.y += 0.0015;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
new IntersectionObserver(function (entries) {
  running = entries[0].isIntersecting && !reduceMotion && foliage !== undefined;
  if (running) requestAnimationFrame(frame);
}).observe(block);

// Light / dark switch (sent by script.js): recolour and redraw
document.addEventListener("themechange", function () { applyColors(); renderer.render(scene, camera); });

// 6. Load today's votes
fetch("prediction.json", { cache: "no-store" })
  .then(function (response) { return response.json(); })
  .then(function (data) {
    if (!Array.isArray(data.tree_probs)) { block.hidden = true; return; }   // older file: hide quietly
    probs = data.tree_probs;
    const up = data.trees_up, down = data.trees_total - data.trees_up;
    document.getElementById("forest-summary").textContent =
      down + " of " + data.trees_total + " trees lean DOWN and " + up + " lean UP. " +
      "Many are only slightly sure, so averaging how sure every tree is gives a " +
      Math.round(data.probability_up * 100) + "% chance that VIX rises.";
    buildForest();
    block.hidden = false;   // only now does the visitor see it
    resize();
    // If the forest is already on screen when the data arrives, start the animation now
    const rect = block.getBoundingClientRect();
    if (!reduceMotion && rect.top < window.innerHeight && rect.bottom > 0 && !running) {
      running = true;
      requestAnimationFrame(frame);
    }
  })
  .catch(function () { block.hidden = true; });   // no data or no 3D support: hide, nothing breaks
