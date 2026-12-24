// Body Atlas: 3D viewer
// Models: Z-Anatomy (CC BY-SA 4.0) and Human Reference Atlas female organs (CC BY 4.0).
// Health facts: data/health.json (edit that file to add topics).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---- Layers: change order, names or colours here ----
const LAYERS = [
  { id: 'regions', name: 'Skin',                   color: '#e3b997', on: true  },
  { id: 'muscles', name: 'Muscles',                color: '#b8433f', on: false },
  { id: 'bones',   name: 'Bones',                  color: '#e2d6b8', on: false },
  { id: 'joints',  name: 'Joints & ligaments',     color: '#9fb4cf', on: false },
  { id: 'organs',  name: 'Organs',                 color: '#d4876a', on: false },
  { id: 'vessels', name: 'Heart & blood vessels',  color: '#cc3236', on: false },
  { id: 'nerves',  name: 'Brain, nerves & senses', color: '#e8c440', on: false },
  { id: 'lymph',   name: 'Lymph system',           color: '#86c486', on: false },
  { id: 'female',  name: 'Female organs (separate model)', color: '#d98a9a', on: false },
];
const layerOf = (id) => LAYERS.find((x) => x.id === id);

// The layer buttons in the bottom bar. Each shows one depth of the body.
const SEG = [
  { label: 'Skin',    layers: ['regions'],          bg: '#d9a982', fg: '#3b2414' },
  { label: 'Muscles', layers: ['muscles'],          bg: '#b8433f', fg: '#ffffff' },
  { label: 'Bones',   layers: ['bones'],            bg: '#bfae86', fg: '#2e2614' },
  { label: 'Organs',  layers: ['organs', 'vessels'], bg: '#d4876a', fg: '#ffffff' },
  { label: 'Nerves',  layers: ['nerves'],           bg: '#d1a91c', fg: '#2b2200' },
];

// Quick buttons: label -> name in the model (a part or a group). Add more here.
const QUICK = [
  ['Brain', 'Brain'], ['Eye', 'Eye'], ['Ear', 'Ear'], ['Nose', 'Nose'], ['Mouth', 'Mouth'], ['Teeth', 'Teeth'],
  ['Tongue', 'Tongue'], ['Thyroid', 'Thyroid gland'], ['Voice box', 'Larynx'], ['Hair', 'Hairs'], ['Skull', 'Cranium'],
  ['Heart', 'Heart'], ['Lungs', 'Lungs'], ['Ribs', 'Ribs'], ['Liver', 'Liver'], ['Stomach', 'Stomach'],
  ['Small intestine', 'Small intestine'], ['Large intestine', 'Large intestine'], ['Kidney', 'Kidney'],
  ['Bladder', 'Urinary bladder'], ['Pancreas', 'Pancreas'], ['Spleen', 'Spleen'], ['Spine', 'Vertebral column'],
  ['Spinal cord', 'Spinal cord'], ['Hand', 'Regions of hand'], ['Femur', 'Femur'], ['Knee', 'Knee joint'],
  ['Foot', 'Bones of foot'], ['Female organs', 'Female reproductive system'],
];

// Reproductive / private parts: hidden until "Show reproductive organs" is ticked.
const PRIVATE = /penis|scrot|testi(s|cular)|glans|epididym|ductus deferens|ejaculatory|seminal|prostat|spermatic|genital branch|urogenital region|pubic hair|bulbospongios|ischiocavernos|cremaster|dartos/i;
const CLOTH = '#6aa7be';
const BRIEFS = /^(hypogastric region|inguinal region|anal region|gluteal region|gluteal fold|femoral triangle)$/i;

const $ = (id) => document.getElementById(id);
const isMobile = () => window.matchMedia('(max-width: 860px)').matches;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile() ? 1.75 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#eef2f7');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
scene.add(new THREE.HemisphereLight('#ffffff', '#9aa8b8', 0.9));
const key = new THREE.DirectionalLight('#fff4e8', 1.5);
key.position.set(1.5, 2, 3);
const rim = new THREE.DirectionalLight('#cfe0ff', 0.6);
rim.position.set(-2, 1, -3);
camera.add(key, rim);
scene.add(camera);

// Calm controls: turn sideways only, a little tilt, stop when the finger lifts.
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = false;
controls.rotateSpeed = 0.45;
controls.zoomSpeed = 0.8;
controls.panSpeed = 0.6;
controls.screenSpacePanning = true;
controls.minPolarAngle = Math.PI / 2 - 0.3;
controls.maxPolarAngle = Math.PI / 2 + 0.3;

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

let PARTS = {}, DESC = {}, HEALTH = {}, HEALTH_INDEX = {};
const layerRoots = {};
const partObjects = {};
const hidden = new Set();
let showPrivate = false;
let bodyBox = null, homeDistance = 1;
let needsRender = true;
let cover = null, ground = null;

// Current selection
let selected = null, groupName = null, selIds = [];
let selBox = null;
const ghost = { layers: new Set(), ids: new Set() };
let activeTab = 'overview';

