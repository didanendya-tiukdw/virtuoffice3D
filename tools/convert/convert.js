// FBX → GLB converter for the Unity QA_Office + "Office workers" packs.
//
//   ?set=props|characters   which job list to process
//   &mode=preview|export     preview renders a grid, export also writes GLB files
//   &only=Name1,Name2        restrict to some jobs
//
// Every model is: converted to MeshStandardMaterial, scaled to metres,
// re-pivoted (x/z centred, lowest point at y = 0) and its textures are
// downscaled before export.
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// [output name, source FBX basename, max texture size]
// Keep in sync with OFFICE_MODELS / NPC_MODELS in src/assets.js.
const PROPS = [
  // Room shell
  ['floor_6m', 'Floor_6m.fbx', 1024],
  ['wall_6m', 'Wall_6m.fbx', 1024],
  ['ceiling_6m', 'Ceiling_6m.fbx', 512],
  ['ceiling_light', 'CeilingLight.FBX', 256],
  // Wall / room decoration
  ['clock', 'Clock_01.fbx', 512],
  ['board', 'Board.fbx', 512],
  ['carpet', 'CarpetPath_01.fbx', 512],
  ['smoke_detector', 'SmokeDetector.fbx', 256],
  ['extinguisher', 'Extinguisher.FBX', 512],
  ['sign_extinguisher', 'SignExtinguisher.fbx', 256],
  ['sign_exit', 'SignExit.fbx', 256],
  // Furniture
  ['table_work', 'TableWork.FBX', 1024],
  ['chair_office', 'ChairOffice.FBX', 1024],
  ['file_cabinet', 'FileCabinet_01.fbx', 512],
  ['trash_can', 'TrashCan_01.fbx', 256],
  ['floor_lamp', 'Lamp02.FBX', 512],
  ['drinks_machine', 'DrinksMachine.fbx', 1024],
  // Desk props
  ['monitor_pc', 'Monitor_PC.fbx', 1024],
  ['keyboard_pc', 'Keyboard_PC.fbx', 1024],
  ['mouse_pc', 'Mouse_PC.fbx', 1024],
  ['printer', 'Printer.fbx', 512],
  ['folder', 'Folder.FBX', 512],
  ['bottle', 'BottleA.fbx', 512],
  ['smartphone', 'Smartphone.FBX', 256],
  ['plant_03', 'Plant03.fbx', 512],
  ['frame', 'Frame01.FBX', 512],
  ['picture', 'Picture_01.fbx', 512],
  ['vase', 'VaseDecorative.fbx', 256],
  ['box_big', 'BoxBig_A.fbx', 512],
  ['cup', 'Cup_full.fbx', 256]
];

// All 28 characters can be previewed (?set=characters); only the ones listed in
// NPC_MODELS are exported, e.g. ?set=characters&mode=export&only=man_5,woman_10
const CHARACTERS = [
  ...Array.from({ length: 13 }, (_, i) => [`man_${i + 1}`, `Man_${i + 1}.fbx`, 1024]),
  ...Array.from({ length: 15 }, (_, i) => [`woman_${i + 1}`, `Women_${i + 1}.fbx`, 1024])
];

const params = new URLSearchParams(location.search);
const set = params.get('set') ?? 'props';
const mode = params.get('mode') ?? 'preview';
const only = params.get('only')?.split(',').map(s => s.trim().toLowerCase());
let jobs = set === 'characters' ? CHARACTERS : PROPS;
if (only) jobs = jobs.filter(j => only.includes(j[0]) || only.includes(j[1].toLowerCase()));

const logEl = document.querySelector('#log');
const report = [];
function log(msg, cls = '') {
  const line = document.createElement('div');
  line.textContent = msg;
  if (cls) line.className = cls;
  logEl.appendChild(line);
  report.push(msg);
}
window.__report = report;

// ---------------------------------------------------------------------------
// Loading
const index = new Set(await (await fetch('/api/index')).json());
const missing = new Set();
const manager = new THREE.LoadingManager();
manager.setURLModifier(url => {
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;
  const base = decodeURIComponent(url.split(/[\\/]/).pop()).toLowerCase();
  if (!index.has(base)) missing.add(base);
  return `/api/file/${encodeURIComponent(base)}`;
});
manager.addHandler(/\.tga$/i, new TGALoader(manager));
const fbxLoader = new FBXLoader(manager);
const texLoader = new THREE.TextureLoader();
const tgaLoader = new TGALoader();
const rawTexCache = new Map();

