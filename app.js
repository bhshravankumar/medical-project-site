// Human Body Atlas: 3D viewer
// Models: Z-Anatomy (CC BY-SA 4.0). Health facts: data/health.json (edit that file to add topics).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---- Layers: change order, names or colours here ----
const LAYERS = [
  { id: 'regions', name: 'Skin',                  color: '#e3b997', on: true  },
  { id: 'muscles', name: 'Muscles',               color: '#b8433f', on: false },
  { id: 'bones',   name: 'Bones',                 color: '#ece3cf', on: false },
  { id: 'joints',  name: 'Joints & ligaments',    color: '#9fb4cf', on: false },
  { id: 'organs',  name: 'Organs',                color: '#d4876a', on: false },
  { id: 'vessels', name: 'Heart & blood vessels', color: '#cc3236', on: false },
  { id: 'nerves',  name: 'Brain, nerves & senses', color: '#f0cf55', on: false },
  { id: 'lymph',   name: 'Lymph system',          color: '#86c486', on: false },
  { id: 'female',  name: 'Female organs (separate model)', color: '#d98a9a', on: false },
];
const DEPTH = { regions: 0, muscles: 1, bones: 2, joints: 2, organs: 3, vessels: 3, nerves: 3, lymph: 3, female: 3 };

// Reproductive / private parts: hidden until "Show reproductive organs" is ticked.
const PRIVATE = /penis|scrot|testi(s|cular)|glans|epididym|ductus deferens|ejaculatory|seminal|prostat|spermatic|genital branch|urogenital region|pubic hair|bulbospongios|ischiocavernos|cremaster|dartos/i;
const CLOTH = '#2f3e5c';
const BRIEFS = /^(hypogastric region|inguinal region|anal region|gluteal region|gluteal fold|femoral triangle)$/i;

const $ = (id) => document.getElementById(id);
const isMobile = () => window.matchMedia('(max-width: 860px)').matches;

// ---------- Scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile() ? 1.75 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0f1720');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.rotateSpeed = 0.8;
scene.add(new THREE.HemisphereLight('#ffffff', '#3a4a5c', 0.9));
const key = new THREE.DirectionalLight('#fff4e8', 1.6);
key.position.set(1.5, 2, 3);
const rim = new THREE.DirectionalLight('#a9c8ff', 0.7);
rim.position.set(-2, 1, -3);
camera.add(key, rim);
scene.add(camera);

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

let PARTS = {}, DESC = {}, HEALTH = {}, HEALTH_INDEX = {};
const layerRoots = {};
const partObjects = {};
const hidden = new Set();
let selected = null, groupSel = [], groupName = null;
let showPrivate = false;
let bodyBox = null;
let needsRender = true;
let cover = null;

const isPrivate = (id) => PRIVATE.test(PARTS[id]?.[0] || '');

// ---------- Data ----------
async function loadJSON(url) { const r = await fetch(url); return r.json(); }

