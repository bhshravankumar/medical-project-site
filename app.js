// Human Body Atlas: 3D viewer
// Models: Z-Anatomy (CC BY-SA 4.0). Health text: data/health.json (edit that file to add parts).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// ---- Layers: change order, names or colours here ----
const LAYERS = [
  { id: 'regions', name: 'Skin / body regions', color: '#e0b89a', on: false },
  { id: 'muscles', name: 'Muscles',             color: '#c0504d', on: false },
  { id: 'bones',   name: 'Bones',               color: '#efe6d2', on: true  },
  { id: 'joints',  name: 'Joints & ligaments',  color: '#8fa8c8', on: false },
  { id: 'organs',  name: 'Organs',              color: '#d98c6a', on: false },
  { id: 'vessels', name: 'Heart & blood vessels', color: '#d0393b', on: false },
  { id: 'nerves',  name: 'Brain & nerves',      color: '#f2d45c', on: false },
  { id: 'lymph',   name: 'Lymph system',        color: '#8bc58b', on: false },
];

// Reproductive / private parts: hidden until "Show reproductive organs" is ticked.
const PRIVATE = /penis|scrot|testi(s|cular)|glans|epididym|ductus deferens|ejaculatory|seminal|prostat|spermatic|genital branch|urogenital region|pubic hair|bulbospongios|ischiocavernos|cremaster|dartos/i;
const isPrivate = (id) => PRIVATE.test(PARTS[id]?.[0] || '');
let showPrivate = false;

const $ = (id) => document.getElementById(id);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0f1720');
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
scene.add(new THREE.HemisphereLight('#ffffff', '#445566', 2.2));
const sun = new THREE.DirectionalLight('#ffffff', 1.6);
camera.add(sun); sun.position.set(1, 2, 3);
scene.add(camera);

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

let PARTS = {}, DESC = {}, HEALTH = {};
const layerRoots = {};      // layer id -> THREE.Group
const partObjects = {};     // part id -> THREE.Object3D
const hidden = new Set();
let selected = null;
let bodyBox = null;
let needsRender = true;

// ---------- Data ----------
async function loadJSON(url) { const r = await fetch(url); return r.json(); }

function displayName(id) {
  const p = PARTS[id]; if (!p) return id;
  const side = p[1] === 'l' ? ' (left)' : p[1] === 'r' ? ' (right)' : '';
  return p[0] + side;
}

// Find the closest entry for a part: its own name first, then its groups from nearest to widest.
function lookup(table, id) {
  const p = PARTS[id]; if (!p) return null;
  const chain = [p[0], ...[...p[3]].reverse()];
  for (const name of chain) {
    const hit = table[name.toLowerCase()];
    if (hit) return { key: name, value: hit, own: name === p[0] };
  }
  return null;
}

// Colour for each part: layer colour, with veins blue and teeth/cartilage lighter.
function partColor(layer, o) {
  let p = o; while (p && !p.userData.partId) p = p.parent;
  const name = p ? PARTS[p.userData.partId][0].toLowerCase() : '';
  if (layer === 'vessels' && /vein|venous|sinus/.test(name)) return '#3f6fd1';
  if (layer === 'vessels' && /lymph/.test(name)) return '#8bc58b';
  if (layer === 'bones' && /cartilage/.test(name)) return '#a9c9d9';
  if (layer === 'bones' && /tooth|incisor|canine|molar/.test(name)) return '#fffdf5';
  if (layer === 'organs' && /lung|bronch/.test(name)) return '#e7a1a8';
  if (layer === 'organs' && /liver|spleen/.test(name)) return '#9c3f35';
  if (layer === 'organs' && /kidney/.test(name)) return '#a8493d';
  return LAYERS.find((x) => x.id === layer).color;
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

async function ensureLayer(id) {
  if (layerRoots[id]) return layerRoots[id];
  const L = LAYERS.find((x) => x.id === id);
  showLoading(`Loading ${L.name}…`);
  const gltf = await loader.loadAsync(`models/${id}.glb`);
  const root = gltf.scene;
  root.traverse((o) => {
    const name = o.userData && o.userData.name;
    if (name && PARTS[name]) { partObjects[name] = o; o.userData.partId = name; }
  });
  root.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone();
      o.material.side = THREE.DoubleSide;
      o.material.color.set(partColor(id, o));
      o.material.roughness = 0.6; o.material.metalness = 0;
      o.userData.baseColor = o.material.color.clone();
      o.userData.layer = id;
    }
  });
  scene.add(root);
  layerRoots[id] = root;
  applyPrivate();
  applyXray();
  hideLoading();
  if (!bodyBox) { bodyBox = new THREE.Box3().setFromObject(root); resetView(); }
  return root;
}

async function setLayer(id, on) {
  const L = LAYERS.find((x) => x.id === id);
  L.on = on; L.input.checked = on;
  if (on) await ensureLayer(id);
  if (layerRoots[id]) layerRoots[id].visible = on;
  needsRender = true;
}