function loadTexture(name) {
  if (!name || !index.has(name.toLowerCase())) return Promise.resolve(null);
  const key = name.toLowerCase();
  if (!rawTexCache.has(key)) {
    const loader = key.endsWith('.tga') ? tgaLoader : texLoader;
    rawTexCache.set(key, new Promise(resolve => loader.load(`/api/file/${encodeURIComponent(name)}`, t => { t.name = name; resolve(t); }, undefined, () => resolve(null))));
  }
  return rawTexCache.get(key);
}

// ---------------------------------------------------------------------------
// Texture downscaling → CanvasTexture (jpeg unless it really uses alpha)
const texCache = new Map();
const CUTOUT = /palm|leaf|leaves|plant|flower/i;
function rasterize(tex, max, { forceOpaque = false, allowAlpha = false } = {}) {
  if (!tex?.image) return null;
  const key = `${tex.uuid}:${max}`;
  if (texCache.has(key)) return texCache.get(key);
  const img = tex.image;
  const w = img.width, h = img.height;
  if (!w || !h) return null;
  let src = img;
  if (img.data) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const data = new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, img.data.byteLength);
    c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
    src = c;
  } else if (!(img instanceof HTMLImageElement || img instanceof HTMLCanvasElement || img instanceof ImageBitmap)) {
    return null;
  }
  const s = Math.min(1, max / Math.max(w, h));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(w * s));
  out.height = Math.max(1, Math.round(h * s));
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, out.width, out.height);

  // Unity textures usually keep smoothness in the alpha channel, so alpha is
  // only treated as a cut-out for foliage.
  let hasAlpha = false;
  if (!forceOpaque && allowAlpha) {
    const px = ctx.getImageData(0, 0, out.width, out.height).data;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 240) { hasAlpha = true; break; }
  }
  const t = new THREE.CanvasTexture(out);
  t.name = tex.name;
  t.flipY = tex.flipY;
  // Unity modules tile their textures (UVs beyond 0..1), so always repeat.
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = tex.colorSpace;
  t.userData.mimeType = hasAlpha ? 'image/png' : 'image/jpeg';
  t.userData.hasAlpha = hasAlpha;
  texCache.set(key, t);
  return t;
}

// ---------------------------------------------------------------------------
// Material conversion
// `u` is the matching Unity material (colour tint, transparency, cut-out,
// emission) read from the prefab; null when the model has no prefab.
const GLASS = /glass|window|transparent/i;
const unityColor = c => new THREE.Color().setRGB(Math.min(c[0], 1), Math.min(c[1], 1), Math.min(c[2], 1), THREE.SRGBColorSpace);

async function toStandard(m, max, u, outName) {
  const cutout = u ? u.alphaClip === 1 : CUTOUT.test(`${m.name} ${m.map?.name ?? ''}`);
  const srcMap = (u?.map && await loadTexture(u.map)) || m.map;
  const map = srcMap ? rasterize(srcMap, max, { allowAlpha: cutout }) : null;
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  const sm = new THREE.MeshStandardMaterial({
    name: u?.name || m.name,
    map,
    color: u?.color ? unityColor(u.color) : map ? 0xffffff : (m.color ?? new THREE.Color(0xcccccc)),
    roughness: .72,
    metalness: Math.min(u?.metallic ?? 0, .6),
    side: m.side
  });
  if (map?.userData.hasAlpha) { sm.alphaTest = u?.cutoff ?? .5; sm.side = THREE.DoubleSide; }
  const glass = u ? u.surface === 1 : (m.transparent || m.opacity < 1 || GLASS.test(m.name));
  if (glass) {
    sm.transparent = true;
    sm.opacity = THREE.MathUtils.clamp(u?.color?.[3] ?? m.opacity ?? .35, .22, .6);
    sm.roughness = .08;
    sm.depthWrite = false;
  }
  const e = u?.emission;
  const forceGlow = outName === 'ceiling_light';
  if ((e && e[0] + e[1] + e[2] > 0) || forceGlow) {
    const emap = await loadTexture(u?.emissionMap);
    sm.emissiveMap = emap ? rasterize(emap, Math.min(max, 256), { forceOpaque: true }) : null;
    if (sm.emissiveMap) sm.emissiveMap.colorSpace = THREE.SRGBColorSpace;
    sm.emissive = forceGlow ? new THREE.Color(0xffffff) : unityColor(e);
    sm.emissiveIntensity = forceGlow ? 1.4 : 1;
  }
  return sm;
}