// Every health entry can be found by its key, its title, and each name in "match".
function buildHealthIndex() {
  HEALTH_INDEX = {};
  for (const [k, v] of Object.entries(HEALTH)) {
    if (k.startsWith('_') || typeof v !== 'object') continue;
    const names = [k, v.title, ...(v.match || [])].filter(Boolean);
    for (const n of names) HEALTH_INDEX[n.toLowerCase()] = { key: v.title || k, value: v };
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
  if (layer === 'vessels' && /vein|venous|sinus/.test(name)) return '#3b67c9';
  if (layer === 'vessels' && /lymph/.test(name)) return '#86c486';
  if (layer === 'bones' && /cartilage/.test(name)) return '#a9c9d9';
  if (layer === 'bones' && /tooth|incisor|canine|molar/.test(name)) return '#fffdf5';
  if (layer === 'organs' && /lung|bronch/.test(name)) return '#e5a0a6';
  if (layer === 'organs' && /liver|spleen/.test(name)) return '#8f3a31';
  if (layer === 'organs' && /kidney/.test(name)) return '#a5473c';
  if (layer === 'nerves' && /cornea|lens|vitreous|chamber/.test(name)) return '#cfe8f5';
  if (layer === 'nerves' && /sclera|eyeball/.test(name)) return '#f4f1ea';
  if (layer === 'nerves' && /iris/.test(name)) return '#6b4a2e';
  if (layer === 'nerves' && /gyrus|gyri|lobe|cortex|cerebell|sulc/.test(name)) return '#e6b8b0';
  return LAYERS.find((x) => x.id === layer).color;
}

function surface(layer) {
  if (layer === 'bones') return { roughness: 0.55, metalness: 0 };
  if (layer === 'regions') return { roughness: 0.62, metalness: 0 };
  if (layer === 'vessels' || layer === 'organs') return { roughness: 0.38, metalness: 0 };
  return { roughness: 0.5, metalness: 0 };
}

// ---------- Layers ----------
function buildLayerUI() {
  const list = $('layerList');
  const counts = {};
  for (const id in PARTS) counts[PARTS[id][2]] = (counts[PARTS[id][2]] || 0) + 1;
  for (const L of LAYERS) {
    const row = document.createElement('label');
    row.className = 'layer';
    row.innerHTML = `<input type="checkbox" ${L.on ? 'checked' : ''}>
      <span class="swatch" style="background:${L.color}"></span>${L.name}<small>${counts[L.id] || 0}</small>`;
    row.querySelector('input').addEventListener('change', (e) => setLayer(L.id, e.target.checked));
    list.appendChild(row);
    L.input = row.querySelector('input');
  }
}

let loadingCount = 0;
function showLoading(t) { loadingCount++; $('loading').textContent = t; $('loading').hidden = false; }
function hideLoading() { if (--loadingCount <= 0) { loadingCount = 0; $('loading').hidden = true; } }

const pending = {};
function ensureLayer(id) {
  if (layerRoots[id]) return Promise.resolve(layerRoots[id]);
  if (pending[id]) return pending[id];
  const L = LAYERS.find((x) => x.id === id);
  showLoading(`Loading ${L.name}…`);
  pending[id] = loader.loadAsync(`models/${id}.glb`, (e) => {
    if (e.total) $('loading').textContent = `Loading ${L.name}… ${Math.round((e.loaded / e.total) * 100)}%`;
  }).then((gltf) => {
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
      // In the female view the pelvis bones are see-through, so the organs inside stay visible and tappable.
      if (id === 'female' && pid && /ilium|ischium|pubis|sacrum|coccyx/i.test(PARTS[pid][0])) {
        Object.assign(o.material, { transparent: true, opacity: 0.28, depthWrite: false });
        o.renderOrder = 2;
      }
      o.userData.layer = id;
    });
    scene.add(root);
    layerRoots[id] = root;
    root.visible = L.on;
    applyPrivate();
    applyXray();
    hideLoading();
    if (!bodyBox && id !== 'female') { bodyBox = new THREE.Box3().setFromObject(root); addGround(); resetView(); startIntro(); }
    needsRender = true;
    return root;
  });
  return pending[id];
}

// The female organs come from a different body (Visible Human Female), so they are shown on their own.
async function setLayer(id, on) {
  const L = LAYERS.find((x) => x.id === id);
  if (on && id === 'female') { for (const o of LAYERS) if (o.on && o.id !== 'female') await setLayer(o.id, false); }
  if (on && id !== 'female' && LAYERS.find((x) => x.id === 'female').on) await setLayer('female', false);
  L.on = on; L.input.checked = on;
  if (on) await ensureLayer(id);
  if (layerRoots[id]) layerRoots[id].visible = L.on;
  if (id === 'female') {
    if (ground) ground.visible = !on;
    $('femaleNote').hidden = !on;
    if (on) markPeel(-1);
    if (on) resetView();
  }
  needsRender = true;
}