const isPrivate = (id) => PRIVATE.test(PARTS[id]?.[0] || '');

// ---------- Data ----------
async function loadJSON(url) { const r = await fetch(url); return r.json(); }

function buildHealthIndex() {
  HEALTH_INDEX = {};
  for (const [k, v] of Object.entries(HEALTH)) {
    if (k.startsWith('_') || typeof v !== 'object') continue;
    for (const n of [k, v.title, ...(v.match || [])].filter(Boolean)) HEALTH_INDEX[n.toLowerCase()] = { key: v.title || k, value: v };
  }
}

function displayName(id) {
  const p = PARTS[id]; if (!p) return id;
  return p[0] + (p[1] === 'l' ? ' (left)' : p[1] === 'r' ? ' (right)' : '');
}

// Closest entry: the part's own name, then its groups (nearest first), then its whole layer.
function lookup(table, id, withLayer) {
  const p = PARTS[id]; if (!p) return null;
  const chain = [p[0], ...[...p[3]].reverse()];
  if (withLayer) chain.push('layer:' + p[2]);
  for (const name of chain) {
    const hit = table[name.toLowerCase()];
    if (hit) return { name, hit, own: name === p[0] };
  }
  return null;
}

// ---------- Colours ----------
function partColor(layer, id) {
  const name = id ? PARTS[id][0].toLowerCase() : '';
  if (layer === 'female') {
    if (/ilium|ischium|pubis|sacrum|coccyx/.test(name)) return '#ece3cf';
    if (/artery/.test(name)) return '#cc3236';
    if (/vein/.test(name)) return '#3b67c9';
    if (/ovary/.test(name)) return '#ecc36f';
    if (/ligament|mesosalpinx|mesovarium|pouch/.test(name)) return '#c8b49c';
    if (/bladder|ureteral/.test(name)) return '#e6cf73';
    if (/tube|fimbriae|ampulla|infundibulum|ostium|isthmus/.test(name)) return '#e7a2b2';
    return '#d9808f';
  }
  if (layer === 'regions' && /hair|eyelash/.test(name)) return '#2a1c13';
  if (layer === 'regions' && /nail plate/.test(name)) return '#f0cfc4';
  if (layer === 'bones') return /cartilage/.test(name) ? '#a9c9d9' : /tooth|incisor|canine|molar/.test(name) ? '#fffdf5' : '#ece3cf';
  if (layer === 'vessels' && /vein|venous|sinus/.test(name)) return '#3b67c9';
  if (layer === 'vessels' && /lymph/.test(name)) return '#86c486';
  if (layer === 'organs' && /lung|bronch/.test(name)) return '#e5a0a6';
  if (layer === 'organs' && /liver|spleen/.test(name)) return '#8f3a31';
  if (layer === 'organs' && /kidney/.test(name)) return '#a5473c';
  if (layer === 'nerves' && /cornea|lens|vitreous|chamber/.test(name)) return '#cfe8f5';
  if (layer === 'nerves' && /sclera|eyeball/.test(name)) return '#f4f1ea';
  if (layer === 'nerves' && /iris/.test(name)) return '#6b4a2e';
  if (layer === 'nerves' && /gyrus|gyri|lobe|cortex|cerebell|sulc/.test(name)) return '#e6b8b0';
  if (layer === 'nerves') return '#f0cf55';
  return layerOf(layer).color;
}
function surface(layer) {
  if (layer === 'vessels' || layer === 'organs' || layer === 'female') return { roughness: 0.4, metalness: 0 };
  if (layer === 'bones') return { roughness: 0.55, metalness: 0 };
  return { roughness: 0.6, metalness: 0 };
}

// ---------- Loading layers ----------
let loadingCount = 0;
function showLoading(t) { loadingCount++; $('loadingText').textContent = t; $('loading').hidden = false; }
function hideLoading() { if (--loadingCount <= 0) { loadingCount = 0; $('loading').hidden = true; $('topload').hidden = true; } }

// While a layer downloads, its pill fills with the layer colour and a thin line runs across the top.
function segFor(layerId) { return SEG.findIndex((s) => s.layers.includes(layerId)); }
function showProgress(layerId, pct) {
  const L = layerOf(layerId), i = segFor(layerId);
  const col = i >= 0 ? SEG[i].bg : L.color;
  document.documentElement.style.setProperty('--lc', col);
  $('topload').hidden = false;
  $('topload').firstElementChild.style.width = pct + '%';
  $('loadingText').textContent = `Loading ${L.name.toLowerCase()}… ${pct}%`;
  const b = i >= 0 && $('seg').querySelector(`button[data-i="${i}"]`);
  if (b && !b.classList.contains('on')) {
    b.classList.add('load'); b.style.setProperty('--c', col); b.style.setProperty('--p', pct + '%');
    b.querySelector('.lbl').textContent = `${SEG[i].label} ${pct}%`;
  }
}
function endProgress(layerId) {
  const i = segFor(layerId);
  const b = i >= 0 && $('seg').querySelector(`button[data-i="${i}"]`);
  if (b) { b.classList.remove('load'); b.querySelector('.lbl').textContent = SEG[i].label; }
}