/** Pick the Unity material for the i-th distinct FBX material. */
function matchUnity(unityMats, fbxMat, i, total) {
  if (!unityMats?.length) return null;
  const valid = unityMats.filter(Boolean);
  const byName = valid.find(u => u.name && u.name === fbxMat.name);
  if (byName) return byName;
  const distinct = [...new Map(valid.map(u => [JSON.stringify(u), u])).values()];
  if (distinct.length === 1) return distinct[0];
  if (distinct.length === total) return distinct[i];
  return unityMats[i] ?? null;
}

async function characterMaterial(m, modelName, max) {
  // Material is named after the character (Man_1 / Women_1); textures share that prefix.
  const prefix = (/^(man|women)_\d+/i.exec(m.name)?.[0]) ?? modelName.replace(/\.fbx$/i, '');
  const [base, normal, orm] = await Promise.all([
    loadTexture(`${prefix}_BaseColor.png`).then(t => t ?? loadTexture(`${prefix}_Color.png`)),
    loadTexture(`${prefix}_Normal.png`),
    loadTexture(`${prefix}_ORM.png`)
  ]);
  if (!base) missing.add(`${prefix}_BaseColor/_Color.png`);
  const sm = new THREE.MeshStandardMaterial({ name: m.name, roughness: 1, metalness: 1 });
  if (base) { sm.map = rasterize(base, max, { forceOpaque: true }); sm.map.colorSpace = THREE.SRGBColorSpace; sm.map.flipY = base.flipY; }
  if (normal) { sm.normalMap = rasterize(normal, max / 2, { forceOpaque: true }); sm.normalMap.colorSpace = THREE.NoColorSpace; }
  if (orm) {
    const t = rasterize(orm, max / 2, { forceOpaque: true });
    t.colorSpace = THREE.NoColorSpace;
    sm.roughnessMap = t;
    sm.metalnessMap = t;
  } else {
    sm.roughness = .8; sm.metalness = 0;
  }
  return sm;
}

// ---------------------------------------------------------------------------
async function convert([outName, file, max]) {
  missing.clear();
  // Textures load asynchronously after the FBX resolves: wait for the manager to go idle.
  const idle = new Promise(resolve => { manager.onLoad = resolve; });
  const root = await fbxLoader.loadAsync(`/api/file/${encodeURIComponent(file)}`);
  await idle;
  const unit = root.userData.unitScaleFactor ?? 1;

  const drop = [];
  root.traverse(o => { if (o.isLight || o.isCamera) drop.push(o); });
  drop.forEach(o => o.parent?.remove(o));

  const matCache = new Map();
  const unityMats = set === 'characters' ? null
    : await (await fetch(`/api/unity-mats?prefab=${encodeURIComponent(file.replace(/\.fbx$/i, ''))}`)).json();
  const fbxMats = [];
  root.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (!fbxMats.includes(m)) fbxMats.push(m); });
  let tris = 0, meshes = 0;
  const meshList = [];
  root.traverse(o => { if (o.isMesh) meshList.push(o); });
  for (const o of meshList) {
    meshes++;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    // Unused vertex attributes inflate the GLB.
    for (const attr of ['color', 'uv1', 'uv2', 'uv3']) g.deleteAttribute(attr);
    // FBXLoader emits non-indexed triangles; welding shrinks the GLB ~3-4x.
    o.geometry = mergeVertices(g, 1e-5);
    g.dispose();
    const convertOne = async m => {
      if (!matCache.has(m)) {
        matCache.set(m, set === 'characters' ? await characterMaterial(m, file, max)
          : await toStandard(m, max, matchUnity(unityMats, m, fbxMats.indexOf(m), fbxMats.length), outName));
      }
      return matCache.get(m);
    };
    o.material = Array.isArray(o.material) ? await Promise.all(o.material.map(convertOne)) : await convertOne(o.material);
    o.castShadow = true;
    o.receiveShadow = true;
  }

  root.scale.multiplyScalar(unit / 100);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  root.position.set(-c.x, -box.min.y, -c.z);

  // FBX import metadata (transformData etc.) is useless at runtime and bloats the GLB.
  root.traverse(o => { o.userData = {}; });

  const container = new THREE.Group();
  container.name = outName;
  container.add(root);
  container.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(container).getSize(new THREE.Vector3());

  // Report the front-most / top-most face of display-like props so the game can
  // overlay a swappable "screen" mesh exactly on it.
  if (['monitor_pc', 'smartphone'].includes(outName)) {
    const pts = [];
    const v = new THREE.Vector3();
    container.traverse(o => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
    });
    const axis = outName === 'smartphone' ? 'y' : 'z';
    const minY = outName === 'smartphone' ? -Infinity : size.y * .3;
    const cand = pts.filter(p => p.y > minY);
    const top = Math.max(...cand.map(p => p[axis]));
    const face = new THREE.Box3().setFromPoints(cand.filter(p => p[axis] > top - .012));
    log(`  ${outName} face (${axis}max): min ${face.min.toArray().map(n => n.toFixed(3))} max ${face.max.toArray().map(n => n.toFixed(3))}`);
  }
  const unityNote =unityMats ? `  unity:${unityMats.length}` : (set === 'characters' ? '' : '  (no prefab)');
  const miss = missing.size ? `  MISSING: ${[...missing].join(', ')}` : '';
  log(`${outName.padEnd(18)} ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} m  ${meshes} mesh  ${Math.round(tris)} tri  unit=${unit}${unityNote}${miss}`, miss ? 'err' : '');
  return container;
}