function applyXray() {
  const xray = $('xray').checked;
  for (const id in layerRoots) {
    if (id === 'female') continue;
    const outer = id === 'regions' || id === 'muscles';
    layerRoots[id].traverse((o) => {
      if (!o.isMesh) return;
      const t = xray && outer;
      o.material.transparent = t;
      o.material.opacity = t ? 0.22 : 1;
      o.material.depthWrite = !t;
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
  cover = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial({ color: CLOTH, roughness: 0.9 }));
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

// ---------- Camera ----------
function resetView() {
  if (LAYERS.find((x) => x.id === 'female').on && layerRoots.female) {
    const fb = new THREE.Box3().setFromObject(layerRoots.female);
    const fc = fb.getCenter(new THREE.Vector3()), fr = fb.getSize(new THREE.Vector3()).length();
    controls.target.copy(fc); camera.position.set(fc.x, fc.y, fc.z + fr * (isMobile() ? 3.4 : 1.9));
    if (isMobile()) controls.target.y -= fr * 0.12;
    controls.update(); needsRender = true; return;
  }
  if (!bodyBox) return;
  const c = bodyBox.getCenter(new THREE.Vector3());
  const s = bodyBox.getSize(new THREE.Vector3());
  const aspect = Math.max(camera.aspect, 0.3);
  const fit = (s.y / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (isMobile() ? 1.5 : 1.3);
  controls.target.copy(c);
  controls.target.y -= s.y * (isMobile() ? 0.035 : 0.05);
  camera.position.set(c.x, c.y, c.z + fit);
  controls.update(); needsRender = true;
}

function focusBox(box) {
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getSize(new THREE.Vector3()).length(), 0.04);
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(c);
  camera.position.copy(c).add(dir.multiplyScalar(r * (isMobile() ? 3.6 : 2.4)));
  // On phones the info card covers the bottom: move the part a little higher on screen.
  if (isMobile()) { const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); controls.target.addScaledVector(up, -r * 0.28); }
  controls.update(); needsRender = true;
}

function focusSelection() {
  const ids = groupSel.length ? groupSel : selected ? [selected] : [];
  const box = new THREE.Box3();
  for (const k of ids) if (partObjects[k] && partObjects[k].visible) box.expandByObject(partObjects[k]);
  focusBox(box);
}

// ---------- Selection ----------
function setHighlight(obj, on) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material.emissive.set(on ? '#1e88e5' : '#000000');
    o.material.emissiveIntensity = on ? 0.75 : 0;
  });
}

