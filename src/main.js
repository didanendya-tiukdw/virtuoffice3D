import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { levels } from './levels/index.js';
import { mountTitleScreen } from './title-screen.js';
import { audio } from './audio.js';
import { preloadAssets, spawnModel, fitModel, uniqueMaterials, NPC_MODELS } from './assets.js';
import picoControllerImageUrl from '../img/pico4controller.png';

// =============================================================================
// VIRTUOFFICE CORE ENGINE
// -----------------------------------------------------------------------------
// IMPORTANT: task-specific code does NOT live here.
// Each task is implemented in src/levels/level01.js ... level12.js.
// This file only provides shared FPS/WebXR infrastructure and sequential routing.
// =============================================================================

// 3D models (Unity QA Office + Office workers packs, converted to GLB) start
// loading immediately so they are usually ready before the player has typed
// their name. Every helper falls back to procedural geometry if one is missing.
const assetsReady = preloadAssets();

// -----------------------------------------------------------------------------
// Core Three.js scene
// -----------------------------------------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8d9aa9);
scene.fog = new THREE.Fog(0x8d9aa9, 14, 32);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 80);
const player = new THREE.Group();
player.position.set(0, 1.55, 4.5);
player.add(camera);
scene.add(player);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.querySelector('#app').appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xe8f1ff, 0x3f4652, 2.45);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.15);
sun.position.set(7, 12, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -10;
sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10;
sun.shadow.camera.bottom = -10;
scene.add(sun);

// -----------------------------------------------------------------------------
// UI + desktop controls
// -----------------------------------------------------------------------------
const controls = new PointerLockControls(camera, renderer.domElement);
const startBtn = document.querySelector('#startBtn');
const questTitle = document.querySelector('#questTitle');
const questText = document.querySelector('#questText');
const questCategory = document.querySelector('#questCategory');
const progressEl = document.querySelector('#progress');
const levelBadge = document.querySelector('#levelBadge');
const messageEl = document.querySelector('#message');
const resultPanel = document.querySelector('#resultPanel');
const levelTransition = document.querySelector('#levelTransition');
const transitionTitle = document.querySelector('#transitionTitle');
const transitionScore = document.querySelector('#transitionScore');
const transitionNext = document.querySelector('#transitionNext');
const playerLabel = document.querySelector('#playerLabel');
const resultPlayerName = document.querySelector('#resultPlayerName');
const postGameMenu = document.querySelector('#postGameMenu');
const playAgainBtn = document.querySelector('#playAgainBtn');
const exitGameBtn = document.querySelector('#exitGameBtn');
const audioBtn = document.querySelector('#audioBtn');

startBtn.addEventListener('click', async () => {
  await audio.unlock();
  audio.playSfx('ui_click');
  controls.lock();
});
controls.addEventListener('lock', () => { startBtn.style.display = 'none'; });
controls.addEventListener('unlock', () => {
  if (!renderer.xr.isPresenting && resultPanel.hidden && !transitioning) startBtn.style.display = 'block';
});

function updateAudioButton() {
  const muted = audio.isMuted();
  audioBtn.textContent = muted ? '🔇 AUDIO OFF' : '🔊 AUDIO ON';
  audioBtn.setAttribute('aria-pressed', String(muted));
}

audioBtn.addEventListener('click', async () => {
  await audio.unlock();
  const muted = audio.toggleMuted();
  if (!muted) {
    audio.playSfx('ui_click');
  }
  updateAudioButton();
});
updateAudioButton();

const vrButton = VRButton.createButton(renderer);
vrButton.style.position = 'fixed';
vrButton.style.right = '20px';
vrButton.style.bottom = '62px';
vrButton.style.zIndex = '20';
vrButton.style.pointerEvents = 'auto';
document.body.appendChild(vrButton);
renderer.xr.addEventListener('sessionstart', () => {
  document.body.classList.add('vr-mode');
  // local-floor already supplies the headset eye height; do not add desktop eye height again.
  player.position.y = 0;
  showVrHelp();
  audio.stopBgm();
  audio.playSfx('ui_click');
});
renderer.xr.addEventListener('sessionend', () => {
  document.body.classList.remove('vr-mode');
  player.position.y = 1.55;
  if (xrToast) xrToast.visible = false;
  hideVrResults();
  hideVrHelp();
});

let messageTimer = null;
let xrToast = null;
function toast(msg, ms = 1700) {
  clearTimeout(messageTimer);
  messageEl.textContent = msg;
  messageEl.classList.add('show');
  if (xrToast) {
    if (xrToast.material.map) xrToast.material.map.dispose();
    xrToast.material.dispose();
    xrToast.material = labelSprite(msg, '#ffffff', 'rgba(5,10,22,.94)', .42).material;
    xrToast.visible = renderer.xr.isPresenting;
  }
  messageTimer = setTimeout(() => {
    messageEl.classList.remove('show');
    if (xrToast) xrToast.visible = false;
    messageTimer = null;
  }, ms);
}

// -----------------------------------------------------------------------------
// Shared materials and scene helpers
// -----------------------------------------------------------------------------
const MAT = {
  wall: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: .9 }),
  wallDark: new THREE.MeshStandardMaterial({ color: 0x2e394b, roughness: .9 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x7f8b98, roughness: .95 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8b6849, roughness: .75 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x46515e, roughness: .35, metalness: .55 }),
  black: new THREE.MeshStandardMaterial({ color: 0x151b25, roughness: .5 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x07101d, emissive: 0x07101d, emissiveIntensity: .25 }),
  screenOn: new THREE.MeshStandardMaterial({ color: 0x17384d, emissive: 0x2b8a8a, emissiveIntensity: 1.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x93c5d8, roughness: .15, transparent: true, opacity: .36 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xfaf7ed, roughness: .9 }),
  box: new THREE.MeshStandardMaterial({ color: 0xb58a5a, roughness: .9 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc2603d }),
  teal: new THREE.MeshStandardMaterial({ color: 0x2b8a8a }),
  purple: new THREE.MeshStandardMaterial({ color: 0x9b4a8f }),
  green: new THREE.MeshStandardMaterial({ color: 0x4c8b4a }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc79a2e }),
  blue: new THREE.MeshStandardMaterial({ color: 0x3e63a8 })
};

const catColors = {
  Realistic: '#c2603d',
  Investigative: '#2b8a8a',
  Artistic: '#9b4a8f',
  Social: '#4c8b4a',
  Enterprising: '#c79a2e',
  Conventional: '#3e63a8'
};
const catHex = {
  Realistic: 0xc2603d,
  Investigative: 0x2b8a8a,
  Artistic: 0x9b4a8f,
  Social: 0x4c8b4a,
  Enterprising: 0xc79a2e,
  Conventional: 0x3e63a8
};

let levelRoot = new THREE.Group();
scene.add(levelRoot);
let interactables = [];
let colliders = [];
let levelAnimations = [];

function box(w, h, d, mat, x, y, z, cast = true, parent = levelRoot) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function cylinder(r, h, mat, x, y, z, parent = levelRoot) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCollider(object, padding = .08) {
  object.userData.colliderPadding = padding;
  colliders.push(object);
  return object;
}

function colliderBox(w, h, d, x, y, z, rot = 0, parent = levelRoot, padding = .05) {
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  proxy.position.set(x, y, z);
  proxy.rotation.y = rot;
  proxy.visible = false;
  parent.add(proxy);
  addCollider(proxy, padding);
  return proxy;
}

function registerAnimation(fn) {
  levelAnimations.push(fn);
  return fn;
}