const pending = {};
function ensureLayer(id) {
  if (layerRoots[id]) return Promise.resolve(layerRoots[id]);
  if (pending[id]) return pending[id];
  const L = layerOf(id);
  showLoading(`Loading ${L.name.toLowerCase()}…`);
  showProgress(id, 0);
  pending[id] = loader.loadAsync(`models/${id}.glb`, (e) => {
    if (e.total) showProgress(id, Math.round((e.loaded / e.total) * 100));
  }).then((gltf) => {
    endProgress(id);
    const root = gltf.scene;
    root.traverse((o) => {
      const name = o.userData && o.userData.name;
      if (name && PARTS[name]) { partObjects[name] = o; o.userData.partId = name; }
    });
    root.traverse((o) => {
      if (!o.isMesh) return;
      let p = o; while (p && !p.userData.partId) p = p.parent;
      const pid = p ? p.userData.partId : null;
      o.material = new THREE.MeshStandardMaterial({ color: partColor(id, pid), side: THREE.DoubleSide, ...surface(id) });
      if (id === 'female' && pid && /ilium|ischium|pubis|sacrum|coccyx/i.test(PARTS[pid][0])) {
        Object.assign(o.material, { transparent: true, opacity: 0.28, depthWrite: false });
        o.renderOrder = 2;
      }
    });
    scene.add(root);
    layerRoots[id] = root;
    root.visible = L.on;
    applyPrivate();
    applyXray();
    hideLoading();
    if (!bodyBox && id !== 'female') { bodyBox = new THREE.Box3().setFromObject(root); addGround(); resetView(); }
    needsRender = true;
    return root;
  });
  return pending[id];
}

// Female organs come from a different body (Visible Human Female), so they are shown on their own.
async function setLayer(id, on) {
  const L = layerOf(id);
  clearGhost();
  if (on && id === 'female') { for (const o of LAYERS) if (o.on && o.id !== 'female') await setLayer(o.id, false); }
  if (on && id !== 'female' && layerOf('female').on) await setLayer('female', false);
  L.on = on; if (L.input) L.input.checked = on;
  if (on) await ensureLayer(id);
  if (layerRoots[id]) layerRoots[id].visible = L.on;
  if (id === 'female') {
    if (ground) ground.visible = !on;
    $('femaleNote').hidden = !on;
    resetView();
  }
  markSeg();
  needsRender = true;
}

async function showSeg(i) {
  const want = new Set(SEG[i].layers);
  // Download first, so the current layer stays on screen until the new one is ready.
  await Promise.all([...want].map((id) => ensureLayer(id)));
  for (const L of LAYERS) if (L.on && !want.has(L.id)) await setLayer(L.id, false);
  for (const id of want) if (!layerOf(id).on) await setLayer(id, true);
  if (selected) refreshSelection();
}
function markSeg() {
  $('seg').querySelectorAll('button[data-i]').forEach((b) => {
    const i = +b.dataset.i;
    const on = SEG[i].layers.every((l) => layerOf(l).on);
    b.classList.toggle('on', on);
    b.style.background = on ? SEG[i].bg : '';
    b.style.borderColor = on ? SEG[i].bg : '';
    b.style.color = on ? SEG[i].fg : '';
    b.querySelector('.dot').style.background = on ? SEG[i].fg : SEG[i].bg;
    b.setAttribute('aria-checked', on);
  });
}

function applyXray() {
  const xray = $('xray').checked;
  for (const id in layerRoots) {
    if (id !== 'regions' && id !== 'muscles') continue;
    layerRoots[id].traverse((o) => {
      if (!o.isMesh || o.userData.ghostSave) return;
      o.material.transparent = xray;
      o.material.opacity = xray ? 0.22 : 1;
      o.material.depthWrite = !xray;
      o.material.needsUpdate = true;
    });
  }
  needsRender = true;
}

// ---------- Private parts and briefs ----------
function makeCover() {
  const ids = Object.keys(partObjects).filter((k) => PARTS[k][2] === 'regions' && /urogenital region|pubic hair/i.test(PARTS[k][0]));
  if (!ids.length) return;
  const box = new THREE.Box3();
  for (const k of ids) box.expandByObject(partObjects[k]);
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  cover = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial({ color: CLOTH, roughness: 0.85 }));
  cover.scale.set(s.x * 0.4, s.y * 0.48, s.z * 0.36);
  cover.position.set(c.x, c.y + s.y * 0.08, c.z + s.z * 0.02);
  layerRoots.regions.add(cover);
}
function paintBriefs(on) {
  for (const k in partObjects) {
    if (PARTS[k][2] !== 'regions' || !BRIEFS.test(PARTS[k][0])) continue;
    partObjects[k].traverse((o) => {
      if (!o.isMesh) return;
      if (!o.userData.skinColor) o.userData.skinColor = '#' + o.material.color.getHexString();
      o.material.color.set(on ? CLOTH : o.userData.skinColor);
    });
  }
}
function applyPrivate() {
  for (const id in partObjects) if (isPrivate(id)) partObjects[id].visible = showPrivate && !hidden.has(id);
  if (!cover && layerRoots.regions) makeCover();
  if (cover) cover.visible = !showPrivate;
  if (layerRoots.regions) paintBriefs(!showPrivate);
  if (!showPrivate && selected && isPrivate(selected)) select(null);
  needsRender = true;
}