function select(id, group = null) {
  if (hovered) { const h = hovered; hovered = null; if (partObjects[h]) setGlow(partObjects[h], false); }
  if (selected && partObjects[selected]) setHighlight(partObjects[selected], false);
  for (const g of groupSel) if (partObjects[g]) setHighlight(partObjects[g], false);
  groupSel = []; groupName = group; selected = id;
  if (group) {
    groupSel = Object.keys(PARTS).filter((k) => PARTS[k][3].includes(group) && (showPrivate || !isPrivate(k)));
    for (const g of groupSel) if (partObjects[g]) setHighlight(partObjects[g], true);
  } else if (id && partObjects[id]) setHighlight(partObjects[id], true);
  showInfo(id, group);
  needsRender = true;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const list = (items) => '<ul>' + items.map((t) => `<li>${esc(t)}</li>`).join('') + '</ul>';
const section = (cls, title, inner, open) => `<details class="${cls}"${open ? ' open' : ''}><summary>${title}</summary>${inner}</details>`;

function showInfo(id, group = null) {
  const box = $('info');
  if (!id) { box.classList.add('empty'); box.classList.remove('expanded'); return; }
  const p = PARTS[id];
  const L = LAYERS.find((x) => x.id === p[2]);
  $('infoLayer').textContent = L.name;
  $('infoLayer').style.background = L.color;
  $('infoName').textContent = group || displayName(id);
  $('infoPath').textContent = (group ? p[3].slice(0, p[3].indexOf(group)) : p[3]).join(' › ');

  const h = group ? (HEALTH_INDEX[group.toLowerCase()] ? { name: group, hit: HEALTH_INDEX[group.toLowerCase()], own: true } : null) : lookup(HEALTH_INDEX, id, true);
  const d = group ? (DESC[group.toLowerCase()] ? { name: group, hit: DESC[group.toLowerCase()] } : null) : lookup(DESC, id, false);
  const v = h ? h.hit.value : null;
  const topic = h ? h.hit.key : null;

  $('infoSimple').textContent = v?.simple || (d ? d.hit.split('\n')[0] : 'Facts for this part are not added yet.');
  let html = '';
  if (h && !h.own) html += `<p class="note">This is part of the <b>${esc(topic)}</b>. The facts below are about the ${esc(topic)}.</p>`;
  const desk = !isMobile();
  if (v?.diseases?.length) html += section('s-dis', '⚠ Common problems', list(v.diseases), true);
  if (v?.care?.length) html += section('s-care', '✓ How to take care', list(v.care), desk);
  if (v?.food?.length) html += section('s-food', '🥕 Good food', list(v.food), desk);
  if (v?.doctor?.length) html += section('s-doc', '✚ See a doctor if', list(v.doctor), desk);
  if (d) html += section('s-about', `About ${esc(d.name)}`, `<p class="desc">${esc(d.hit)}</p><p class="src">Text from Wikipedia via Z-Anatomy (CC BY-SA) · <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(d.name.replace(/ /g, '_'))}" target="_blank" rel="noopener">Read more</a></p>`, !v && desk);
  if (v?.sources?.length) html += `<p class="src">Sources: ${v.sources.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace('www.', ''))}</a>`).join(' · ')}<br>For learning only, not medical advice.</p>`;
  $('infoBody').innerHTML = html;
  $('wikiLink').href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent((d ? d.name : p[0]).replace(/ /g, '_'));
  $('infoMore').hidden = !html;
  box.classList.remove('empty', 'expanded');
  box.scrollTop = 0;
}

// ---------- Info sheet: tap or swipe to expand (phones) ----------
function setExpanded(on) { $('info').classList.toggle('expanded', on); if (!on) $('info').scrollTop = 0; }
$('infoHandle').addEventListener('click', () => setExpanded(!$('info').classList.contains('expanded')));
$('infoMore').addEventListener('click', () => setExpanded(true));
document.querySelector('#info .peek').addEventListener('click', () => { if (isMobile()) setExpanded(true); });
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
const tip = $('tip');
let hovered = null;

const isSelectedId = (id) => (groupSel.length ? groupSel.includes(id) : id === selected);
function setGlow(obj, on) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material.emissive.set(on ? '#4fc3f7' : '#000000');
    o.material.emissiveIntensity = on ? 0.35 : 0;
  });
}
function setHover(id) {
  if (id === hovered) return;
  if (hovered && partObjects[hovered] && !isSelectedId(hovered)) setGlow(partObjects[hovered], false);
  hovered = id;
  if (id && partObjects[id] && !isSelectedId(id)) setGlow(partObjects[id], true);
  canvas.style.cursor = id ? 'pointer' : '';
  needsRender = true;
}
function showTip(id, x, y, ms) {
  clearTimeout(showTip.t);
  if (!id) { tip.hidden = true; return; }
  const r = $('viewer').getBoundingClientRect();
  tip.textContent = displayName(id);
  tip.hidden = false;
  const w = tip.offsetWidth;
  tip.style.left = Math.min(Math.max(x - r.left - w / 2, 6), r.width - w - 6) + 'px';
  tip.style.top = Math.max(y - r.top - 56, 6) + 'px';
  if (ms) showTip.t = setTimeout(() => { tip.hidden = true; }, ms);
}

function pickExact(x, y) {
  const r = canvas.getBoundingClientRect();
  const m = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(m, camera);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const targets = Object.values(layerRoots).filter((g) => g.visible);
  const hits = ray.intersectObjects(targets, true).filter((h) => shown(h.object) && !(h.object.material.transparent && h.object.material.opacity < 0.5));
  for (const h of hits) {
    let o = h.object; while (o && !o.userData.partId) o = o.parent;
    if (o) return o.userData.partId;
  }
  return null;
}
// If the finger lands just beside a small part, look a little around the point.
function pickAt(x, y, forgiving = false) {
  let id = pickExact(x, y);
  if (id || !forgiving) return id;
  for (const rad of [8, 16]) for (let a = 0; a < 8; a++) {
    id = pickExact(x + rad * Math.cos(a * Math.PI / 4), y + rad * Math.sin(a * Math.PI / 4));
    if (id) return id;
  }
  return null;
}

let down = null, pressTimer = null, scrubbing = false;
const touches = new Set();
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  touches.add(e.pointerId);
  stopIntro();
  down = { x: e.clientX, y: e.clientY, t: Date.now() };
  clearTimeout(pressTimer);
  if (e.pointerType !== 'mouse' && touches.size === 1) {
    pressTimer = setTimeout(() => {
      scrubbing = true; controls.enabled = false;
      const id = pickAt(down.x, down.y, true);
      setHover(id); showTip(id, down.x, down.y);
      if (navigator.vibrate) navigator.vibrate(15);
    }, 380);
  } else clearTimeout(pressTimer);
});
canvas.addEventListener('pointermove', (e) => {
  if (scrubbing) {
    const id = pickAt(e.clientX, e.clientY, true);
    setHover(id); showTip(id, e.clientX, e.clientY);
    return;
  }
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) clearTimeout(pressTimer);
  if (e.pointerType === 'mouse' && e.buttons === 0) {
    if (moveFrame) return;
    moveFrame = requestAnimationFrame(() => {
      moveFrame = 0;
      const id = pickAt(e.clientX, e.clientY);
      setHover(id); showTip(id, e.clientX, e.clientY);
    });
  }
});
let moveFrame = 0;
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { setHover(null); showTip(null); } });
function endPointer(e) {
  touches.delete(e.pointerId);
  clearTimeout(pressTimer);
  if (scrubbing) {
    scrubbing = false; controls.enabled = true;
    const id = hovered; setHover(null);
    if (id) { select(id); showTip(id, e.clientX, e.clientY, 1400); } else showTip(null);
    down = null; return;
  }
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || Date.now() - down.t > 500) { down = null; return; }
  down = null;
  closeLayers();
  const id = pickAt(e.clientX, e.clientY, e.pointerType !== 'mouse');
  setHover(null);
  select(id);
  if (id) showTip(id, e.clientX, e.clientY, e.pointerType === 'mouse' ? 0 : 1400);
  else showTip(null);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); clearTimeout(pressTimer); if (scrubbing) { scrubbing = false; controls.enabled = true; setHover(null); showTip(null); } });

// ---------- Search ----------
function fillNames() {
  const seen = new Set(), dl = $('names');
  dl.innerHTML = '';
  const add = (n) => { if (seen.has(n)) return; seen.add(n); const o = document.createElement('option'); o.value = n; dl.appendChild(o); };
  for (const v of Object.values(HEALTH_INDEX)) add(v.key);
  for (const id in PARTS) {
    if (isPrivate(id) && !showPrivate) continue;
    add(PARTS[id][0]);
    for (const g of PARTS[id][3]) add(g);
  }
}

async function runSearch(q) {
  stopIntro();
  q = q.trim().toLowerCase(); if (!q) return;
  const keys = Object.keys(PARTS).filter((k) => showPrivate || !isPrivate(k));
  // A health topic name (e.g. "Eye") searches its first matching group or part name.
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
  const members = group ? keys.filter((k) => PARTS[k][3].includes(group)) : [id];
  const need = new Set(members.map((k) => PARTS[k][2]));
  const deepest = Math.min(...[...need].map((L) => DEPTH[L]));
  for (const L of LAYERS) if (L.on && DEPTH[L.id] < deepest && !need.has(L.id)) await setLayer(L.id, false);
  for (const L of need) await setLayer(L, true);
  select(id, group);
  focusSelection();
  $('search').blur();
  document.querySelector('header').classList.remove('searching');
}

$('search').addEventListener('change', (e) => runSearch(e.target.value));
$('search').addEventListener('keydown', (e) => { if (e.key === 'Enter') runSearch(e.target.value); });
$('searchBtn').addEventListener('click', () => {
  const h = document.querySelector('header');
  h.classList.toggle('searching');
  if (h.classList.contains('searching')) { $('search').value = ''; $('search').focus(); }
});

// ---------- Quick topic buttons ----------
// label -> name in the model (part or group). Add more here.
const QUICK = [
  ['Brain', 'Brain'], ['Eye', 'Eye'], ['Ear', 'Ear'], ['Nose', 'Nose'], ['Mouth', 'Mouth'], ['Teeth', 'Teeth'],
  ['Tongue', 'Tongue'], ['Thyroid', 'Thyroid gland'], ['Voice box', 'Larynx'], ['Hair', 'Hairs'], ['Skull', 'Cranium'],
  ['Heart', 'Heart'], ['Lungs', 'Lungs'], ['Ribs', 'Ribs'], ['Liver', 'Liver'], ['Stomach', 'Stomach'],
  ['Small intestine', 'Small intestine'], ['Large intestine', 'Large intestine'], ['Kidney', 'Kidney'],
  ['Bladder', 'Urinary bladder'], ['Pancreas', 'Pancreas'], ['Spleen', 'Spleen'], ['Spine', 'Vertebral column'],
  ['Spinal cord', 'Spinal cord'], ['Hand', 'Regions of hand'], ['Femur', 'Femur'], ['Knee', 'Knee joint'], ['Foot', 'Bones of foot'],
  ['Female organs', 'Female reproductive system'],
];
function buildChips() {
  const row = $('chips');
  for (const [label, q] of QUICK) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = async () => {
      row.querySelectorAll('.on').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      await runSearch(q);
    };
    row.appendChild(b);
  }
}

// ---------- Buttons ----------
function hideSelected() {
  const ids = groupSel.length ? groupSel : selected ? [selected] : [];
  for (const id of ids) if (partObjects[id]) { partObjects[id].visible = false; hidden.add(id); }
  select(null);
}
function showAllHidden() {
  for (const id of hidden) partObjects[id].visible = showPrivate || !isPrivate(id);
  hidden.clear(); needsRender = true;
}
function openLayers() { $('layers').classList.add('open'); $('tbLayers').classList.add('on'); }
function closeLayers() { $('layers').classList.remove('open'); $('tbLayers').classList.remove('on'); }

$('closeInfo').onclick = () => { select(null); $('chips').querySelectorAll('.on').forEach((x) => x.classList.remove('on')); };
$('hidePart').onclick = hideSelected;
$('showAll').onclick = showAllHidden;
$('resetView').onclick = resetView;
$('xray').onchange = applyXray;
$('privateToggle').onchange = (e) => { showPrivate = e.target.checked; applyPrivate(); fillNames(); };
$('tbLayers').onclick = () => ($('layers').classList.contains('open') ? closeLayers() : openLayers());
$('layersDone').onclick = closeLayers;
$('tbHide').onclick = () => { if (selected) hideSelected(); else if (hidden.size) showAllHidden(); };
$('tbFocus').onclick = () => { if (selected) focusSelection(); };
$('tbReset').onclick = () => { showAllHidden(); select(null); resetView(); };
$('resetView').addEventListener('click', () => select(null));

// Soft round shadow under the feet.
function addGround() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const s = bodyBox.getSize(new THREE.Vector3()), c = bodyBox.getCenter(new THREE.Vector3());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s.x * 1.1, s.x * 0.8),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(c.x, bodyBox.min.y + 0.002, c.z);
  m.raycast = () => {};
  scene.add(m);
  ground = m;
}
let ground = null;

// The body turns slowly until the first touch.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function startIntro() { if (!reduceMotion) { controls.autoRotate = true; controls.autoRotateSpeed = 1.6; } }
function stopIntro() { controls.autoRotate = false; }

// ---------- Peel slider: one step shows one depth ----------
const PEEL = [
  { label: 'Skin', layers: ['regions'] },
  { label: 'Muscles', layers: ['muscles'] },
  { label: 'Bones', layers: ['bones'] },
  { label: 'Organs', layers: ['organs', 'vessels'] },
  { label: 'Nerves', layers: ['nerves'] },
];
function buildPeel() {
  $('peelLabels').innerHTML = PEEL.map((p, i) => `<span data-i="${i}">${p.label}</span>`).join('');
  $('peelLabels').querySelectorAll('span').forEach((sp) => sp.onclick = () => { $('peel').value = sp.dataset.i; setPeel(+sp.dataset.i); });
  $('peel').addEventListener('input', (e) => setPeel(+e.target.value));
  markPeel(0);
}
function markPeel(i) { $('peelLabels').querySelectorAll('span').forEach((sp) => sp.classList.toggle('on', +sp.dataset.i === i)); }
async function setPeel(i) {
  stopIntro(); markPeel(i);
  const want = new Set(PEEL[i].layers);
  for (const L of LAYERS) if (L.on && !want.has(L.id)) await setLayer(L.id, false);
  for (const id of want) await setLayer(id, true);
}

// ---------- Render loop ----------
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); needsRender = true;
  }
}
controls.addEventListener('change', () => { needsRender = true; });
function loop() {
  requestAnimationFrame(loop);
  resize();
  controls.update();
  if (needsRender) { renderer.render(scene, camera); needsRender = false; }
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
  buildPeel();
  fillNames();
  resize();
  loop();
  for (const L of LAYERS) if (L.on) await ensureLayer(L.id);
  window.atlas = { pickAt, select, setLayer, focusSelection, partObjects, PARTS, camera, controls, runSearch,
    render: () => renderer.render(scene, camera) };
})();
