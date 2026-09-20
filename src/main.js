import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { levels } from './levels/index.js';
import { mountTitleScreen } from './title-screen.js';
import { audio } from './audio.js';
import picoControllerImageUrl from '../img/pico4controller.png';

// =============================================================================
// VIRTUOFFICE CORE ENGINE
// -----------------------------------------------------------------------------
// IMPORTANT: task-specific code does NOT live here.
// Each task is implemented in src/levels/level01.js ... level12.js.
// This file only provides shared FPS/WebXR infrastructure and sequential routing.
// =============================================================================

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

function monitor(parent, x = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, .84, z);
  parent.add(g);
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

function npc(name, x, z, color = 0x5b7aa2, rot = 0, options = {}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  levelRoot.add(g);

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
  box(.88, 1.35, .74, new THREE.MeshStandardMaterial({ color: 0xbfc7ce, roughness: .56, metalness: .15 }), 2.08, .675, .02, true, g);
  colliderBox(.92, 1.38, .78, 2.08, .69, .02, 0, g, .04);
  box(.03, .42, .035, MAT.metal, 2.42, .88, .405, false, g);

  // Kettle + cups are decorative only.
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(.13, .18, .28, 16), MAT.metal);
  kettle.position.set(.5, 1.02, .02);
  g.add(kettle);
  const spout = new THREE.Mesh(new THREE.ConeGeometry(.065, .22, 12), MAT.metal);
  spout.rotation.z = -Math.PI / 2;
  spout.position.set(.68, 1.08, .02);
  g.add(spout);
  for (const dx of [.95, 1.2]) {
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

function decorateRoom(meta) {
  const accent = new THREE.MeshStandardMaterial({ color: catHex[meta.category], roughness: .72 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x5b493d, roughness: .88 });

  // Baseboard / chair-rail details around the room. These are purely visual.
  box(11.45, .08, .06, darkWood, 0, .18, -5.82, false);
  box(11.45, .08, .06, darkWood, 0, 1.15, -5.82, false);
  box(.06, .08, 11.45, darkWood, -5.82, .18, 0, false);
  box(.06, .08, 11.45, darkWood, 5.82, .18, 0, false);

  // Three-dimensional wall panels instead of flat empty walls.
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

  // Wall clock, intentionally not interactable.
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

  // Soft rug to break up the floor visually without adding collision.
  const rugMat = new THREE.MeshStandardMaterial({ color: 0x697787, roughness: 1 });
  box(4.6, .018, 2.5, rugMat, 0, .012, 1.65, false);

  // Ceiling beams and accent strips improve depth perception in desktop and VR.
  for (const z of [-3.6, 3.6]) {
    box(10.8, .08, .12, MAT.metal, 0, 3.4, z, false);
  }
  box(.09, 2.7, .045, accent, -5.76, 1.72, 3.6, false);
  box(.09, 2.7, .045, accent, 5.76, 1.72, -3.6, false);
}

function roomShell(meta) {
  const accent = new THREE.MeshStandardMaterial({ color: catHex[meta.category], roughness: .72 });
  box(12, .2, 12, MAT.floor, 0, -.1, 0, false);
  addCollider(box(12, 3.7, .24, MAT.wall, 0, 1.85, -6));
  addCollider(box(12, 3.7, .24, MAT.wall, 0, 1.85, 6));
  addCollider(box(.24, 3.7, 12, MAT.wall, -6, 1.85, 0));
  addCollider(box(.24, 3.7, 12, MAT.wall, 6, 1.85, 0));
  box(8, .035, .5, accent, 0, .025, -5.55, false);

  for (const x of [-3, 0, 3]) {
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.5 });
    box(2.2, .05, .25, lightMat, x, 3.47, 0, false);
  }

  decorateRoom(meta);

  const title = labelSprite(`LEVEL ${String(meta.id).padStart(2, '0')} · ${meta.category.toUpperCase()}`, catColors[meta.category], 'rgba(8,14,28,.88)', .92);
  title.position.set(0, 2.72, -5.42);
  levelRoot.add(title);
  const sub = labelSprite(meta.room, '#ffffff', 'rgba(8,14,28,.76)', .68);
  sub.position.set(0, 2.05, -5.4);
  levelRoot.add(sub);
}

function clearLevel() {
  interactables = [];
  colliders = [];
  levelAnimations = [];
  scene.remove(levelRoot);
  levelRoot.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.isSprite && obj.material) {
      if (obj.material.map) obj.material.map.dispose();
      obj.material.dispose();
    }
  });
  levelRoot = new THREE.Group();
  scene.add(levelRoot);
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
    progressEl.textContent = '12 / 12 level selesai';
    return;
  }
  const q = mod.meta;
  levelBadge.textContent = `LEVEL ${String(q.id).padStart(2, '0')} / ${levels.length}`;
  questTitle.textContent = q.title;
  questText.textContent = q.text;
  questCategory.textContent = q.category.toUpperCase();
  questCategory.style.color = catColors[q.category];
  progressEl.textContent = `Level ${q.id} / ${levels.length} · script independen`;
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
scene.add(xrResultPanel);