// ---------- Ground shadow ----------
function addGround() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(30,50,70,0.32)'); grd.addColorStop(1, 'rgba(30,50,70,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const s = bodyBox.getSize(new THREE.Vector3()), c = bodyBox.getCenter(new THREE.Vector3());
  ground = new THREE.Mesh(new THREE.PlaneGeometry(s.x * 1.1, s.x * 0.8),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(c.x, bodyBox.min.y + 0.002, c.z);
  ground.raycast = () => {};
  scene.add(ground);
}

// ---------- Camera ----------
function resetView() {
  if (layerOf('female').on && layerRoots.female) {
    const fb = new THREE.Box3().setFromObject(layerRoots.female);
    const fc = fb.getCenter(new THREE.Vector3()), fr = fb.getSize(new THREE.Vector3()).length();
    controls.target.copy(fc); camera.position.set(fc.x, fc.y, fc.z + fr * (isMobile() ? 2.8 : 1.9));
    controls.minDistance = fr * 0.4; controls.maxDistance = fr * 4;
    controls.update(); needsRender = true; return;
  }
  if (!bodyBox) return;
  const c = bodyBox.getCenter(new THREE.Vector3());
  const s = bodyBox.getSize(new THREE.Vector3());
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // Fit the body's height with a small margin, unless the screen is so narrow that the arms would be cut.
  homeDistance = Math.max((s.y / 2) / tan * 1.04, (s.x / 2) / (tan * camera.aspect) * 1.08);
  controls.target.copy(c);
  camera.position.set(c.x, c.y, c.z + homeDistance);
  controls.minDistance = s.y * 0.18;
  controls.maxDistance = homeDistance * 1.15;
  controls.update(); needsRender = true;
}

// Keep the body on screen when moving with two fingers.
controls.addEventListener('change', () => {
  if (bodyBox && !layerOf('female').on) {
    const t = controls.target, b = bodyBox;
    const cl = new THREE.Vector3(THREE.MathUtils.clamp(t.x, b.min.x, b.max.x), THREE.MathUtils.clamp(t.y, b.min.y, b.max.y), THREE.MathUtils.clamp(t.z, b.min.z, b.max.z));
    if (!cl.equals(t)) { const d = cl.clone().sub(t); t.add(d); camera.position.add(d); }
  }
  needsRender = true;
});

// Turn button: a smooth quarter turn around the body.
let turning = null;
function turn(angle = Math.PI / 2) {
  if (turning) return;
  const start = performance.now(), dur = 550;
  const offset0 = camera.position.clone().sub(controls.target);
  turning = (now) => {
    const k = Math.min(1, (now - start) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const off = offset0.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle * e);
    camera.position.copy(controls.target).add(off);
    camera.lookAt(controls.target);
    needsRender = true;
    if (k >= 1) { turning = null; controls.update(); }
  };
}

function focusSelection() {
  if (!selBox || selBox.isEmpty()) return;
  const c = selBox.getCenter(new THREE.Vector3());
  const r = Math.max(selBox.getSize(new THREE.Vector3()).length(), 0.05);
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(c);
  camera.position.copy(c).add(dir.multiplyScalar(Math.max(r * (isMobile() ? 3.4 : 2.6), controls.minDistance)));
  controls.update(); needsRender = true;
}

// ---------- Highlight and "seen through the skin" ----------
function setGlow(obj, color, strength) {
  obj.traverse((o) => {
    if (!o.isMesh || o.userData.ghostSave) return;
    o.material.emissive.set(color);
    o.material.emissiveIntensity = strength;
  });
}
const partVisible = (id) => {
  const L = layerOf(PARTS[id][2]);
  return L.on && layerRoots[L.id] && layerRoots[L.id].visible && partObjects[id] && partObjects[id].visible;
};

// Parts inside the body are drawn on top of the skin with a soft glow, without changing the layer.
async function showGhost(ids) {
  const byLayer = {};
  for (const id of ids) { const l = PARTS[id][2]; (byLayer[l] = byLayer[l] || []).push(id); }
  for (const [l, list] of Object.entries(byLayer)) {
    if (l === 'female') continue;
    await ensureLayer(l);
    const want = new Set(list);
    for (const k in partObjects) if (PARTS[k][2] === l) partObjects[k].visible = want.has(k) && (showPrivate || !isPrivate(k));
    for (const k of list) {
      partObjects[k].traverse((o) => {
        if (!o.isMesh) return;
        o.userData.ghostSave = { transparent: o.material.transparent, opacity: o.material.opacity, depthTest: o.material.depthTest,
          depthWrite: o.material.depthWrite, emissive: o.material.emissive.getHex(), ei: o.material.emissiveIntensity, ro: o.renderOrder };
        Object.assign(o.material, { transparent: true, opacity: 0.92, depthTest: false, depthWrite: false, emissiveIntensity: 0.55 });
        o.material.emissive.set('#e0475b');
        o.material.needsUpdate = true;
        o.renderOrder = 10;
      });
      ghost.ids.add(k);
    }
    layerRoots[l].visible = true;
    ghost.layers.add(l);
  }
}
function clearGhost() {
  if (!ghost.layers.size) return;
  for (const k of ghost.ids) {
    partObjects[k].traverse((o) => {
      const s = o.userData.ghostSave; if (!o.isMesh || !s) return;
      Object.assign(o.material, { transparent: s.transparent, opacity: s.opacity, depthTest: s.depthTest, depthWrite: s.depthWrite, emissiveIntensity: s.ei });
      o.material.emissive.setHex(s.emissive); o.material.needsUpdate = true; o.renderOrder = s.ro;
      delete o.userData.ghostSave;
    });
  }
  for (const l of ghost.layers) {
    for (const k in partObjects) if (PARTS[k][2] === l) partObjects[k].visible = !hidden.has(k) && (showPrivate || !isPrivate(k));
    layerRoots[l].visible = layerOf(l).on;
  }
  ghost.layers.clear(); ghost.ids.clear();
  needsRender = true;
}

// Select one part, or a whole group (e.g. "Heart"). Nothing zooms and the layers stay as they are.
async function select(id, group = null) {
  for (const k of selIds) if (partObjects[k]) setGlow(partObjects[k], '#000000', 0);
  clearGhost();
  selected = id; groupName = group; selIds = [];
  selBox = null;
  if (!id) { showInfo(null); updateMarker(); needsRender = true; return; }
  const ids = group ? Object.keys(PARTS).filter((k) => PARTS[k][3].includes(group) && (showPrivate || !isPrivate(k))) : [id];
  selIds = ids;
  const inside = ids.filter((k) => !partVisible(k));
  if (inside.length && inside.length === ids.length) await showGhost(inside);
  for (const k of ids) if (partObjects[k] && !ghost.ids.has(k)) setGlow(partObjects[k], '#0a84c6', 0.55);
  selBox = new THREE.Box3();
  for (const k of ids) if (partObjects[k] && (partVisible(k) || ghost.ids.has(k))) selBox.expandByObject(partObjects[k]);
  activeTab = 'overview';
  showInfo(id, group);
  updateMarker();
  needsRender = true;
}
function refreshSelection() { const s = selected, g = groupName; if (s) select(s, g); }

// The pulsing ring and name label follow the selected part on screen.
const ring = $('ring'), tip = $('tip');
let hoverTip = null;
function updateMarker() {
  if (!selBox || selBox.isEmpty()) { ring.hidden = true; if (!hoverTip) tip.hidden = true; return; }
  const c = selBox.getCenter(new THREE.Vector3()).project(camera);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const x = (c.x + 1) / 2 * w, y = (1 - c.y) / 2 * h;
  const off = c.z > 1 || x < 0 || x > w || y < 0 || y > h;
  ring.hidden = off; ring.style.left = x + 'px'; ring.style.top = y + 'px';
  if (!hoverTip) {
    tip.hidden = off;
    tip.textContent = groupName || displayName(selected);
    const tw = tip.offsetWidth;
    tip.style.left = Math.min(Math.max(x + 28, 6), w - tw - 6) + 'px';
    tip.style.top = Math.max(y - 14, 6) + 'px';
  }
}

// ---------- Info card with tabs ----------
const TABS = [
  ['overview', 'Overview'], ['problems', 'Problems'], ['care', 'Care'], ['food', 'Food'], ['doctor', 'Doctor'], ['about', 'About'],
];
function list(items) { return '<ul>' + items.map((t) => `<li>${esc(t)}</li>`).join('') + '</ul>'; }
function sources(v) {
  return v?.sources?.length ? `<p class="src">Sources: ${v.sources.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace('www.', ''))}</a>`).join(' · ')} · For learning only, not medical advice.</p>` : '';
}

let infoCtx = null;
function showInfo(id, group = null) {
  const box = $('info');
  if (!id) { box.classList.add('empty'); box.classList.remove('expanded'); infoCtx = null; markChip(null); return; }
  const p = PARTS[id];
  const L = layerOf(p[2]);
  const h = group ? (HEALTH_INDEX[group.toLowerCase()] ? { name: group, hit: HEALTH_INDEX[group.toLowerCase()], own: true } : null) : lookup(HEALTH_INDEX, id, true);
  const d = group ? (DESC[group.toLowerCase()] ? { name: group, hit: DESC[group.toLowerCase()] } : null) : lookup(DESC, id, false);
  infoCtx = { id, group, p, L, h, d, v: h ? h.hit.value : null, topic: h ? h.hit.key : null };
  const isInside = ghost.ids.size > 0;
  $('infoLayer').textContent = L.name + (isInside ? ' · inside the body' : '');
  $('infoLayer').style.background = L.color + '33';
  $('infoLayer').style.color = '#3a2a20';
  $('infoName').textContent = group || displayName(id);
  $('tabs').innerHTML = TABS.map(([k, t]) => `<button role="tab" data-tab="${k}" class="${k === activeTab ? 'on' : ''}" aria-selected="${k === activeTab}">${t}</button>`).join('');
  $('tabs').querySelectorAll('button').forEach((b) => b.onclick = () => { activeTab = b.dataset.tab; showInfo(id, group); });
  renderTab();
  box.classList.remove('empty');
  box.scrollTop = 0;
}

function renderTab() {
  const { id, group, p, h, d, v, topic } = infoCtx;
  const none = '<p class="empty-tab">Not added yet.</p>';
  let html = '';
  if (activeTab === 'overview') {
    html += `<p>${esc(v?.simple || (d ? d.hit.split('\n')[0] : 'Facts for this part are not added yet.'))}</p>`;
    if (h && !h.own) html += `<p class="note">This is part of the <b>${esc(topic)}</b>. The tabs show facts about the ${esc(topic)}.</p>`;
    const path = group ? p[3].slice(0, p[3].indexOf(group)) : p[3];
    if (path.length) html += `<p class="path">${esc(path.join(' › '))}</p>`;
    if (ghost.ids.size) html += `<button class="btn" id="showInside">Show inside</button>`;
    html += `<button class="btn" id="focusBtn">Zoom to it</button>`;
  } else if (activeTab === 'problems') html += v?.diseases?.length ? list(v.diseases) + sources(v) : none;
  else if (activeTab === 'care') html += v?.care?.length ? list(v.care) + sources(v) : none;
  else if (activeTab === 'food') html += v?.food?.length ? list(v.food) + sources(v) : none;
  else if (activeTab === 'doctor') html += v?.doctor?.length ? list(v.doctor) + sources(v) : none;
  else if (activeTab === 'about') {
    html += d ? `<p class="desc">${esc(d.hit)}</p><p class="src">Text from Wikipedia via Z-Anatomy (CC BY-SA) · <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(d.name.replace(/ /g, '_'))}" target="_blank" rel="noopener">Read more on Wikipedia</a></p>` : none;
  }
  $('tabBody').innerHTML = html;
  const si = $('showInside');
  if (si) si.onclick = async () => {
    const l = PARTS[id][2];
    const idx = SEG.findIndex((s) => s.layers.includes(l));
    const keepSel = [id, group];
    clearGhost();
    if (idx >= 0) await showSeg(idx); else await setLayer(l, true);
    await select(...keepSel);
  };
  const fb = $('focusBtn');
  if (fb) fb.onclick = () => { focusSelection(); if (isMobile()) setExpanded(false); };
}