// Skin regions painted as briefs (underwear) while private parts are hidden.
const CLOTH = '#2f3e5c';
const BRIEFS = /^(hypogastric region|inguinal region|anal region|gluteal region|gluteal fold|femoral triangle)$/i;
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

// A smooth cloth cover over the groin, shown on the skin layer when private parts are hidden.
let cover = null;
function makeCover() {
  const ids = Object.keys(partObjects).filter((k) => PARTS[k][2] === 'regions' && /urogenital region|pubic hair/i.test(PARTS[k][0]));
  if (!ids.length) return;
  const box = new THREE.Box3();
  for (const k of ids) box.expandByObject(partObjects[k]);
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  cover = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32),
    new THREE.MeshStandardMaterial({ color: CLOTH, roughness: 0.9 }));
  cover.scale.set(s.x * 0.4, s.y * 0.48, s.z * 0.36);
  cover.position.set(c.x, c.y + s.y * 0.08, c.z + s.z * 0.02);
  cover.userData.layer = 'regions';
  layerRoots.regions.add(cover);
}

function applyPrivate() {
  for (const id in partObjects) if (isPrivate(id)) partObjects[id].visible = showPrivate && !hidden.has(id);
  if (!cover && layerRoots.regions) makeCover();
  if (cover) cover.visible = !showPrivate;
  if (layerRoots.regions) paintBriefs(!showPrivate);
  if (!showPrivate && selected && isPrivate(selected)) select(null);
  needsRender = true;
}

function applyXray() {
  const xray = $('xray').checked;
  for (const id in layerRoots) {
    const outer = id === 'regions' || id === 'muscles';
    layerRoots[id].traverse((o) => {
      if (!o.isMesh) return;
      o.material.transparent = xray && outer;
      o.material.opacity = xray && outer ? 0.25 : 1;
      o.material.depthWrite = !(xray && outer);
      o.material.needsUpdate = true;
    });
  }
  needsRender = true;
}

// ---------- Camera ----------
function resetView() {
  if (!bodyBox) return;
  const c = bodyBox.getCenter(new THREE.Vector3());
  const s = bodyBox.getSize(new THREE.Vector3());
  controls.target.copy(c);
  camera.position.set(c.x, c.y, c.z + s.y * 1.7);
  controls.update(); needsRender = true;
}

function focusOn(obj) { focusBox(new THREE.Box3().setFromObject(obj)); }
function focusBox(box) {
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getSize(new THREE.Vector3()).length(), 0.05);
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(c);
  camera.position.copy(c).add(dir.multiplyScalar(r * 2.2));
  controls.update(); needsRender = true;
}

// ---------- Selection ----------
function setHighlight(obj, on) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material.emissive = new THREE.Color(on ? '#1e88e5' : '#000000');
    o.material.emissiveIntensity = on ? 0.9 : 0;
  });
}

let groupSel = [];
function select(id, group = null) {
  if (selected && partObjects[selected]) setHighlight(partObjects[selected], false);
  for (const g of groupSel) if (partObjects[g]) setHighlight(partObjects[g], false);
  groupSel = [];
  selected = id;
  if (group) {
    groupSel = Object.keys(PARTS).filter((k) => PARTS[k][3].includes(group));
    for (const g of groupSel) if (partObjects[g]) setHighlight(partObjects[g], true);
  } else if (id && partObjects[id]) setHighlight(partObjects[id], true);
  showInfo(id, group);
  needsRender = true;
}