function labelSprite(text, color = '#f4fffd', bg = 'rgba(12,55,64,.92)', scale = .72) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(8, 8, 496, 112, 18);
    ctx.fill();
  } else {
    ctx.fillRect(8, 8, 496, 112);
  }
  ctx.fillStyle = color;
  const fontSize = Math.min(34, Math.max(14, Math.floor(460 / Math.max(text.length * .55, 1))));
  ctx.font = `700 ${fontSize}px Inter, Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(3.8 * scale, .95 * scale, 1);
  return sp;
}

function attachLabel(object, text, y = 1.3, color = '#ffffff') {
  const s = labelSprite(text, color);
  s.position.set(0, y, 0);
  object.add(s);
  return s;
}

function makeInteractable(object, id, prompt, onInteract) {
  object.userData.interactable = { id, prompt, onInteract };
  interactables.push(object);
  return object;
}

function desk(x, z, rot = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  levelRoot.add(g);

  // QA Office work table, stretched to the game's oversized desk footprint so
  // the desk-top height (.86) used by placeOnDesk() stays the same.
  const model = fitModel('table_work', { x: 2.7, y: .86, z: 1.25 }, { uniform: false });
  if (model) {
    g.add(model);
    g.userData.collisionProxy = colliderBox(2.78, 1.08, 1.33, 0, .54, 0, 0, g, .02);
    return g;
  }

  // Desktop with a slightly thicker front lip so it reads as furniture, not a box.
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.7, .14, 1.25), MAT.wood);
  top.position.y = .79;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x6f4f35, roughness: .78 });
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(2.72, .12, .08), edgeMat);
  frontLip.position.set(0, .72, .585);
  frontLip.castShadow = true;
  g.add(frontLip);

  // Two rectangular side frames make the silhouette distinct from other objects.
  for (const sx of [-1.1, 1.1]) {
    const frame = new THREE.Group();
    frame.position.x = sx;
    for (const sz of [-.43, .43]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(.09, .72, .09), MAT.metal);
      leg.position.set(0, .36, sz);
      leg.castShadow = true;
      frame.add(leg);
    }
    const foot = new THREE.Mesh(new THREE.BoxGeometry(.12, .08, 1.0), MAT.metal);
    foot.position.y = .04;
    frame.add(foot);
    g.add(frame);
  }

  // Modesty panel + small drawer block add visual depth.
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.62, .42, .055), new THREE.MeshStandardMaterial({ color: 0x73553d, roughness: .85 }));
  panel.position.set(0, .48, -.48);
  panel.castShadow = true;
  g.add(panel);

  const drawer = new THREE.Mesh(new THREE.BoxGeometry(.52, .48, .72), new THREE.MeshStandardMaterial({ color: 0x65707c, roughness: .68 }));
  drawer.position.set(.82, .48, -.05);
  drawer.castShadow = true;
  g.add(drawer);
  for (let i = 0; i < 2; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(.44, .018, .012), MAT.black);
    line.position.set(.82, .56 - i * .17, .318);
    g.add(line);
  }

  // Collision proxy covers only the physical desk footprint. It is independent
  // from labels/monitors added later, so the collider no longer becomes oversized.
  g.userData.collisionProxy = colliderBox(2.78, 1.08, 1.33, 0, .54, 0, 0, g, .02);
  return g;
}

function placeOnDesk(object, deskGroup, localX = 0, localZ = 0, lift = .015, rotateWithDesk = false) {
  // Desk top surface is at y = .86 in desk-local coordinates.
  // This helper prevents task objects from floating or clipping into the table.
  const offset = new THREE.Vector3(localX, .86 + lift, localZ);
  offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), deskGroup.rotation.y);
  object.position.copy(deskGroup.position).add(offset);
  if (rotateWithDesk) object.rotation.y = deskGroup.rotation.y;
  object.userData.placedOnDesk = true;
  return object;
}

function monitor(parent, x = 0, z = 0, { peripherals = true } = {}) {
  const g = new THREE.Group();
  g.position.set(x, .84, z);
  parent.add(g);

  // QA Office monitor + keyboard + mouse. Levels swap the returned screen's
  // material, so the display is a separate plane laid over the model's panel
  // (measured by tools/convert: x ±.266, y .179–.530, front at z .035).
  const model = fitModel('monitor_pc', { x: .9 });
  if (model) {
    const k = model.scale.x;
    model.position.y = .02;
    g.add(model);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(.5 * k, .32 * k), MAT.screen);
    screen.position.set(0, .02 + .3545 * k, .036 * k + .004);
    g.add(screen);
    const keyboard = peripherals && fitModel('keyboard_pc', { x: .35 * k });
    if (keyboard) {
      keyboard.position.set(0, .02, .36);
      g.add(keyboard);
    }
    const mouse = peripherals && fitModel('mouse_pc', { z: .11 * k });
    if (mouse) {
      mouse.position.set(.48, .02, .38);
      g.add(mouse);
    }
    return screen;
  }

  const screen = new THREE.Mesh(new THREE.BoxGeometry(1.05, .68, .08), MAT.screen);
  screen.position.y = .38;
  screen.castShadow = true;
  g.add(screen);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(.08, .28, .08), MAT.metal);
  stem.position.y = .05;
  g.add(stem);
  const base = new THREE.Mesh(new THREE.BoxGeometry(.5, .05, .26), MAT.metal);
  base.position.y = -.08;
  g.add(base);
  return screen;
}

// Which "Office workers" character plays which named NPC. Unknown names get a
// stable pick from the list, or pass options.model to choose explicitly.
const NPC_LOOKS = {
  'Pak Saka': 'man_5',
  Raka: 'man_8',
  Mira: 'woman_10',
  Senior: 'man_12',
  Junior: 'woman_13',
  Dimas: 'man_9'
};

function npcModelFor(name, options) {
  if (options.model) return options.model;
  if (NPC_LOOKS[name]) return NPC_LOOKS[name];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return NPC_MODELS[h % NPC_MODELS.length];
}

// The Office workers characters are rigged but ship without animations, so
// the idle/walk motion is posed on the bones in code. Each rotation is given
// in character space (x = sideways, y = up, z = forward) and converted to the
// bone's own space, so it works regardless of how the rig's axes are oriented.
function buildBoneRig(body) {
  body.updateMatrixWorld(true);
  const bodyQ = body.getWorldQuaternion(new THREE.Quaternion());
  const bodyInv = bodyQ.clone().invert();
  const bones = {};
  body.traverse(o => { if (o.isBone) bones[o.name] = o; });

  // The men use Mixamo-style bone names, the women Unity-humanoid names.
  const BONE_ALIASES = {
    Hips: ['Hips'], Spine: ['Spine'], Spine1: ['Spine1', 'Chest'], Neck: ['Neck'], Head: ['Head'],
    LeftArm: ['LeftArm', 'Left_UpperArm'], RightArm: ['RightArm', 'Right_UpperArm'],
    LeftForeArm: ['LeftForeArm', 'Left_LowerArm'], RightForeArm: ['RightForeArm', 'Right_LowerArm'],
    LeftHand: ['LeftHand', 'Left_Hand'], RightHand: ['RightHand', 'Right_Hand'],
    LeftUpLeg: ['LeftUpLeg', 'Left_UpperLeg'], RightUpLeg: ['RightUpLeg', 'Right_UpperLeg'],
    LeftLeg: ['LeftLeg', 'Left_LowerLeg'], RightLeg: ['RightLeg', 'Right_LowerLeg']
  };
  for (const [canonical, names] of Object.entries(BONE_ALIASES)) {
    const found = names.map(n => bones[n]).find(Boolean);
    if (found) bones[canonical] = found;
  }

  const joints = {};
  for (const name of ['Hips', 'Spine', 'Spine1', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm',
    'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) {
    const bone = bones[name];
    if (!bone) continue;
    const rel = bodyInv.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    joints[name] = { bone, rest: bone.quaternion.clone(), rel, relInv: rel.clone().invert() };
  }
  if (!joints.LeftArm || !joints.RightArm || !joints.LeftUpLeg || !joints.RightUpLeg) return null;

  // The rig is in an A-pose: work out how far each arm must swing about the
  // forward axis to hang down along the body (slightly away from the hips).
  const local = new THREE.Vector3();
  const armDrop = {};
  for (const side of ['Left', 'Right']) {
    const arm = bones[`${side}Arm`];
    const hand = bones[`${side}Hand`] ?? bones[`${side}ForeArm`];
    const a = body.worldToLocal(arm.getWorldPosition(new THREE.Vector3()));
    const b = body.worldToLocal(hand.getWorldPosition(local));
    const v = b.sub(a);
    const current = Math.atan2(v.y, v.x);
    const target = -Math.PI / 2 + Math.sign(v.x) * .13;
    armDrop[side] = THREE.MathUtils.euclideanModulo(target - current + Math.PI, Math.PI * 2) - Math.PI;
  }

  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  // Character-space rotation R about the joint: local delta = rel⁻¹ · R · rel.
  const pose = (name, rx = 0, ry = 0, rz = 0) => {
    const j = joints[name];
    if (!j) return;
    qa.setFromAxisAngle(X, rx);
    qb.setFromAxisAngle(Y, ry);
    qa.multiply(qb);
    qb.setFromAxisAngle(Z, rz);
    qa.multiply(qb);
    j.bone.quaternion.copy(j.rest).multiply(qb.copy(j.relInv).multiply(qa).multiply(j.rel));
  };

  const hipsBaseY = joints.Hips?.bone.position.y ?? 0;
  return {
    kind: 'bones',
    /**
     * @param walk  0..1 blend between idle and walking
     * @param cycle walk-cycle phase in radians
     * @param t     time in seconds (idle motion)
     * @param amp   idle intensity (boss NPCs are calmer)
     * @param seed  per-NPC phase offset
     */
    update(walk, cycle, t, amp, seed) {
      const s = Math.sin(cycle);
      const idle = 1 - walk;
      const breathe = Math.sin(t * 1.3 + seed) * .025 * idle;
      const sway = Math.sin(t * .75 + seed) * amp * idle;
      pose('LeftUpLeg', -s * .42 * walk);
      pose('RightUpLeg', s * .42 * walk);
      pose('LeftLeg', Math.max(0, s) * .65 * walk);
      pose('RightLeg', Math.max(0, -s) * .65 * walk);
      pose('LeftArm', s * .32 * walk + Math.sin(t * .7 + seed) * amp * 1.2 * idle, 0, armDrop.Left);
      pose('RightArm', -s * .32 * walk - Math.sin(t * .62 + seed) * amp * .9 * idle, 0, armDrop.Right);
      pose('LeftForeArm', -.22 - Math.max(0, s) * .25 * walk);
      pose('RightForeArm', -.22 - Math.max(0, -s) * .25 * walk);
      pose('Spine', breathe, Math.sin(cycle) * .06 * walk, sway * .6);
      pose('Spine1', -breathe * .6);
      pose('Head', 0, Math.sin(t * .48 + seed) * (amp > .04 ? .22 : .12) * idle);
      if (joints.Hips) joints.Hips.bone.position.y = hipsBaseY;
      body.position.y = Math.abs(Math.cos(cycle)) * .025 * walk;
    }
  };
}

function npc(name, x, z, color = 0x5b7aa2, rot = 0, options = {}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  levelRoot.add(g);

  const body = spawnModel(npcModelFor(name, options));
  const rig = body && buildBoneRig(body);
  if (body && rig) {
    body.traverse(o => {
      // Picking uses the collider proxy below: ray-testing a 14k-triangle
      // skinned mesh every frame would be far too slow for VR.
      if (o.isMesh) o.raycast = () => {};
    });
    g.add(body);
    rig.update(0, 0, 0, .05, 0);

    if (options.label !== false) {
      const badge = labelSprite(name, '#ffffff', 'rgba(24,34,52,.86)', .5);
      badge.position.set(0, 2.08, 0);
      g.add(badge);
    }
    colliderBox(.72, 1.82, .72, 0, .91, 0, 0, g, .04);
    g.userData.rig = rig;
    g.userData.npcName = name;
    return g;
  }

  const shirt = new THREE.MeshStandardMaterial({ color, roughness: .78 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x303b4a, roughness: .9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd5a67f, roughness: .92 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x202631, roughness: .9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: options.hairColor ?? 0x30231d, roughness: .92 });

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.29, .54, 4, 12), shirt);
  torso.position.y = 1.24;
  torso.scale.set(1.0, 1.0, .72);
  torso.castShadow = true;
  g.add(torso);

  // Head + simple hair cap
  const headPivot = new THREE.Group();
  headPivot.position.y = 1.91;
  g.add(headPivot);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.255, 20, 16), skin);
  head.castShadow = true;
  headPivot.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.262, 18, 12, 0, Math.PI * 2, 0, Math.PI * .48), hairMat);
  hair.position.y = .04;
  headPivot.add(hair);

  // Arms are pivoted from shoulders so idle/walk animation is readable.
  const arms = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * .36, 1.48, 0);
    g.add(pivot);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .42, 3, 8), shirt);
    upper.position.y = -.23;
    upper.castShadow = true;
    pivot.add(upper);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.085, 12, 9), skin);
    hand.position.y = -.5;
    pivot.add(hand);
    arms.push(pivot);
  }

  const legs = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * .15, .92, 0);
    g.add(pivot);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.095, .5, 3, 8), pants);
    leg.position.y = -.33;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(.18, .12, .31), shoeMat);
    shoe.position.set(0, -.67, .06);
    shoe.castShadow = true;
    pivot.add(shoe);
    legs.push(pivot);
  }

  const badge = labelSprite(name, '#ffffff', 'rgba(24,34,52,.86)', .5);
  badge.position.set(0, 2.43, 0);
  g.add(badge);

  // Keep the NPC body solid while allowing the name label to remain non-blocking.
  colliderBox(.72, 1.82, .72, 0, .91, 0, 0, g, .04);

  g.userData.rig = { torso, headPivot, arms, legs, baseY: g.position.y };
  g.userData.npcName = name;
  return g;
}

function setNpcBehavior(character, behavior = {}) {
  const type = behavior.type ?? 'idle';
  const speed = behavior.speed ?? .55;
  const rig = character.userData.rig;
  if (!rig) return character;

  const basePos = character.position.clone();
  const points = (behavior.points ?? []).map(p => new THREE.Vector3(p[0], basePos.y, p[1]));
  let targetIndex = 0;
  let phase = Math.random() * Math.PI * 2;

  if (rig.kind === 'bones') {
    const seed = phase;
    const amp = type === 'boss' ? .035 : .06;
    // One full stride cycle every ~.8 m keeps the feet roughly in step with the speed.
    const cycleRate = Math.PI * 2 * speed / .8;
    let cycle = 0;
    let walkBlend = 0;
    registerAnimation((dt, elapsed) => {
      let moving = false;
      if (type === 'patrol' && points.length >= 2) {
        const target = points[targetIndex];
        const dx = target.x - character.position.x;
        const dz = target.z - character.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < .12) {
          targetIndex = (targetIndex + 1) % points.length;
        } else {
          const step = Math.min(dist, speed * dt);
          character.position.x += dx / dist * step;
          character.position.z += dz / dist * step;
          // Turn smoothly toward the next waypoint instead of snapping.
          const want = Math.atan2(dx, dz);
          const diff = THREE.MathUtils.euclideanModulo(want - character.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
          character.rotation.y += diff * Math.min(1, dt * 6);
          moving = true;
        }
      }
      walkBlend += ((moving ? 1 : 0) - walkBlend) * Math.min(1, dt * 5);
      if (moving) cycle += dt * cycleRate;
      rig.update(walkBlend, cycle, elapsed, amp, seed);
    });
    return character;
  }

  registerAnimation((dt, elapsed) => {
    phase += dt;

    if (type === 'patrol' && points.length >= 2) {
      const target = points[targetIndex];
      const dx = target.x - character.position.x;
      const dz = target.z - character.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < .12) {
        targetIndex = (targetIndex + 1) % points.length;
      } else {
        const step = Math.min(dist, speed * dt);
        character.position.x += dx / dist * step;
        character.position.z += dz / dist * step;
        character.rotation.y = Math.atan2(dx, dz);
      }
      const walk = Math.sin(elapsed * 6.2) * .48;
      rig.arms[0].rotation.x = walk;
      rig.arms[1].rotation.x = -walk;
      rig.legs[0].rotation.x = -walk * .72;
      rig.legs[1].rotation.x = walk * .72;
      rig.torso.position.y = 1.24 + Math.abs(Math.sin(elapsed * 6.2)) * .018;
    } else {
      // Boss/idle NPCs remain essentially in place: only breathing, head glance,
      // and a small arm gesture. This prevents the supervisor from wandering.
      const amp = type === 'boss' ? .035 : .06;
      rig.torso.rotation.z = Math.sin(elapsed * .75 + phase) * amp;
      rig.headPivot.rotation.y = Math.sin(elapsed * .48 + phase) * (type === 'boss' ? .12 : .2);
      rig.arms[0].rotation.x = Math.sin(elapsed * .7 + phase) * amp * 2.2;
      rig.arms[1].rotation.x = -Math.sin(elapsed * .62 + phase) * amp * 1.6;
      rig.legs[0].rotation.x *= .86;
      rig.legs[1].rotation.x *= .86;
    }
  });
  return character;
}

function printer(x, z, color = false) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  levelRoot.add(g);

  // QA Office desktop printer. Levels place it with lift -.20 (the old
  // procedural body started .2 above its origin), so the model sits that high.
  const model = fitModel('printer', { x: .95 });
  if (model) {
    model.position.y = .2;
    g.add(model);
    if (color) {
      // CMY dots keep the colour printer recognisable next to the B/W one.
      [MAT.purple, MAT.teal, MAT.gold].forEach((mat, i) => {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), mat);
        dot.position.set(-.3 + i * .1, .2 + .62, .4);
        g.add(dot);
      });
    }
    return g;
  }

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, .58, .82), new THREE.MeshStandardMaterial({ color: 0x313a46, roughness: .58 }));
  body.position.y = .5;
  body.castShadow = true;
  g.add(body);

  const scanner = new THREE.Mesh(new THREE.BoxGeometry(1.04, .12, .72), new THREE.MeshStandardMaterial({ color: 0x596575, roughness: .5 }));
  scanner.position.set(0, .84, -.02);
  scanner.castShadow = true;
  g.add(scanner);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(.78, .016, .48), MAT.glass);
  glass.position.set(0, .91, -.03);
  g.add(glass);

  const slot = new THREE.Mesh(new THREE.BoxGeometry(.72, .08, .025), MAT.black);
  slot.position.set(0, .55, .421);
  g.add(slot);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(.76, .035, .44), MAT.paper);
  tray.position.set(0, .31, .58);
  tray.rotation.x = -.18;
  g.add(tray);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(.42, .14, .03), MAT.black);
  panel.position.set(.25, .72, .425);
  g.add(panel);
  const status = new THREE.Mesh(new THREE.CircleGeometry(.035, 14), color ? MAT.green : MAT.blue);
  status.position.set(.1, .72, .443);
  g.add(status);

  if (color) {
    [MAT.purple, MAT.teal, MAT.gold].forEach((mat, i) => {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(.038, 10, 8), mat);
      dot.position.set(-.17 + i * .11, .72, .45);
      g.add(dot);
    });
  }
  return g;
}

function fileFolder(name, x, y, z, accent = MAT.blue) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  levelRoot.add(g);

  // QA Office folder shape in the plain accent colour: its own texture is too
  // dark to tell REPORT (teal) apart from the other (blue) folders.
  const model = fitModel('folder', { x: .6, z: .86 }, { uniform: false });
  if (model) {
    uniqueMaterials(model).traverse(o => {
      if (!o.isMesh) return;
      o.material.map = null;
      o.material.color.copy(accent.color);
      o.material.roughness = .7;
    });
    model.position.y = -.02;
    g.add(model);
    return g;
  }
  const cover = new THREE.Mesh(new THREE.BoxGeometry(.72, .045, .92), accent);
  cover.castShadow = true;
  g.add(cover);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(.24, .055, .16), accent);
  tab.position.set(-.19, .025, -.48);
  g.add(tab);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(.64, .025, .8), MAT.paper);
  pages.position.y = .035;
  g.add(pages);
  return g;
}

function waterBottle(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  levelRoot.add(g);

  const model = fitModel('bottle', { y: .52 });
  if (model) {
    g.add(model);
    return g;
  }
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x8bd8f7, transparent: true, opacity: .62, roughness: .18 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.12, .145, .44, 20), waterMat);
  body.position.y = .22;
  body.castShadow = true;
  g.add(body);
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(.085, .12, .09, 20), waterMat);
  shoulder.position.y = .485;
  g.add(shoulder);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .07, 18), MAT.blue);
  cap.position.y = .565;
  g.add(cap);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(.147, .147, .1, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xf2f7fa, roughness: .8 }));
  band.position.y = .28;
  g.add(band);
  return g;
}

function smartphone(x, y, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  levelRoot.add(g);

  // children[0] = phone model, children[1] = screen (level 10 recolours it).
  const model = fitModel('smartphone', { z: .5 });
  if (model) {
    const k = model.scale.x;
    // Origin was the old phone's centre (placed with lift .035): drop to the desk.
    model.position.y = -.03;
    g.add(model);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(.072 * k, .148 * k),
      new THREE.MeshStandardMaterial({ color: 0x16263b, emissive: 0x14314b, emissiveIntensity: .55, roughness: .18 })
    );
    glass.rotation.x = -Math.PI / 2;
    glass.position.y = -.03 + .0065 * k + .002;
    g.add(glass);
    return g;
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(.36, .055, .68), MAT.black);
  frame.castShadow = true;
  g.add(frame);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(.31, .012, .58), new THREE.MeshStandardMaterial({ color: 0x16263b, emissive: 0x14314b, emissiveIntensity: .55, roughness: .18 }));
  glass.position.y = .034;
  g.add(glass);
  const speaker = new THREE.Mesh(new THREE.BoxGeometry(.09, .008, .012), MAT.metal);
  speaker.position.set(0, .043, -.255);
  g.add(speaker);
  return g;
}

function pottedPlant(x, y, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  levelRoot.add(g);

  // Potted palm (~.95 m at scale 1); the group's scale shrinks it for desks.
  const model = fitModel('plant_03', { y: .95 });
  if (model) {
    g.add(model);
    return g;
  }
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.18, .24, .3, 18), new THREE.MeshStandardMaterial({ color: 0xb36b48, roughness: .9 }));
  pot.position.y = .15;
  pot.castShadow = true;
  g.add(pot);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, .42, 10), MAT.green);
  stem.position.y = .48;
  g.add(stem);
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 8), MAT.green);
    const a = i / 5 * Math.PI * 2;
    leaf.scale.set(1.6, .55, .8);
    leaf.position.set(Math.cos(a) * .14, .54 + (i % 2) * .08, Math.sin(a) * .14);
    leaf.rotation.z = Math.cos(a) * .5;
    g.add(leaf);
  }
  return g;
}

function pictureFrame(x, y, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  levelRoot.add(g);

  // Desk photo frame; pivot stays at its centre (level 06 lifts it by .23).
  const model = fitModel('frame', { y: .42 });
  if (model) {
    model.position.y = -.21;
    g.add(model);
    return g;
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(.48, .42, .055), MAT.wood);
  frame.castShadow = true;
  g.add(frame);
  const art = new THREE.Mesh(new THREE.BoxGeometry(.38, .32, .012), new THREE.MeshStandardMaterial({ color: 0xd8bf82, roughness: .9 }));
  art.position.z = .035;
  g.add(art);
  const shape = new THREE.Mesh(new THREE.CircleGeometry(.09, 20), MAT.purple);
  shape.position.set(.08, .02, .044);
  g.add(shape);
  return g;
}

function figurine(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  levelRoot.add(g);

  const model = fitModel('vase', { y: .5 });
  if (model) {
    g.add(model);
    return g;
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.14, .17, .08, 16), MAT.metal);
  base.position.y = .04;
  g.add(base);
  const body = new THREE.Mesh(new THREE.ConeGeometry(.12, .3, 8), MAT.teal);
  body.position.y = .23;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), new THREE.MeshStandardMaterial({ color: 0xe4ba8f, roughness: .9 }));
  head.position.y = .43;
  g.add(head);
  return g;
}

function cardboardBox(x, y, z, size = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(size);
  levelRoot.add(g);

  const model = fitModel('box_big', { y: .58 });
  if (model) {
    model.position.y = -.29;
    g.add(model);
    return g;
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(.72, .58, .72), MAT.box);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xe5c89b, roughness: .88 });
  const tape = new THREE.Mesh(new THREE.BoxGeometry(.1, .588, .728), tapeMat);
  g.add(tape);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(.73, .012, .025), MAT.black);
  seam.position.set(0, .296, 0);
  g.add(seam);
  return g;
}

function cablePort(label, x, y, z, accent = MAT.teal, type = 'generic') {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  levelRoot.add(g);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.7, .68, .055), new THREE.MeshStandardMaterial({ color: 0x4c5664, roughness: .65 }));
  g.add(plate);
  const socket = new THREE.Mesh(new THREE.BoxGeometry(.34, .18, .04), MAT.black);
  socket.position.z = .045;
  g.add(socket);
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(.05, -.15, .08),
    new THREE.Vector3(.05, -.28, .24),
    new THREE.Vector3(type === 'hdmi' ? .16 : -.04, -.23, .5)
  ]);
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(cableCurve, 12, type === 'power' ? .045 : .027, 8, false),
    type === 'power' ? MAT.black : accent
  );
  g.add(cable);
  const connector = new THREE.Mesh(
    type === 'hdmi'
      ? new THREE.BoxGeometry(.18, .055, .25)
      : new THREE.BoxGeometry(.12, .08, .2),
    type === 'power' ? MAT.black : accent
  );
  connector.position.set(type === 'hdmi' ? .16 : -.04, -.23, .5);
  g.add(connector);
  attachLabel(g, label, .58);
  return g;
}

function actionConsole(label, x, y, z, mat = MAT.blue) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  levelRoot.add(g);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.34, .4, .22, 18), MAT.metal);
  base.position.y = .11;
  base.castShadow = true;
  g.add(base);
  const button = new THREE.Mesh(new THREE.CylinderGeometry(.23, .23, .11, 18), mat);
  button.position.y = .27;
  g.add(button);
  attachLabel(g, label, .72);
  return g;
}

function officeChair(x, y, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  levelRoot.add(g);

  const model = fitModel('chair_office', { y: 1.25 });
  if (model) {
    g.add(model);
    return g;
  }
  const fabric = new THREE.MeshStandardMaterial({ color: 0x394b61, roughness: .82 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.62, .12, .62), fabric);
  seat.position.y = .58;
  seat.castShadow = true;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(.58, .78, .11), fabric);
  back.position.set(0, .95, -.28);
  back.rotation.x = -.08;
  back.castShadow = true;
  g.add(back);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .07, .48, 12), MAT.metal);
  post.position.y = .3;
  g.add(post);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.42, .045, .055), MAT.metal);
    leg.position.set(Math.sin(a) * .16, .08, Math.cos(a) * .16);
    leg.rotation.y = a;
    g.add(leg);
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), MAT.black);
    wheel.position.set(Math.sin(a) * .36, .04, Math.cos(a) * .36);
    g.add(wheel);
  }
  return g;
}

function storageCabinet(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  levelRoot.add(g);

  const model = fitModel('file_cabinet', { y: 1.25 });
  if (model) {
    g.add(model);
    return g;
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(.72, 1.05, .5), new THREE.MeshStandardMaterial({ color: 0x697584, roughness: .72 }));
  body.position.y = .525;
  body.castShadow = true;
  g.add(body);
  for (let i = 0; i < 3; i++) {
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(.61, .26, .025), new THREE.MeshStandardMaterial({ color: 0x8893a0, roughness: .72 }));
    drawer.position.set(0, .27 + i * .3, .263);
    g.add(drawer);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(.16, .025, .035), MAT.metal);
    handle.position.set(0, .27 + i * .3, .29);
    g.add(handle);
  }
  return g;
}

function wasteBin(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  levelRoot.add(g);

  const model = fitModel('trash_can', { y: .52 });
  if (model) {
    g.add(model);
    return g;
  }
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(.24, .19, .52, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x46515e, roughness: .74, side: THREE.DoubleSide }));
  bin.position.y = .26;
  bin.castShadow = true;
  g.add(bin);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.24, .025, 8, 20), MAT.metal);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = .52;
  g.add(rim);
  return g;
}

function floorLamp(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  levelRoot.add(g);

  const model = fitModel('floor_lamp', { y: 1.6 });
  if (model) {
    g.add(model);
    return g;
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.24, .28, .08, 18), MAT.metal);
  base.position.y = .04;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, 1.28, 10), MAT.metal);
  pole.position.y = .7;
  g.add(pole);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(.3, .38, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xf0dfb2, emissive: 0x8d6b32, emissiveIntensity: .22, roughness: .82, side: THREE.DoubleSide }));
  shade.position.y = 1.43;
  shade.rotation.x = Math.PI;
  g.add(shade);
  return g;
}

function pantryArea(x = -3.35, z = -4.55) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  levelRoot.add(g);

  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: .82 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x4d5968, roughness: .58 });
  const tileMat = new THREE.MeshStandardMaterial({ color: 0xe8eef2, roughness: .88 });

  // Lower cabinet + countertop.
  box(3.2, .78, .72, cabinetMat, 0, .39, 0, true, g);
  box(3.34, .09, .82, counterMat, 0, .825, 0, true, g);
  colliderBox(3.25, .88, .82, 0, .44, 0, 0, g, .04);

  // Cabinet doors and handles.
  for (const dx of [-1.08, -.36, .36, 1.08]) {
    box(.62, .62, .035, tileMat, dx, .4, .378, false, g);
    box(.09, .025, .035, MAT.metal, dx + .18, .42, .402, false, g);
  }

  // Sink and faucet.
  const sink = new THREE.Mesh(new THREE.BoxGeometry(.72, .035, .42), MAT.black);
  sink.position.set(-.75, .88, .04);
  g.add(sink);
  const faucet = new THREE.Mesh(new THREE.TorusGeometry(.16, .025, 8, 18, Math.PI), MAT.metal);
  faucet.rotation.x = Math.PI / 2;
  faucet.rotation.z = Math.PI;
  faucet.position.set(-.75, 1.05, -.06);
  g.add(faucet);

  // Upper cabinets.
  for (const dx of [-.8, .8]) {
    box(1.42, .72, .34, cabinetMat, dx, 2.02, -.18, true, g);
    box(.025, .52, .025, MAT.metal, dx + (dx < 0 ? .18 : -.18), 2.02, .005, false, g);
  }

  // Mini refrigerator gives the pantry a distinct silhouette.
  const machine = fitModel('drinks_machine', { y: 1.55 });
  if (machine) {
    // QA Office drinks machine in place of the mini fridge.
    const size = new THREE.Box3().setFromObject(machine).getSize(new THREE.Vector3());
    machine.position.set(2.3, 0, .02);
    g.add(machine);
    colliderBox(size.x + .04, size.y, size.z + .04, 2.3, size.y / 2, .02, 0, g, .04);
  } else {
    box(.88, 1.35, .74, new THREE.MeshStandardMaterial({ color: 0xbfc7ce, roughness: .56, metalness: .15 }), 2.08, .675, .02, true, g);
    colliderBox(.92, 1.38, .78, 2.08, .69, .02, 0, g, .04);
    box(.03, .42, .035, MAT.metal, 2.42, .88, .405, false, g);
  }

  // Kettle + cups are decorative only.
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(.13, .18, .28, 16), MAT.metal);
  kettle.position.set(.5, 1.02, .02);
  g.add(kettle);
  const spout = new THREE.Mesh(new THREE.ConeGeometry(.065, .22, 12), MAT.metal);
  spout.rotation.z = -Math.PI / 2;
  spout.position.set(.68, 1.08, .02);
  g.add(spout);
  for (const dx of [.95, 1.2]) {
    const cupModel = fitModel('cup', { y: .16 });
    if (cupModel) {
      cupModel.position.set(dx, .87, .05);
      cupModel.rotation.y = dx * 2;
      g.add(cupModel);
      continue;
    }
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.08, .075, .18, 14), MAT.paper);
    cup.position.set(dx, .96, .05);
    g.add(cup);
  }

  const label = labelSprite('PANTRY', '#d8f3e1', 'rgba(8,14,28,.74)', .52);
  label.position.set(0, 2.78, -.1);
  g.add(label);

  return {
    group: g,
    counterY: .89,
    bottlePoint: new THREE.Vector3(x - .1, .88, z + .08)
  };
}

// Adds a fitted model to the level; `faceAngle` turns it (models face +z).
function wallModel(name, size, x, y, z, faceAngle = 0, opts) {
  const m = fitModel(name, size, opts);
  if (!m) return null;
  m.position.set(x, y, z);
  m.rotation.y = faceAngle;
  levelRoot.add(m);
  return m;
}

function decorateRoom(meta) {
  const accent = new THREE.MeshStandardMaterial({ color: catHex[meta.category], roughness: .72 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x5b493d, roughness: .88 });

  // Baseboard / chair-rail details around the room. These are purely visual.
  box(11.45, .08, .06, darkWood, 0, .18, -5.82, false);
  box(11.45, .08, .06, darkWood, 0, 1.15, -5.82, false);
  box(.06, .08, 11.45, darkWood, -5.82, .18, 0, false);
  box(.06, .08, 11.45, darkWood, 5.82, .18, 0, false);

  // Back-wall decoration: a notice board and a framed picture (QA Office),
  // each with a thin category-coloured backing.
  const board = wallModel('board', { x: 1.45 }, -4.25, 1.62, -5.84);
  const picture = wallModel('picture', { y: 1.0 }, 4.25, 1.65, -5.84);
  if (board && picture) {
    box(1.6, 1.22, .02, accent, -4.25, 2.17, -5.865, false);
    box(.98, 1.16, .02, accent, 4.25, 2.15, -5.865, false);
  } else {
    for (const x of [-4.25, 4.25]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.05, .055), MAT.wallDark);
      panel.position.set(x, 2.15, -5.78);
      levelRoot.add(panel);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(1.25, .75, .025), accent);
      inner.position.set(x, 2.15, -5.74);
      levelRoot.add(inner);
      for (let i = 0; i < 3; i++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(.78 - i * .12, .045, .025), MAT.paper);
        stripe.position.set(x, 2.38 - i * .2, -5.715);
        levelRoot.add(stripe);
      }
    }
  }

  // Wall clock, intentionally not interactable.
  if (!wallModel('clock', { y: .62 }, 5.86, 2.44, -3.4, -Math.PI / 2)) {
    const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .05, 32), MAT.paper);
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(5.72, 2.75, -3.4);
    levelRoot.add(clockFace);
    const hand1 = new THREE.Mesh(new THREE.BoxGeometry(.025, .18, .018), MAT.black);
    hand1.position.set(5.72, 2.82, -3.368);
    hand1.rotation.z = -.5;
    levelRoot.add(hand1);
    const hand2 = new THREE.Mesh(new THREE.BoxGeometry(.025, .13, .018), MAT.black);
    hand2.position.set(5.77, 2.73, -3.366);
    hand2.rotation.z = 1.0;
    levelRoot.add(hand2);
  }

  // Soft rug to break up the floor visually without adding collision.
  const rug = fitModel('carpet', { x: 4.6, z: 2.5 }, { uniform: false });
  if (rug) {
    rug.scale.y = 1;
    rug.position.set(0, .004, 1.65);
    levelRoot.add(rug);
  } else {
    const rugMat = new THREE.MeshStandardMaterial({ color: 0x697787, roughness: 1 });
    box(4.6, .018, 2.5, rugMat, 0, .012, 1.65, false);
  }

  // Safety fixtures make the room read as a real office (decorative only).
  wallModel('extinguisher', { y: .62 }, -5.76, .32, 4.6, Math.PI / 2);
  wallModel('sign_extinguisher', { y: .42 }, -5.85, 1.12, 4.6, Math.PI / 2);
  wallModel('sign_exit', { x: .55 }, 0, 3.12, 5.84, Math.PI);
  const detector = fitModel('smoke_detector', { x: .16 });
  if (detector) {
    const h = new THREE.Box3().setFromObject(detector).getSize(new THREE.Vector3()).y;
    detector.position.set(0, 3.7 - h, 1.5);
    levelRoot.add(detector);
  }

  // Ceiling beams only when there is no modelled ceiling above them.
  if (!levelRoot.userData.hasCeiling) {
    for (const z of [-3.6, 3.6]) {
      box(10.8, .08, .12, MAT.metal, 0, 3.4, z, false);
    }
  }
  box(.09, 2.7, .045, accent, -5.76, 1.72, 3.6, false);
  box(.09, 2.7, .045, accent, 5.76, 1.72, -3.6, false);
}

// Tiles a 6 m module across the 12 m room (2 × 2 or 2 per wall side).
function roomModules() {
  const floorTiles = [];
  for (const x of [-3, 3]) {
    for (const z of [-3, 3]) {
      const tile = spawnModel('floor_6m');
      if (!tile) return false;
      tile.position.set(x, .001, z);
      floorTiles.push(tile);
    }
  }
  const walls = [];
  const wallSides = [
    // [x, z, rotationY] for each 6 m wall segment, facing into the room.
    [-3, -5.88, 0], [3, -5.88, 0],
    [-3, 5.88, Math.PI], [3, 5.88, Math.PI],
    [-5.88, -3, Math.PI / 2], [-5.88, 3, Math.PI / 2],
    [5.88, -3, -Math.PI / 2], [5.88, 3, -Math.PI / 2]
  ];
  for (const [x, z, rot] of wallSides) {
    const wall = fitModel('wall_6m', { x: 6, y: 3.7 }, { uniform: false });
    if (!wall) return false;
    wall.position.set(x, 0, z);
    wall.rotation.y = rot;
    walls.push(wall);
  }
  for (const o of [...floorTiles, ...walls]) {
    o.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = false;
      m.material.side = THREE.DoubleSide;
    });
    levelRoot.add(o);
  }

  // Ceiling + recessed light panels. The ceiling must not cast shadows or it
  // would black out the directional light used for the room.
  for (const x of [-3, 3]) {
    for (const z of [-3, 3]) {
      const tile = spawnModel('ceiling_6m');
      if (!tile) break;
      tile.position.set(x, 3.7, z);
      tile.traverse(m => {
        if (!m.isMesh) return;
        m.castShadow = false;
        m.receiveShadow = false;
        m.material.side = THREE.DoubleSide;
        // Only the hemisphere's dark ground colour reaches a downward face:
        // a faint self-glow keeps the ceiling from reading as a black void.
        m.material.emissive.set(0xffffff);
        m.material.emissiveMap = m.material.map;
        m.material.emissiveIntensity = .45;
      });
      levelRoot.add(tile);
      levelRoot.userData.hasCeiling = true;
    }
  }
  for (const x of [-3.6, 0, 3.6]) {
    for (const z of [-3.6, 0, 3.6]) {
      const panel = fitModel('ceiling_light', { x: .9 });
      if (!panel) break;
      const h = new THREE.Box3().setFromObject(panel).getSize(new THREE.Vector3()).y;
      panel.position.set(x, 3.7 - h, z);
      panel.traverse(m => { if (m.isMesh) m.castShadow = false; });
      levelRoot.add(panel);
    }
  }
  return true;
}

function roomShell(meta) {
  const accent = new THREE.MeshStandardMaterial({ color: catHex[meta.category], roughness: .72 });
  const modelled = roomModules();

  // The box walls always act as colliders; with the modelled room they are
  // hidden and the QA Office wall/floor modules are what the player sees.
  const floor = box(12, .2, 12, MAT.floor, 0, -.1, 0, false);
  const walls = [
    box(12, 3.7, .24, MAT.wall, 0, 1.85, -6),
    box(12, 3.7, .24, MAT.wall, 0, 1.85, 6),
    box(.24, 3.7, 12, MAT.wall, -6, 1.85, 0),
    box(.24, 3.7, 12, MAT.wall, 6, 1.85, 0)
  ];
  walls.forEach(w => addCollider(w));
  if (modelled) {
    floor.visible = false;
    walls.forEach(w => { w.visible = false; });
  }
  box(8, .035, .5, accent, 0, .025, -5.55, false);

  if (!modelled) {
    for (const x of [-3, 0, 3]) {
      const lightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.5 });
      box(2.2, .05, .25, lightMat, x, 3.47, 0, false);
    }
  }

  decorateRoom(meta);

  if (meta.id !== 13) {
    const title = labelSprite(`LEVEL ${String(meta.id).padStart(2, '0')} · ${meta.category.toUpperCase()}`, catColors[meta.category], 'rgba(8,14,28,.88)', .92);
    title.position.set(0, 2.72, -5.42);
    levelRoot.add(title);
    const sub = labelSprite(meta.room, '#ffffff', 'rgba(8,14,28,.76)', .68);
    sub.position.set(0, 2.05, -5.4);
    levelRoot.add(sub);
  }
}

function clearLevel() {
  interactables = [];
  colliders = [];
  levelAnimations = [];
  scene.remove(levelRoot);
  levelRoot.traverse(obj => {
    // Model geometry is shared with the asset cache and reused by later levels.
    if (obj.geometry && !obj.userData.sharedAsset) obj.geometry.dispose();
    if (obj.isSprite && obj.material) {
      if (obj.material.map) obj.material.map.dispose();
      obj.material.dispose();
    }
  });
  levelRoot = new THREE.Group();
  scene.add(levelRoot);
}

// -----------------------------------------------------------------------------
// 3D title scene: a furnished office with the NPC cast, shown behind the
// (translucent) title page while the player types their name.
const titleScene = { active: false, time: 0 };
const titleLookAt = new THREE.Vector3(0, 1.05, -.7);

function buildTitleScene() {
  clearLevel();
  if (!roomModules()) {
    clearLevel();
    return false;
  }
  decorateRoom({ category: 'Investigative' });

  // Two facing workstations on the left.
  const backDesk = desk(-2.3, -2.2);
  monitor(backDesk);
  officeChair(-2.3, 0, -1.35, Math.PI);
  const frontDesk = desk(-2.3, 1.6, Math.PI);
  monitor(frontDesk);
  officeChair(-2.3, 0, .75, 0);
  placeOnDesk(pottedPlant(0, 0, 0, .55), frontDesk, .95, .1);

  // Printer station on the right.
  const sideDesk = desk(2.6, .2, -Math.PI / 2);
  placeOnDesk(printer(0, 0, true), sideDesk, -.55, 0, -.2, true);
  placeOnDesk(smartphone(0, 0, 0, .4), sideDesk, .7, .15, .035);

  pantryArea(2.4, -4.55);
  storageCabinet(-4.95, 0, -4.75);
  storageCabinet(-4.5, 0, -4.75);
  pottedPlant(-5.2, 0, -3.2, 1.25);
  pottedPlant(5.25, 0, 4.7, 1.15);
  floorLamp(-5.15, 0, 4.4);
  wasteBin(-.9, 0, -1.6);

  // The cast: chatting, idling and walking around the office. The front of
  // the room stays clear because the camera sweeps there.
  setNpcBehavior(npc('Pak Saka', -.3, -.6, 0, .2, { label: false }), { type: 'boss' });
  setNpcBehavior(npc('Senior', .35, -2.9, 0, Math.PI / 2, { label: false }), { type: 'idle' });
  setNpcBehavior(npc('Junior', 1.45, -2.9, 0, -Math.PI / 2, { label: false }), { type: 'idle' });
  setNpcBehavior(npc('Raka', 3.6, -3.5, 0, -2.6, { label: false }), { type: 'idle' });
  setNpcBehavior(npc('Mira', 1.0, 2.9, 0, Math.PI, { label: false }), {
    type: 'patrol', speed: .42, points: [[1.0, 2.9], [1.0, -1.7], [4.5, -1.7], [4.5, 2.9]]
  });
  setNpcBehavior(npc('Dimas', -4.6, -.3, 0, 0, { label: false }), {
    type: 'patrol', speed: .36, points: [[-4.6, -.3], [-4.6, 3.3]]
  });

  titleScene.active = true;
  titleScene.time = 0;
  return true;
}

// Slow side-to-side sweep across the front half of the room.
function updateTitleScene(dt) {
  titleScene.time += dt;
  const t = titleScene.time;
  const angle = Math.sin(t * .11) * .7;
  player.position.set(Math.sin(angle) * 4.7, 2.35 + Math.sin(t * .21) * .12, Math.cos(angle) * 4.7);
  camera.position.set(0, 0, 0);
  camera.lookAt(titleLookAt);
}

/** Mounts the title page and, once the models are loaded, the 3D office behind it. */
function openTitleScreen(onPlay) {
  const title = mountTitleScreen({ onPlay, onExit: safeExitGame });
  assetsReady.then(() => {
    if (gameStarted || !document.body.classList.contains('virtuoffice-title-active')) return;
    if (buildTitleScene()) title.show3DBackdrop();
  });
}

function resetPlayerForLevel() {
  player.position.set(0, renderer.xr.isPresenting ? 0 : 1.55, 4.6);
  if (!renderer.xr.isPresenting) camera.rotation.set(0, 0, 0);
}

// -----------------------------------------------------------------------------
// Sequential level router + behavior log
// -----------------------------------------------------------------------------
const scores = {
  Realistic: 0,
  Investigative: 0,
  Artistic: 0,
  Social: 0,
  Enterprising: 0,
  Conventional: 0
};
const behaviorLog = [];
let playerName = '';
let sessionStartedAt = Date.now();
let gameStarted = false;
let currentLevel = 0;
let levelStartedAt = performance.now();
let levelState = {};
let transitioning = false;

function currentModule() {
  return levels[currentLevel] ?? null;
}

function logEvent(type, detail = {}) {
  const mod = currentModule();
  const meta = mod?.meta;
  behaviorLog.push({
    timestamp: new Date().toISOString(),
    player_name: playerName,
    elapsed_ms: Date.now() - sessionStartedAt,
    level_index: meta?.id ?? Math.min(currentLevel + 1, levels.length),
    level_title: meta?.title ?? 'Epilog',
    category: meta?.category ?? 'Result',
    script: meta ? `src/levels/level${String(meta.id).padStart(2, '0')}.js` : '',
    type,
    ...detail
  });
}

function logError(outcome, targetId = '') {
  logEvent('task_error', { target_id: targetId, outcome });
  audio.playSfx('error');
}

function updateQuestUI() {
  const mod = currentModule();
  if (!mod) {
    levelBadge.textContent = 'EPILOG';
    questTitle.textContent = 'Hari kerja selesai';
    questText.textContent = renderer.xr.isPresenting
      ? 'Laporan RIASEC tersedia pada panel VR.'
      : 'Laporan RIASEC prototype tersedia.';
    questCategory.textContent = 'HASIL';
    questCategory.style.color = '#a78bfa';
    progressEl.textContent = `${levels.length} / ${levels.length} level selesai`;
    return;
  }
  const q = mod.meta;
  levelBadge.textContent = `LEVEL ${String(q.id).padStart(2, '0')} / ${levels.length}`;
  questTitle.textContent = q.title;
  questText.textContent = q.text;
  questCategory.textContent = q.category.toUpperCase();
  questCategory.style.color = catColors[q.category];
  progressEl.textContent = `Level ${q.id} / ${levels.length}`;
}

const xrTransition = labelSprite('LEVEL SELESAI', '#f4fffd', 'rgba(12,55,64,.96)', .55);
xrTransition.scale.set(1.9, .48, 1);
xrTransition.position.set(0, 0, -1.7);
xrTransition.visible = false;
camera.add(xrTransition);

const xrPrompt = labelSprite('[A] · INTERAKSI', '#c8fff6', 'rgba(12,55,64,.96)', .48);
xrPrompt.scale.set(2.25, .56, 1);
xrPrompt.position.set(0, -.28, -1.45);
xrPrompt.visible = false;
camera.add(xrPrompt);

xrToast = labelSprite('', '#ffffff', 'rgba(5,10,22,.94)', .42);
xrToast.scale.set(2.7, .5, 1);
xrToast.position.set(0, .34, -1.45);
xrToast.visible = false;
camera.add(xrToast);

const xrHelpPanel = new THREE.Group();
xrHelpPanel.visible = false;
xrHelpPanel.renderOrder = 100;
camera.add(xrHelpPanel);

const xrHelpBackground = new THREE.Mesh(
  new THREE.PlaneGeometry(4.25, 3.8),
  new THREE.MeshBasicMaterial({ color: 0x07101d, transparent: true, opacity: .97, depthTest: false })
);
xrHelpBackground.position.set(0, 0, -2.55);
xrHelpPanel.add(xrHelpBackground);

const controllerTexture = new THREE.TextureLoader().load(picoControllerImageUrl);
controllerTexture.colorSpace = THREE.SRGBColorSpace;
const controllerImage = new THREE.Mesh(
  new THREE.PlaneGeometry(3.6, 1.85),
  new THREE.MeshBasicMaterial({ map: controllerTexture, transparent: true, depthTest: false })
);
controllerImage.position.set(0, .22, -2.52);
xrHelpPanel.add(controllerImage);

const xrHelpTitle = labelSprite('PETUNJUK CONTROLLER PICO 4', '#ffffff', 'rgba(5,10,22,.98)', .48);
xrHelpTitle.scale.set(3.55, .5, 1);
xrHelpTitle.position.set(0, 1.22, -2.5);
xrHelpPanel.add(xrHelpTitle);

const xrHelpTextLine1 = labelSprite('Thumbstick: bergerak', '#ff3b30', 'rgba(5,10,22,1)', .34);
xrHelpTextLine1.scale.set(3.25, .28, 1);
xrHelpTextLine1.position.set(0, -.94, -2.5);
xrHelpPanel.add(xrHelpTextLine1);

const xrHelpTextLine2 = labelSprite('A: interaksi', '#ff3b30', 'rgba(5,10,22,1)', .34);
xrHelpTextLine2.scale.set(3.25, .28, 1);
xrHelpTextLine2.position.set(0, -1.18, -2.5);
xrHelpPanel.add(xrHelpTextLine2);

const xrHelpTextLine3 = labelSprite('Trigger / Grip: interaksi', '#ff3b30', 'rgba(5,10,22,1)', .34);
xrHelpTextLine3.scale.set(3.25, .28, 1);
xrHelpTextLine3.position.set(0, -1.42, -2.5);
xrHelpPanel.add(xrHelpTextLine3);

const xrHelpDismiss = labelSprite('[A] / Trigger untuk mulai', '#7ee0dc', 'rgba(5,10,22,.98)', .26);
xrHelpDismiss.scale.set(2.35, .28, 1);
xrHelpDismiss.position.set(0, -1.72, -2.5);
xrHelpPanel.add(xrHelpDismiss);

let xrHelpVisible = false;
function showVrHelp() {
  xrHelpVisible = true;
  xrHelpPanel.visible = true;
  xrPrompt.visible = false;
  if (xrToast) xrToast.visible = false;
}

function hideVrHelp() {
  xrHelpVisible = false;
  xrHelpPanel.visible = false;
}

function updateXrTransition(text, color = '#ffffff') {
  if (xrTransition.material.map) xrTransition.material.map.dispose();
  xrTransition.material.dispose();
  const replacement = labelSprite(text, color, 'rgba(5,10,22,.94)', .55);
  xrTransition.material = replacement.material;
}

const xrResultPanel = new THREE.Group();
xrResultPanel.visible = false;
xrResultPanel.renderOrder = 90;
camera.add(xrResultPanel);

const xrResultBackground = new THREE.Mesh(
  new THREE.PlaneGeometry(3.8, 3.05),
  new THREE.MeshBasicMaterial({ color: 0x0c2a33, transparent: true, opacity: .98, depthTest: false, side: THREE.DoubleSide })
);
xrResultBackground.position.set(0, 0, -2.55);
xrResultBackground.renderOrder = 90;
xrResultBackground.frustumCulled = false;
xrResultPanel.add(xrResultBackground);

const xrResultTitle = labelSprite('LAPORAN HASIL KARIER', '#9de8dd', 'rgba(12,42,51,0)', .42);
xrResultTitle.scale.set(3.2, .38, 1);
xrResultTitle.position.set(0, 1.12, -2.5);
xrResultTitle.renderOrder = 91;
xrResultTitle.frustumCulled = false;
xrResultPanel.add(xrResultTitle);

const xrResultSummary = labelSprite('HASIL RIASEC', '#ffffff', 'rgba(12,42,51,0)', .3);
xrResultSummary.scale.set(3.25, .28, 1);
xrResultSummary.position.set(0, .91, -2.5);
xrResultSummary.renderOrder = 91;
xrResultSummary.frustumCulled = false;
xrResultPanel.add(xrResultSummary);

const xrResultRadar = new THREE.Mesh(
  new THREE.PlaneGeometry(3.2, 2.44),
  new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, side: THREE.DoubleSide })
);
xrResultRadar.position.set(0, -.18, -2.5);
xrResultRadar.renderOrder = 91;
xrResultRadar.frustumCulled = false;
xrResultPanel.add(xrResultRadar);

const xrResultHint = labelSprite('Tekan trigger untuk kembali', '#c8fff6', 'rgba(12,42,51,0)', .28);
xrResultHint.scale.set(2.7, .28, 1);
xrResultHint.position.set(0, -1.19, -2.5);
xrResultHint.renderOrder = 91;
xrResultHint.frustumCulled = false;
xrResultPanel.add(xrResultHint);

function updateVrResultsPose() {
  if (!xrResultPanel.visible || !renderer.xr.isPresenting) return;
  xrResultPanel.position.set(0, 0, 0);
  xrResultPanel.quaternion.identity();
}

function showVrResults() {
  drawRadar();
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [dominant, score] = sorted[0];
  const summary = labelSprite(`${dominant} · ${score} poin`, catColors[dominant], 'rgba(12,42,51,0)', .3);
  summary.scale.copy(xrResultSummary.scale);
  summary.position.copy(xrResultSummary.position);
  summary.renderOrder = xrResultSummary.renderOrder;
  xrResultSummary.material.dispose();
  xrResultSummary.material = summary.material;
  const canvas = document.querySelector('#radar');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (xrResultRadar.material.map) xrResultRadar.material.map.dispose();
  xrResultRadar.material.map = texture;
  xrResultRadar.material.needsUpdate = true;

  // WebXR replaces the render camera with an ArrayCamera. Keep the report in
  // world space and copy that camera pose so it is visible in both eyes.
  xrResultPanel.visible = true;
  updateVrResultsPose();
}

function hideVrResults() {
  xrResultPanel.visible = false;
}

function createLevelContext() {
  return {
    THREE,
    MAT,
    state: levelState,
    levelRoot,
    box,
    cylinder,
    addCollider,
    colliderBox,
    registerAnimation,
    labelSprite,
    attachLabel,
    makeInteractable,
    desk,
    placeOnDesk,
    monitor,
    npc,
    setNpcBehavior,
    printer,
    fileFolder,
    waterBottle,
    smartphone,
    pottedPlant,
    pictureFrame,
    figurine,
    cardboardBox,
    cablePort,
    actionConsole,
    officeChair,
    storageCabinet,
    wasteBin,
    floorLamp,
    pantryArea,
    audio,
    sfx: name => audio.playSfx(name),
    scores,
    toast,
    logEvent,
    logError,
    completeLevel,
    returnToMainMenu,
    downloadBehaviorLog
  };
}

function loadLevel(index) {
  if (index < 0 || index >= levels.length) return;
  audio.stopBgm();
  clearLevel();
  currentLevel = index;
  levelState = {};
  resetPlayerForLevel();
  updateQuestUI();

  const mod = levels[index];
  roomShell(mod.meta);
  const ctx = createLevelContext();
  mod.build(ctx);

  levelStartedAt = performance.now();
  logEvent('level_enter', { room: mod.meta.room, script: `src/levels/level${String(mod.meta.id).padStart(2, '0')}.js` });
  toast(`${mod.meta.title} · ${mod.meta.room}`, 1250);
}

function completeLevel(bonus = 0, outcome = 'completed') {
  if (transitioning || currentLevel >= levels.length) return;
  transitioning = true;
  audio.playSfx('level_complete');

  const finishedIndex = currentLevel;
  const finishedModule = levels[finishedIndex];
  const q = finishedModule.meta;
  const elapsed = (performance.now() - levelStartedAt) / 1000;
  const speedBonus = Math.max(0, Math.round(20 - Math.min(20, elapsed / 3)));
  const delta = 50 + speedBonus + bonus;
  scores[q.category] += delta;
  logEvent('level_complete', {
    elapsed_seconds: Number(elapsed.toFixed(2)),
    score_delta: delta,
    outcome
  });

  transitionTitle.textContent = q.title;
  transitionScore.textContent = `+${delta} ${q.category}`;
  if (finishedIndex + 1 < levels.length) {
    transitionNext.textContent = `Berikutnya: ${levels[finishedIndex + 1].meta.title}`;
  } else {
    transitionNext.textContent = 'Menyiapkan laporan RIASEC...';
  }

  if (!renderer.xr.isPresenting) levelTransition.hidden = false;
  updateXrTransition(`${q.title} SELESAI`, catColors[q.category]);
  xrTransition.visible = renderer.xr.isPresenting;

  const nextIndex = finishedIndex + 1;
  const delay = renderer.xr.isPresenting ? 1500 : 1850;
  setTimeout(() => {
    xrTransition.visible = false;
    levelTransition.hidden = true;

    loadLevel(nextIndex);
    transitioning = false;
    if (!renderer.xr.isPresenting && !controls.isLocked) startBtn.style.display = 'block';
  }, delay);
}

// -----------------------------------------------------------------------------
// Interaction system
// -----------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
raycaster.far = 3.0;
const center = new THREE.Vector2(0, 0);
let currentTarget = null;
let activeVrTarget = null;
const proximityRange = 3.0;
const proximityBox = new THREE.Box3();
const proximityPoint = new THREE.Vector3();
const playerWorldPosition = new THREE.Vector3();
let lastVrInteractionAt = 0;

function getInteractableRoot(obj) {
  let n = obj;
  while (n) {
    if (n.userData?.interactable) return n;
    n = n.parent;
  }
  return null;
}

function nearestInteractable() {
  if (transitioning || !interactables.length) return null;
  player.getWorldPosition(playerWorldPosition);
  let nearest = null;
  let nearestDistanceSq = proximityRange * proximityRange;

  for (const object of interactables) {
    proximityBox.setFromObject(object);
    proximityPoint.copy(playerWorldPosition);
    proximityPoint.y = proximityBox.clampPoint(playerWorldPosition, proximityPoint).y;
    const dx = playerWorldPosition.x - proximityPoint.x;
    const dz = playerWorldPosition.z - proximityPoint.z;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq < nearestDistanceSq) {
      nearest = object;
      nearestDistanceSq = distanceSq;
    }
  }
  return nearest;
}

function updateVRProximity() {
  if (!renderer.xr.isPresenting || transitioning || xrHelpVisible) {
    activeVrTarget = null;
    xrPrompt.visible = false;
    return;
  }

  const target = nearestInteractable();
  activeVrTarget = target;
  if (!activeVrTarget) {
    xrPrompt.visible = false;
    return;
  }

  const prompt = activeVrTarget.userData.interactable.prompt;
  if (xrPrompt.userData.prompt !== prompt) {
    xrPrompt.userData.prompt = prompt;
    const replacement = labelSprite(`[A] · ${prompt}`, '#c8fff6', 'rgba(12,55,64,.96)', .48);
    replacement.scale.copy(xrPrompt.scale);
    replacement.position.copy(xrPrompt.position);
    xrPrompt.material.dispose();
    xrPrompt.material = replacement.material;
  }
  xrPrompt.visible = true;
}

function desktopTarget() {
  if (transitioning) return;
  raycaster.setFromCamera(center, camera);
  const hits = raycaster.intersectObjects(interactables, true);
  currentTarget = hits.length ? getInteractableRoot(hits[0].object) : null;
  if (currentTarget && hits[0].distance <= 3) {
    if (!messageTimer) {
      messageEl.textContent = `[E] ${currentTarget.userData.interactable.prompt}`;
      messageEl.classList.add('show');
    }
    return;
  }
  currentTarget = null;
  if (!messageTimer) messageEl.classList.remove('show');
}

function interact(target = currentTarget) {
  if (transitioning || !target?.userData?.interactable) return;
  const meta = target.userData.interactable;
  logEvent('interaction', { target_id: meta.id, prompt: meta.prompt });
  audio.playInteraction(meta.id);
  meta.onInteract();
}

// -----------------------------------------------------------------------------
// Desktop FPS movement
// -----------------------------------------------------------------------------
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyE') interact();
});
addEventListener('keyup', e => { keys[e.code] = false; });

const moveVec = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();

function canMove(next) {
  const radius = .31;
  if (next.x < -5.35 + radius || next.x > 5.35 - radius || next.z < -5.35 + radius || next.z > 5.35 - radius) return false;

  for (const c of colliders) {
    const box3 = new THREE.Box3().setFromObject(c);
    const pad = c.userData?.colliderPadding ?? .05;
    // 2D circle-vs-AABB test in XZ. This is more reliable for tables because
    // player eye height no longer decides whether a collision is detected.
    const closestX = THREE.MathUtils.clamp(next.x, box3.min.x - pad, box3.max.x + pad);
    const closestZ = THREE.MathUtils.clamp(next.z, box3.min.z - pad, box3.max.z + pad);
    const dx = next.x - closestX;
    const dz = next.z - closestZ;
    if ((dx * dx + dz * dz) < radius * radius) return false;
  }
  return true;
}

function updateDesktop(dt) {
  if (!controls.isLocked || renderer.xr.isPresenting || transitioning) return;
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  moveVec.set(0, 0, 0);
  if (keys.KeyW) moveVec.add(forward);
  if (keys.KeyS) moveVec.sub(forward);
  if (keys.KeyD) moveVec.add(right);
  if (keys.KeyA) moveVec.sub(right);

  if (moveVec.lengthSq() > 0) {
    moveVec.normalize().multiplyScalar((keys.ShiftLeft || keys.ShiftRight ? 5.8 : 3.8) * dt);
    const next = player.position.clone().add(moveVec);
    if (canMove(next)) player.position.copy(next);
  }
  desktopTarget();
}

// -----------------------------------------------------------------------------
// WebXR controllers + locomotion
// -----------------------------------------------------------------------------
// Pico 4 WebXR interaction support
// Pico controllers can expose trigger as select and grip as squeeze depending on runtime.
// We handle both so interaction is not tied to keyboard E.
function vrInteract(controller) {
  if (xrResultPanel.visible) {
    hideVrResults();
    const session = renderer.xr.getSession();
    if (session) session.end().finally(() => presentResults());
    return;
  }
  if (xrHelpVisible) {
    hideVrHelp();
    return;
  }
  if (transitioning || performance.now() - lastVrInteractionAt < 400) return;
  lastVrInteractionAt = performance.now();

  // Use the target shown by the prompt, just like desktop uses currentTarget.
  if (activeVrTarget) {
    interact(activeVrTarget);
    return;
  }

  const tempMatrix = new THREE.Matrix4().identity().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
  raycaster.far = 4;

  const hits = raycaster.intersectObjects(interactables, true);
  if (hits.length) {
    const root = getInteractableRoot(hits[0].object);
    if (root) {
      interact(root);
      return;
    }
  }

  toast('Arahkan controller ke objek lalu tekan trigger');
}

const vrControllers = [];
for (let i = 0; i < 2; i++) {
  const controller = renderer.xr.getController(i);
  controller.userData.handIndex = i;
  controller.userData.isVRController = true;
  controller.userData.buttonPressed = false;
  controller.userData.aPressed = false;
  // Keep controller rays in the same player space as the XR camera.
  player.add(controller);
  vrControllers.push(controller);

  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0x00ffcc })
  );
  line.name = 'interaction-ray';
  line.scale.z = 5;
  controller.add(line);

  controller.addEventListener('selectstart', () => {
    controller.userData.buttonPressed = true;
    vrInteract(controller);
  });
  controller.addEventListener('squeezestart', () => {
    controller.userData.buttonPressed = true;
    vrInteract(controller);
  });

  // Pico/OpenXR can expose primary button as select.
  // Keep input source for debugging and compatibility.
  controller.addEventListener('connected', (event) => {
    controller.userData.inputSource = event.data;
  });
}

function updateVRControllers(){
  if(!renderer.xr.isPresenting) return;
  for(const controller of vrControllers){
    controller.updateMatrixWorld(true);
    const gamepad = controller.userData.inputSource?.gamepad;
    const triggerOrGripPressed = Boolean(gamepad?.buttons?.[0]?.pressed || gamepad?.buttons?.[1]?.pressed);
    const aPressed = Boolean(gamepad?.buttons?.[4]?.pressed);
    if (aPressed && !controller.userData.aPressed) vrInteract(controller);
    if (triggerOrGripPressed && !controller.userData.buttonPressed) vrInteract(controller);
    controller.userData.aPressed = aPressed;
    controller.userData.buttonPressed = triggerOrGripPressed;
  }
}

function updateVR(dt) {
  if (!renderer.xr.isPresenting || transitioning) return;
  const session = renderer.xr.getSession();
  if (!session) return;

  const xrCam = renderer.xr.getCamera(camera);
  const dir = new THREE.Vector3();
  xrCam.getWorldDirection(dir);
  dir.y = 0;
  dir.normalize();
  const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  let x = 0;
  let y = 0;

  for (const source of session.inputSources) {
    if (!source.gamepad) continue;
    const a = source.gamepad.axes;
    if (a.length >= 4) {
      const ax = Math.abs(a[2]) > .12 ? a[2] : 0;
      const ay = Math.abs(a[3]) > .12 ? a[3] : 0;
      if (source.handedness === 'left' || (!x && !y)) {
        x += ax;
        y += ay;
      }
    }
  }

  if (x || y) {
    const mv = dir.clone().multiplyScalar(-y).add(side.multiplyScalar(x));
    if (mv.lengthSq() > 1) mv.normalize();
    mv.multiplyScalar(2.25 * dt);
    const next = player.position.clone().add(mv);
    if (canMove(next)) player.position.copy(next);
  }
}

// -----------------------------------------------------------------------------
// Results + CSV behavior log
// -----------------------------------------------------------------------------
function showResults() {
  if (renderer.xr.isPresenting) {
    presentResults(true);
    return;
  }
  presentResults();
}

function presentResults(inVr = false) {
  audio.startTitleBgm();
  audio.playSfx('result');
  resultPanel.hidden = inVr;
  postGameMenu.hidden = true;
  startBtn.style.display = 'none';
  if (!inVr) controls.unlock();
  drawRadar();
  if (inVr) showVrResults();
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [dom, score] = sorted[0];
  const rec = {
    Realistic: 'teknisi, engineer, operasi teknis',
    Investigative: 'data science, AI/research, analis',
    Artistic: 'desain, creative technology, content',
    Social: 'pendidikan, layanan, people development',
    Enterprising: 'product, business development, leadership',
    Conventional: 'administrasi, QA, operasi berbasis prosedur'
  }[dom];

  resultPlayerName.textContent = playerName || 'Pemain';
  document.querySelector('#resultText').innerHTML =
    `Kecenderungan tertinggi pada prototype ini: <b>${dom}</b> (${score} poin). ` +
    `Contoh area karier: <b>${rec}</b>.<br>` +
    `<small>Skor ini hanya demonstrasi mekanik game dari storyboard, bukan hasil asesmen psikometrik yang tervalidasi.</small>`;

  behaviorLog.push({
    timestamp: new Date().toISOString(),
    player_name: playerName,
    elapsed_ms: Date.now() - sessionStartedAt,
    level_index: 13,
    level_title: 'Epilog',
    category: 'Result',
    script: '',
    type: 'result_shown',
    dominant_category: dom,
    dominant_score: score
  });
}

function drawRadar() {
  const c = document.querySelector('#radar');
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  const cx = c.width / 2;
  const cy = c.height / 2 + 8;
  const R = 115;
  const labels = Object.keys(scores);
  const vals = labels.map(k => scores[k]);
  const max = Math.max(100, ...vals) * 1.12;

  ctx.strokeStyle = 'rgba(255,255,255,.22)';
  ctx.fillStyle = 'rgba(255,255,255,.78)';
  ctx.font = '12px Inter';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let ring = 1; ring <= 4; ring++) {
    ctx.beginPath();
    labels.forEach((_, i) => {
      const a = -Math.PI / 2 + i * Math.PI * 2 / 6;
      const rr = R * ring / 4;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  labels.forEach((lab, i) => {
    const a = -Math.PI / 2 + i * Math.PI * 2 / 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.stroke();
    ctx.fillText(lab, cx + Math.cos(a) * (R + 30), cy + Math.sin(a) * (R + 30));
  });

  ctx.beginPath();
  vals.forEach((v, i) => {
    const a = -Math.PI / 2 + i * Math.PI * 2 / 6;
    const rr = R * (v / max);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(159,122,234,.30)';
  ctx.fill();
  ctx.strokeStyle = '#a78bfa';
  ctx.lineWidth = 3;
  ctx.stroke();
}

document.querySelector('#closeResult').addEventListener('click', () => {
  audio.playSfx('ui_click');
  resultPanel.hidden = true;
  postGameMenu.hidden = false;
});

function resetSessionState() {
  clearLevel();
  Object.keys(scores).forEach(key => { scores[key] = 0; });
  behaviorLog.length = 0;
  playerName = '';
  sessionStartedAt = Date.now();
  gameStarted = false;
  currentLevel = 0;
  levelStartedAt = performance.now();
  levelState = {};
  transitioning = false;
  resultPanel.hidden = true;
  postGameMenu.hidden = true;
  levelTransition.hidden = true;
  xrTransition.visible = false;
  hideVrResults();
  startBtn.style.display = 'none';
  playerLabel.textContent = '13 MODULAR LEVELS · FPS · WEBXR';
  sessionStorage.removeItem('virtuoffice.playerName');
  updateQuestUI();
}

function returnToTitleScreen() {
  resetSessionState();
  openTitleScreen(name => startGame(name, 0));
}

function returnToMainMenu() {
  if (renderer.xr.isPresenting) {
    const session = renderer.xr.getSession();
    if (session) {
      session.end().finally(() => returnToTitleScreen());
      return;
    }
  }
  returnToTitleScreen();
}

async function safeExitGame() {
  await audio.unlock();
  audio.playSfx('ui_cancel');
  if (renderer.xr.isPresenting) {
    const session = renderer.xr.getSession();
    if (session) await session.end();
  }
  audio.stopBgm();
  // Browser tabs normally cannot be closed unless opened by script. Try close()
  // first and use about:blank as a reliable browser-safe fallback.
  setTimeout(() => {
    try { window.close(); } catch (_) {}
    setTimeout(() => window.location.replace('about:blank'), 80);
  }, 120);
}

playAgainBtn.addEventListener('click', () => {
  audio.playSfx('ui_click');
  returnToTitleScreen();
});
exitGameBtn.addEventListener('click', safeExitGame);

document.querySelector('#resetBtn').addEventListener('click', () => {
  audio.playSfx('ui_click');
  returnToTitleScreen();
});
function downloadBehaviorLog() {
  audio.playSfx('ui_click');
  const cols = [
    'timestamp', 'player_name', 'elapsed_ms', 'level_index', 'level_title', 'category', 'script',
    'type', 'target_id', 'prompt', 'step', 'count', 'outcome',
    'elapsed_seconds', 'score_delta', 'room', 'dominant_category', 'dominant_score'
  ];
  const esc = v => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const csv = [
    cols.join(','),
    ...behaviorLog.map(r => cols.map(c => esc(r[c])).join(','))
  ].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'virtuoffice_modular_level_behavior_log.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

document.querySelector('#logBtn').addEventListener('click', downloadBehaviorLog);

// -----------------------------------------------------------------------------
// Start sequence
// Normal use always starts from Level 1.
// For developer testing only, use ?level=<level-number>, for example ?level=5.
// The compact form ?level5 is also accepted. Completing it continues normally.
// -----------------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const compactLevel = location.search.match(/[?&]level(?:=)?(\d+)/i)?.[1];
const requestedLevel = Number(params.get('level') ?? compactLevel);
const startIndex = Number.isInteger(requestedLevel) && requestedLevel >= 1 && requestedLevel <= levels.length
  ? requestedLevel - 1
  : 0;

function startGame(name, requestedStartIndex = startIndex) {
  if (gameStarted) return;
  gameStarted = true;
  titleScene.active = false;
  audio.stopBgm();
  playerName = name;
  sessionStartedAt = Date.now();

  playerLabel.textContent = `${playerName} · 13 MODULAR LEVELS · FPS · WEBXR`;

  behaviorLog.push({
    timestamp: new Date().toISOString(),
    player_name: playerName,
    elapsed_ms: 0,
    level_index: requestedStartIndex + 1,
    level_title: levels[requestedStartIndex].meta.title,
    category: levels[requestedStartIndex].meta.category,
    script: `src/levels/level${String(requestedStartIndex + 1).padStart(2, '0')}.js`,
    type: 'session_start'
  });

  if (requestedStartIndex > 0) {
    currentLevel = requestedStartIndex;
    behaviorLog.push({
      timestamp: new Date().toISOString(),
      player_name: playerName,
      elapsed_ms: 0,
      level_index: requestedStartIndex + 1,
      level_title: levels[requestedStartIndex].meta.title,
      category: levels[requestedStartIndex].meta.category,
      script: `src/levels/level${String(requestedStartIndex + 1).padStart(2, '0')}.js`,
      type: 'developer_direct_level_start'
    });
  }

  // Levels are built synchronously, so wait for the 3D models first. Normally
  // they finished loading while the title screen was shown.
  toast('Memuat aset 3D…', 60000);
  // loadLevel() shows the level toast, which replaces this message.
  assetsReady.then(() => loadLevel(requestedStartIndex));
}

// The title screen is a standalone module. No level is loaded before the
// participant enters their name and presses MAINkan.
openTitleScreen(name => startGame(name, startIndex));

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05);
  const elapsed = clock.elapsedTime;
  if (gameStarted) {
    updateDesktop(dt);
    updateVRProximity();
    updateVRControllers();
    updateVR(dt);
    updateVrResultsPose();
    for (const animate of levelAnimations) animate(dt, elapsed);
  } else if (titleScene.active) {
    updateTitleScene(dt);
    for (const animate of levelAnimations) animate(dt, elapsed);
  }
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