// Phones: tap the handle or swipe to open the card fully.
function setExpanded(on) { $('info').classList.toggle('expanded', on); if (!on) $('info').scrollTop = 0; }
$('infoHandle').addEventListener('click', () => setExpanded(!$('info').classList.contains('expanded')));
let sy = null;
$('info').addEventListener('touchstart', (e) => { sy = e.touches[0].clientY; }, { passive: true });
$('info').addEventListener('touchend', (e) => {
  if (sy === null) return;
  const dy = e.changedTouches[0].clientY - sy; sy = null;
  const info = $('info');
  if (dy < -40) setExpanded(true);
  else if (dy > 50 && info.scrollTop <= 0) info.classList.contains('expanded') ? setExpanded(false) : select(null);
}, { passive: true });

// ---------- Picking: hover (mouse), tap, and touch-and-hold (phones) ----------
const ray = new THREE.Raycaster();
let hovered = null;
function pickExact(x, y) {
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const targets = Object.values(layerRoots).filter((g) => g.visible);
  const hits = ray.intersectObjects(targets, true).filter((h) => shown(h.object) && !ghost.ids.has(partOf(h.object)) && !(h.object.material.transparent && h.object.material.opacity < 0.5));
  for (const h of hits) { const id = partOf(h.object); if (id) return id; }
  return null;
}
function partOf(o) { while (o && !o.userData.partId) o = o.parent; return o ? o.userData.partId : null; }
function pickAt(x, y, forgiving = false) {
  let id = pickExact(x, y);
  if (id || !forgiving) return id;
  for (const rad of [8, 16]) for (let a = 0; a < 8; a++) {
    id = pickExact(x + rad * Math.cos(a * Math.PI / 4), y + rad * Math.sin(a * Math.PI / 4));
    if (id) return id;
  }
  return null;
}
function setHover(id, x, y) {
  if (id !== hovered) {
    if (hovered && partObjects[hovered] && !selIds.includes(hovered)) setGlow(partObjects[hovered], '#000000', 0);
    hovered = id;
    if (id && partObjects[id] && !selIds.includes(id)) setGlow(partObjects[id], '#4fc3f7', 0.3);
    canvas.style.cursor = id ? 'pointer' : '';
    needsRender = true;
  }
  hoverTip = id;
  if (id) {
    const r = $('viewer').getBoundingClientRect();
    tip.textContent = displayName(id); tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = Math.min(Math.max(x - r.left - w / 2, 6), r.width - w - 6) + 'px';
    tip.style.top = Math.max(y - r.top - 50, 6) + 'px';
  } else updateMarker();
}