function list(items) { return '<ul>' + items.map((t) => `<li>${esc(t)}</li>`).join('') + '</ul>'; }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function showInfo(id, group = null) {
  const box = $('info');
  if (!id) { box.hidden = true; return; }
  const p = group ? [group, '', PARTS[id][2], PARTS[id][3].slice(0, PARTS[id][3].indexOf(group))] : PARTS[id];
  const L = LAYERS.find((x) => x.id === p[2]);
  $('infoLayer').textContent = L.name;
  $('infoLayer').style.background = L.color;
  $('infoName').textContent = group ? group : displayName(id);
  $('infoPath').textContent = p[3].join(' › ');

  const look = (t) => group ? (t[group.toLowerCase()] ? { key: group, value: t[group.toLowerCase()], own: true } : null) : lookup(t, id);
  const h = look(HEALTH);
  let html = '';
  if (h) {
    const v = h.value;
    if (!h.own) html += `<p class="note">This is part of the <b>${esc(v.title || h.key)}</b>. Health facts below are for the ${esc(v.title || h.key)}.</p>`;
    if (v.simple) html += `<p class="simple">${esc(v.simple)}</p>`;
    if (v.diseases?.length) html += `<h3 class="dis">Common problems</h3>${list(v.diseases)}`;
    if (v.care?.length) html += `<h3 class="care">How to take care</h3>${list(v.care)}`;
    if (v.food?.length) html += `<h3 class="food">Good food</h3>${list(v.food)}`;
    if (v.sources?.length) html += `<p class="src">Sources: ${v.sources.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`).join(' · ')}</p>`;
  } else {
    html += `<p class="note">Health facts for this part are not added yet.</p>`;
  }
  $('infoHealth').innerHTML = html;

  const d = look(DESC);
  $('infoDesc').innerHTML = d
    ? `<h3>About ${esc(d.key)}</h3><p class="desc">${esc(d.value)}</p><p class="src">Text from Wikipedia via Z-Anatomy (CC BY-SA)</p>`
    : '';
  const wikiName = d ? d.key : p[0];
  $('wikiLink').href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(wikiName.replace(/ /g, '_'));
  box.hidden = false;
  box.scrollTop = 0;
}

// ---------- Picking (tap vs drag) ----------
const ray = new THREE.Raycaster();
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
  select(pickAt(e.clientX, e.clientY));
});
function pickAt(x, y) {
  const r = canvas.getBoundingClientRect();
  const e = { clientX: x, clientY: y };
  const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(m, camera);
  const targets = Object.values(layerRoots).filter((g) => g.visible);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const hits = ray.intersectObjects(targets, true).filter((h) => shown(h.object) && !(h.object.material.transparent && h.object.material.opacity < 0.5));
  if (!hits.length) return null;
  let o = hits[0].object;
  while (o && !o.userData.partId) o = o.parent;
  return o ? o.userData.partId : null;
}

// ---------- Search ----------
function fillNames() {
  const seen = new Set(), dl = $('names');
  dl.innerHTML = '';
  for (const id in PARTS) {
    if (isPrivate(id) && !showPrivate) continue;
    const n = displayName(id); if (seen.has(n)) continue; seen.add(n);
    const opt = document.createElement('option'); opt.value = n; dl.appendChild(opt);
  }
  for (const id in PARTS) for (const g of PARTS[id][3]) {
    if (isPrivate(id) && !showPrivate) continue;
    if (seen.has(g)) continue; seen.add(g);
    const opt = document.createElement('option'); opt.value = g; dl.appendChild(opt);
  }
}

function buildSearch() {
  fillNames();
  $('search').addEventListener('change', async (e) => {
    const q = e.target.value.trim().toLowerCase(); if (!q) return;
    const keys = Object.keys(PARTS).filter((k) => showPrivate || !isPrivate(k));
    let id = keys.find((k) => displayName(k).toLowerCase() === q) || keys.find((k) => PARTS[k][0].toLowerCase() === q);
    let group = null;
    if (!id) {
      id = keys.find((k) => PARTS[k][3].some((g) => g.toLowerCase() === q));
      if (id) group = PARTS[id][3].find((g) => g.toLowerCase() === q);
    }
    if (!id) id = keys.find((k) => displayName(k).toLowerCase().includes(q));
    if (!id) { alert('No part found with that name.'); return; }
    const members = group ? keys.filter((k) => PARTS[k][3].includes(group)) : [id];
    // Turn on the layers we need, and turn off outer layers that would block the view.
    const DEPTH = { regions: 0, muscles: 1, bones: 2, joints: 2, organs: 3, vessels: 3, nerves: 3, lymph: 3 };
    const need = new Set(members.map((k) => PARTS[k][2]));
    const deepest = Math.min(...[...need].map((L) => DEPTH[L]));
    for (const L of LAYERS) if (L.on && DEPTH[L.id] < deepest && !need.has(L.id)) await setLayer(L.id, false);
    for (const L of need) await setLayer(L, true);
    select(id, group);
    const bb = new THREE.Box3();
    for (const k of members) if (partObjects[k]) bb.expandByObject(partObjects[k]);
    focusBox(bb);
  });
}

// ---------- Buttons ----------
$('closeInfo').onclick = () => select(null);
$('hidePart').onclick = () => {
  const ids = groupSel.length ? groupSel : [selected];
  for (const id of ids) if (partObjects[id]) { partObjects[id].visible = false; hidden.add(id); }
  select(null);
};
$('showAll').onclick = () => {
  for (const id of hidden) partObjects[id].visible = showPrivate || !isPrivate(id);
  hidden.clear(); needsRender = true;
};
$('privateToggle').onchange = (e) => { showPrivate = e.target.checked; applyPrivate(); fillNames(); };
$('resetView').onclick = resetView;
$('xray').onchange = applyXray;

// ---------- Render loop ----------
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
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
let loadingCount = 0;
function showLoading(t) { loadingCount++; $('loading').textContent = t; $('loading').hidden = false; }
function hideLoading() { if (--loadingCount <= 0) { loadingCount = 0; $('loading').hidden = true; } }

// ---------- Start ----------
(async function start() {
  showLoading('Loading…');
  [PARTS, DESC, HEALTH] = await Promise.all([
    loadJSON('data/parts.json'), loadJSON('data/descriptions.json'), loadJSON('data/health.json'),
  ]);
  hideLoading();
  buildLayerUI();
  buildSearch();
  loop();
  for (const L of LAYERS) if (L.on) await ensureLayer(L.id);
  window.atlas = { pickAt, select, setLayer, focusOn, partObjects, PARTS, camera, controls, render: () => { renderer.render(scene, camera); } };
})();
