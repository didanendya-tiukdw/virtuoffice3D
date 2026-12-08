// -----------------------------------------------------------------------------
// 3D asset loader. GLB files in /public/models are produced by tools/convert
// from the Unity "QA Office" and "Office workers" packs.
//
// Everything is preloaded once (during the title screen); level builders then
// call spawnModel(name) synchronously. A missing/failed model returns null so
// every helper in main.js can fall back to its procedural geometry.
// -----------------------------------------------------------------------------
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const BASE = `${import.meta.env.BASE_URL}models/`;

export const OFFICE_MODELS = [
  'floor_6m', 'wall_6m', 'ceiling_6m', 'ceiling_light',
  'clock', 'board', 'carpet', 'smoke_detector', 'extinguisher', 'sign_extinguisher', 'sign_exit',
  'table_work', 'chair_office', 'file_cabinet', 'trash_can', 'floor_lamp', 'drinks_machine',
  'monitor_pc', 'keyboard_pc', 'mouse_pc', 'printer', 'folder', 'bottle', 'smartphone',
  'plant_03', 'frame', 'picture', 'vase', 'cup', 'box_big'
];

export const NPC_MODELS = ['man_5', 'man_8', 'man_9', 'man_12', 'woman_10', 'woman_13'];

const cache = new Map();
let preloadPromise = null;

function load(loader, url) {
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

/** Starts loading every model once; resolves when all have settled. */
export function preloadAssets(onProgress = () => {}) {
  if (preloadPromise) return preloadPromise;
  const loader = new GLTFLoader();
  const jobs = [
    ...OFFICE_MODELS.map(name => ({ name, url: `${BASE}office/${name}.glb`, skinned: false })),
    ...NPC_MODELS.map(name => ({ name, url: `${BASE}npc/${name}.glb`, skinned: true }))
  ];
  let done = 0;
  preloadPromise = Promise.all(jobs.map(async job => {
    try {
      const gltf = await load(loader, job.url);
      const root = gltf.scene;
      root.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        // Shared between clones: clearLevel() must not dispose it.
        o.userData.sharedAsset = true;
        if (o.isSkinnedMesh) o.frustumCulled = false;
      });
      cache.set(job.name, { root, skinned: job.skinned });
    } catch (err) {
      console.warn(`[assets] ${job.name} gagal dimuat, memakai geometri bawaan.`, err);
    } finally {
      onProgress(++done, jobs.length);
    }
  })).then(() => cache.size);
  return preloadPromise;
}

export function hasModel(name) {
  return cache.has(name);
}

/** Returns a fresh clone (geometry/material shared) or null when unavailable. */
export function spawnModel(name) {
  const entry = cache.get(name);
  if (!entry) return null;
  const clone = entry.skinned ? SkeletonUtils.clone(entry.root) : entry.root.clone(true);
  clone.traverse(o => {
    if (o.isMesh) o.userData.sharedAsset = true;
  });
  return clone;
}

/**
 * Spawns a model scaled to a target size. `size` may give any of x/y/z in
 * metres; with `uniform` (default) the smallest resulting factor is used for
 * all axes, otherwise each axis is fitted on its own (missing axes keep the
 * average of the given ones).
 */
export function fitModel(name, size, { uniform = true } = {}) {
  const obj = spawnModel(name);
  if (!obj) return null;
  const box = new THREE.Box3().setFromObject(obj);
  const cur = box.getSize(new THREE.Vector3());
  const f = {};
  for (const axis of ['x', 'y', 'z']) if (size[axis] && cur[axis] > 1e-4) f[axis] = size[axis] / cur[axis];
  const given = Object.values(f);
  if (!given.length) return obj;
  if (uniform) {
    obj.scale.setScalar(Math.min(...given));
  } else {
    const avg = given.reduce((a, b) => a + b, 0) / given.length;
    obj.scale.set(f.x ?? avg, f.y ?? avg, f.z ?? avg);
  }
  return obj;
}

/** Gives a clone its own copy of every material (for per-instance tinting). */
export function uniqueMaterials(obj) {
  obj.traverse(o => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
    o.userData.ownMaterial = true;
  });
  return obj;
}