let down = null, pressTimer = null, scrubbing = false, moveFrame = 0;
const touches = new Set();
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  touches.add(e.pointerId);
  closeLayers(); closeParts();
  down = { x: e.clientX, y: e.clientY, t: Date.now() };
  clearTimeout(pressTimer);
  if (e.pointerType !== 'mouse' && touches.size === 1) {
    pressTimer = setTimeout(() => {
      scrubbing = true; controls.enabled = false;
      setHover(pickAt(down.x, down.y, true), down.x, down.y);
      if (navigator.vibrate) navigator.vibrate(15);
    }, 380);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (scrubbing) { setHover(pickAt(e.clientX, e.clientY, true), e.clientX, e.clientY); return; }
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) clearTimeout(pressTimer);
  if (e.pointerType === 'mouse' && e.buttons === 0 && !moveFrame) {
    moveFrame = requestAnimationFrame(() => { moveFrame = 0; setHover(pickAt(e.clientX, e.clientY), e.clientX, e.clientY); });
  }
});
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') setHover(null); });
canvas.addEventListener('pointerup', (e) => {
  touches.delete(e.pointerId);
  clearTimeout(pressTimer);
  if (scrubbing) {
    scrubbing = false; controls.enabled = true;
    const id = hovered; setHover(null);
    if (id) select(id);
    down = null; return;
  }
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || Date.now() - down.t > 500) { down = null; return; }
  down = null;
  const id = pickAt(e.clientX, e.clientY, e.pointerType !== 'mouse');
  setHover(null);
  select(id);
});
canvas.addEventListener('pointercancel', (e) => {
  touches.delete(e.pointerId); clearTimeout(pressTimer);
  if (scrubbing) { scrubbing = false; controls.enabled = true; setHover(null); }
});