const xrResultBackground = new THREE.Mesh(
  new THREE.PlaneGeometry(3.8, 3.05),
  new THREE.MeshBasicMaterial({ color: 0x0c2a33, transparent: true, opacity: .98, depthTest: false, side: THREE.DoubleSide })
);
xrResultBackground.position.set(0, 0, 0);
xrResultBackground.renderOrder = 90;
xrResultBackground.frustumCulled = false;
xrResultPanel.add(xrResultBackground);

const xrResultTitle = labelSprite('LAPORAN HASIL KARIER', '#9de8dd', 'rgba(12,42,51,0)', .42);
xrResultTitle.scale.set(3.2, .38, 1);
xrResultTitle.position.set(0, 1.12, 0);
xrResultTitle.renderOrder = 91;
xrResultTitle.frustumCulled = false;
xrResultPanel.add(xrResultTitle);

const xrResultSummary = labelSprite('HASIL RIASEC', '#ffffff', 'rgba(12,42,51,0)', .3);
xrResultSummary.scale.set(3.25, .28, 1);
xrResultSummary.position.set(0, .91, 0);
xrResultSummary.renderOrder = 91;
xrResultSummary.frustumCulled = false;
xrResultPanel.add(xrResultSummary);

const xrResultRadar = new THREE.Mesh(
  new THREE.PlaneGeometry(3.2, 2.44),
  new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, side: THREE.DoubleSide })
);
xrResultRadar.position.set(0, -.18, 0);
xrResultRadar.renderOrder = 91;
xrResultRadar.frustumCulled = false;
xrResultPanel.add(xrResultRadar);

const xrResultHint = labelSprite('Tekan trigger untuk kembali', '#c8fff6', 'rgba(12,42,51,0)', .28);
xrResultHint.scale.set(2.7, .28, 1);
xrResultHint.position.set(0, -1.19, 0);
xrResultHint.renderOrder = 91;
xrResultHint.frustumCulled = false;
xrResultPanel.add(xrResultHint);

function updateVrResultsPose() {
  if (!xrResultPanel.visible || !renderer.xr.isPresenting) return;
  const xrCamera = renderer.xr.getCamera(camera);
  xrCamera.updateMatrixWorld(true);
  const cameraPosition = new THREE.Vector3().setFromMatrixPosition(xrCamera.matrixWorld);
  const cameraDirection = new THREE.Vector3();
  xrCamera.getWorldDirection(cameraDirection);
  xrResultPanel.position.copy(cameraPosition).add(cameraDirection.multiplyScalar(2.5));
  xrResultPanel.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().extractRotation(xrCamera.matrixWorld)
  );
  xrResultPanel.updateMatrixWorld(true);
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
    toast,
    logEvent,
    logError,
    completeLevel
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

    if (nextIndex >= levels.length) {
      currentLevel = levels.length;
      clearLevel();
      updateQuestUI();
      transitioning = false;
      showResults();
      return;
    }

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
  playerLabel.textContent = '12 MODULAR LEVELS · FPS / WEBXR';
  sessionStorage.removeItem('virtuoffice.playerName');
  updateQuestUI();
}

function returnToTitleScreen() {
  resetSessionState();
  mountTitleScreen({
    onPlay: (name) => startGame(name, 0),
    onExit: safeExitGame
  });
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
document.querySelector('#logBtn').addEventListener('click', () => {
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
});

// -----------------------------------------------------------------------------
// Start sequence
// Normal use always starts from Level 1.
// For developer testing only, append ?level=5 to open a single level directly.
// Completing it still continues to level 6, 7, ... in sequence.
// -----------------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const requestedLevel = Number(params.get('level'));
const startIndex = Number.isInteger(requestedLevel) && requestedLevel >= 1 && requestedLevel <= levels.length
  ? requestedLevel - 1
  : 0;

function startGame(name, requestedStartIndex = startIndex) {
  if (gameStarted) return;
  gameStarted = true;
  audio.stopBgm();
  playerName = name;
  sessionStartedAt = Date.now();

  playerLabel.textContent = `${playerName} · 12 MODULAR LEVELS · FPS / WEBXR`;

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

  loadLevel(requestedStartIndex);
}

// The title screen is a standalone module. No level is loaded before the
// participant enters their name and presses MAINkan.
mountTitleScreen({
  onPlay: (name) => startGame(name, startIndex),
  onExit: safeExitGame
});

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
  }
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