async function exportGlb(obj, name) {
  const exporter = new GLTFExporter();
  const buf = await exporter.parseAsync(obj, { binary: true, onlyVisible: true });
  const res = await fetch(`/api/save?name=${encodeURIComponent(name)}`, { method: 'POST', body: buf });
  const j = await res.json();
  return j.bytes;
}

// ---------------------------------------------------------------------------
// Preview scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8d9aa9);
scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x3f4652, 2.4));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(4, 8, 6);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .05, 300);
const controls = new OrbitControls(camera, renderer.domElement);
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
window.__view = { scene, camera, controls, THREE };

const cols = Math.ceil(Math.sqrt(jobs.length));
const spacing = set === 'characters' ? 1.1 : 3.2;
let totalBytes = 0;
const placed = [];
for (const [i, job] of jobs.entries()) {
  try {
    const obj = await convert(job);
    if (mode === 'export') {
      const bytes = await exportGlb(obj, `${set === 'characters' ? 'npc' : 'office'}/${job[0]}.glb`);
      totalBytes += bytes;
      log(`  → saved ${(bytes / 1024).toFixed(0)} KB`, 'ok');
    }
    obj.position.set((i % cols) * spacing, 0, Math.floor(i / cols) * spacing);
    scene.add(obj);
    placed.push(obj);
  } catch (err) {
    log(`${job[0]}: FAILED ${err.message}`, 'err');
    console.error(err);
  }
}
const all = new THREE.Box3();
placed.forEach(o => all.expandByObject(o));
const ctr = all.getCenter(new THREE.Vector3());
const sz = all.getSize(new THREE.Vector3());
controls.target.copy(ctr);
camera.position.set(ctr.x, ctr.y + sz.length() * .45, ctr.z + sz.length() * .75);
// Debug helper for screenshots: __focus(['table_work', 'chair_office'])
window.__focus = (names, k = 1) => {
  const b = new THREE.Box3();
  placed.filter(o => names.includes(o.name)).forEach(o => b.expandByObject(o));
  const c = b.getCenter(new THREE.Vector3());
  const s = Math.max(b.getSize(new THREE.Vector3()).length(), .4) * k;
  controls.target.copy(c);
  camera.position.set(c.x + s * .3, c.y + s * .45, c.z + s * .9);
  logEl.style.display = 'none';
};
if (mode === 'export') log(`TOTAL ${(totalBytes / 1024 / 1024).toFixed(2)} MB`, 'ok');
log('DONE');
window.__done = true;