// ---------- Search and quick buttons ----------
function fillNames() {
  const seen = new Set(), dl = $('names');
  dl.innerHTML = '';
  const add = (n) => { if (seen.has(n)) return; seen.add(n); const o = document.createElement('option'); o.value = n; dl.appendChild(o); };
  for (const [label] of QUICK) add(label);
  for (const v of Object.values(HEALTH_INDEX)) add(v.key);
  for (const id in PARTS) {
    if (isPrivate(id) && !showPrivate) continue;
    add(PARTS[id][0]);
    for (const g of PARTS[id][3]) add(g);
  }
}

async function runSearch(q) {
  q = q.trim().toLowerCase(); if (!q) return;
  const quick = QUICK.find(([label]) => label.toLowerCase() === q);
  if (quick) q = quick[1].toLowerCase();
  const keys = Object.keys(PARTS).filter((k) => showPrivate || !isPrivate(k));
  const topic = HEALTH_INDEX[q];
  const names = topic ? [q, ...(topic.value.match || []).map((m) => m.toLowerCase())] : [q];
  let id = null, group = null;
  for (const n of names) {
    id = keys.find((k) => displayName(k).toLowerCase() === n) || keys.find((k) => PARTS[k][0].toLowerCase() === n);
    if (id) break;
    id = keys.find((k) => PARTS[k][3].some((g) => g.toLowerCase() === n));
    if (id) { group = PARTS[id][3].find((g) => g.toLowerCase() === n); break; }
  }
  if (!id) id = keys.find((k) => displayName(k).toLowerCase().includes(q));
  if (!id) { alert('No part found with that name.'); return; }
  // The female organs are a separate model, so that one view still switches.
  if (PARTS[id][2] === 'female' && !layerOf('female').on) await setLayer('female', true);
  if (PARTS[id][2] !== 'female' && layerOf('female').on) await showSeg(0);
  await select(id, group);
  $('search').blur();
  document.querySelector('header').classList.remove('searching');
}

function markChip(b) { $('chips').querySelectorAll('.on').forEach((x) => x.classList.remove('on')); if (b) b.classList.add('on'); }
function buildChips() {
  for (const [label, q] of QUICK) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = async () => { closeParts(); await runSearch(q); markChip(b); };
    $('chips').appendChild(b);
  }
}
function buildSeg() {
  SEG.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'pill';
    b.innerHTML = `<span class="dot" style="background:${s.bg}"></span><span class="lbl">${s.label}</span>`;
    b.setAttribute('role', 'radio'); b.dataset.i = i;
    b.onclick = () => { closeParts(); closeLayers(); showSeg(i); };
    $('seg').appendChild(b);
  });
  markSeg();
}
function buildLayerUI() {
  const counts = {};
  for (const id in PARTS) counts[PARTS[id][2]] = (counts[PARTS[id][2]] || 0) + 1;
  const extra = ['joints', 'vessels', 'lymph', 'female'];
  for (const L of LAYERS) {
    if (!extra.includes(L.id)) continue;
    const row = document.createElement('label');
    row.className = 'layer';
    row.innerHTML = `<input type="checkbox" ${L.on ? 'checked' : ''}><span class="swatch" style="background:${L.color}"></span>${L.name}<small>${counts[L.id] || 0}</small>`;
    row.querySelector('input').addEventListener('change', async (e) => { await setLayer(L.id, e.target.checked); if (selected) refreshSelection(); });
    $('layerList').appendChild(row);
    L.input = row.querySelector('input');
  }
}

$('search').addEventListener('change', (e) => runSearch(e.target.value));
$('search').addEventListener('keydown', (e) => { if (e.key === 'Enter') runSearch(e.target.value); });
$('searchBtn').addEventListener('click', () => {
  const h = document.querySelector('header');
  h.classList.toggle('searching');
  if (h.classList.contains('searching')) { $('search').value = ''; $('search').focus(); }
});

// ---------- Tools ----------
function updateHideLabel() { $('tbHideLabel').textContent = !selected && hidden.size ? 'Show all' : 'Hide'; }
function hideSelected() {
  for (const k of selIds) if (partObjects[k] && !ghost.ids.has(k)) { partObjects[k].visible = false; hidden.add(k); }
  select(null); updateHideLabel();
}
function showAllHidden() {
  for (const k of hidden) partObjects[k].visible = showPrivate || !isPrivate(k);
  hidden.clear(); updateHideLabel(); needsRender = true;
}
function placeSheet(el) { if (!isMobile()) el.style.bottom = (window.innerHeight - $('bar').getBoundingClientRect().top + 8) + 'px'; }
function openParts() { closeLayers(); placeSheet($('partsSheet')); $('partsSheet').classList.add('open'); $('partsBtn').classList.add('on'); $('partsBtn').setAttribute('aria-expanded', 'true'); }
function closeParts() { $('partsSheet').classList.remove('open'); $('partsBtn').classList.remove('on'); $('partsBtn').setAttribute('aria-expanded', 'false'); }
function openLayers() {
  const el = $('layers');
  closeParts(); placeSheet(el);
  el.classList.add('open'); $('tbLayers').classList.add('on'); $('tbLayers').setAttribute('aria-expanded', 'true');
}
function closeLayers() { $('layers').classList.remove('open'); $('tbLayers').classList.remove('on'); $('tbLayers').setAttribute('aria-expanded', 'false'); }

$('closeInfo').onclick = () => select(null);
$('xray').onchange = applyXray;
$('privateToggle').onchange = (e) => { showPrivate = e.target.checked; applyPrivate(); fillNames(); };
$('tbLayers').onclick = () => ($('layers').classList.contains('open') ? closeLayers() : openLayers());
$('partsBtn').onclick = () => ($('partsSheet').classList.contains('open') ? closeParts() : openParts());
$('tbTurn').onclick = () => { closeLayers(); turn(); };
$('tbHide').onclick = () => { closeLayers(); if (selected) hideSelected(); else if (hidden.size) showAllHidden(); };
$('tbFocus').onclick = () => { closeLayers(); if (selected) focusSelection(); };
$('tbReset').onclick = async () => { closeLayers(); await select(null); showAllHidden(); await showSeg(0); resetView(); };

// ---------- Render loop ----------
function resize() {
  document.documentElement.style.setProperty('--bar', $('bar').offsetHeight + 'px');
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const pr = renderer.getPixelRatio();
  if (w && h && (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr))) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); needsRender = true;
  }
}
function loop(now) {
  requestAnimationFrame(loop);
  resize();
  if (turning) turning(now);
  if (needsRender) { renderer.render(scene, camera); updateMarker(); needsRender = false; }
}

// ---------- Start ----------
(async function start() {
  showLoading('Loading…');
  [PARTS, DESC, HEALTH] = await Promise.all([
    loadJSON('data/parts.json'), loadJSON('data/descriptions.json'), loadJSON('data/health.json'),
  ]);
  buildHealthIndex();
  hideLoading();
  buildLayerUI();
  buildChips();
  buildSeg();
  fillNames();
  resize();
  requestAnimationFrame(loop);
  for (const L of LAYERS) if (L.on) await ensureLayer(L.id);
  window.atlas = { pickAt, select, setLayer, showSeg, runSearch, focusSelection, turn, partObjects, PARTS, camera, controls,
    render: () => renderer.render(scene, camera) };
})();
