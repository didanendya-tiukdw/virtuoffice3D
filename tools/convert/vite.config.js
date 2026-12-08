// Dev-only converter: loads Unity FBX assets in the browser (three.js FBXLoader),
// normalises them and writes GLB files into /public/models.
// Run: npx vite --config tools/convert/vite.config.js  → open http://localhost:5199
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT = path.resolve(import.meta.dirname, '../..');
const UNITY_ASSETS = process.env.UNITY_ASSETS
  ?? 'D:/PENELITIAN/VirtuOffice_Unity/VirtuOffice_Unity/Assets';
const OUT_DIR = path.join(PROJECT, 'public', 'models');

const SEARCH_ROOTS = [
  'QA_Office/Models',
  'QA_Office/Textures',
  'Office workers - city characters pack'
];

let fileIndex = null;
function buildIndex() {
  if (fileIndex) return fileIndex;
  fileIndex = {};
  for (const rel of SEARCH_ROOTS) {
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (!entry.name.endsWith('.meta')) {
          const key = entry.name.toLowerCase();
          if (!(key in fileIndex)) fileIndex[key] = full;
        }
      }
    };
    walk(path.join(UNITY_ASSETS, rel));
  }
  return fileIndex;
}

// ---------------------------------------------------------------------------
// Unity material lookup: prefab → material guids → .mat → colours + texture file names.
let guidIndex = null;
function buildGuidIndex() {
  if (guidIndex) return guidIndex;
  guidIndex = {};
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.meta')) {
        const head = fs.readFileSync(full, 'utf8').slice(0, 300);
        const m = /guid: ([0-9a-f]{32})/.exec(head);
        if (m) guidIndex[m[1]] = full.slice(0, -'.meta'.length);
      }
    }
  };
  walk(path.join(UNITY_ASSETS, 'QA_Office'));
  return guidIndex;
}

function readMat(file) {
  const src = fs.readFileSync(file, 'utf8');
  const color = key => {
    const m = new RegExp(`- ${key}: \\{r: ([\\d.e-]+), g: ([\\d.e-]+), b: ([\\d.e-]+), a: ([\\d.e-]+)\\}`).exec(src);
    return m ? m.slice(1, 5).map(Number) : null;
  };
  const float = key => {
    const m = new RegExp(`- ${key}: ([\\d.e-]+)`).exec(src);
    return m ? Number(m[1]) : null;
  };
  const tex = key => {
    const m = new RegExp(`- ${key}:\\s*\\n\\s*m_Texture: \\{fileID: \\d+(?:, guid: ([0-9a-f]{32}))?`).exec(src);
    const p = m?.[1] && buildGuidIndex()[m[1]];
    return p ? path.basename(p) : null;
  };
  const keywords = (/m_ValidKeywords:([\s\S]*?)m_InvalidKeywords/.exec(src)?.[1] ?? '')
    .split('\n').map(s => s.replace(/^\s*-\s*/, '').trim()).filter(Boolean);
  return {
    name: /m_Name: (.*)/.exec(src)?.[1]?.trim(),
    color: color('_BaseColor') ?? color('_Color'),
    map: tex('_BaseMap') ?? tex('_MainTex'),
    normalMap: tex('_BumpMap'),
    emissionMap: tex('_EmissionMap'),
    emission: keywords.includes('_EMISSION') ? color('_EmissionColor') : null,
    metallic: float('_Metallic'),
    smoothness: float('_Smoothness') ?? float('_Glossiness'),
    surface: float('_Surface'),
    alphaClip: float('_AlphaClip'),
    cutoff: float('_Cutoff')
  };
}

function prefabMaterials(name) {
  const dir = path.join(UNITY_ASSETS, 'QA_Office', 'Prefabs');
  const want = `${name.toLowerCase()}.prefab`;
  const file = fs.readdirSync(dir).find(f => f.toLowerCase() === want);
  if (!file) return null;
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  const guids = [];
  for (const block of src.matchAll(/m_Materials:\n((?:\s+- \{[^}]*\}\n)+)/g)) {
    for (const g of block[1].matchAll(/guid: ([0-9a-f]{32})/g)) guids.push(g[1]);
  }
  return guids.map(g => {
    const p = buildGuidIndex()[g];
    return p && p.endsWith('.mat') ? readMat(p) : null;
  });
}

function converterApi() {
  return {
    name: 'converter-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url, 'http://x');
        if (url.pathname === '/api/index') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(Object.keys(buildIndex())));
          return;
        }
        if (url.pathname === '/api/unity-mats') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(prefabMaterials(url.searchParams.get('prefab') ?? '')));
          return;
        }
        if (url.pathname.startsWith('/api/file/')) {
          // /api/file/<basename> — looked up in the index, never a raw path.
          const name = decodeURIComponent(url.pathname.slice('/api/file/'.length)).toLowerCase();
          const full = buildIndex()[name];
          if (!full) { res.statusCode = 404; res.end('not found'); return; }
          fs.createReadStream(full).pipe(res);
          return;
        }
        if (url.pathname === '/api/save' && req.method === 'POST') {
          const name = url.searchParams.get('name') ?? '';
          if (!/^[\w-]+\/?[\w-]+\.glb$/.test(name)) { res.statusCode = 400; res.end('bad name'); return; }
          const chunks = [];
          req.on('data', c => chunks.push(c));
          req.on('end', () => {
            const target = path.join(OUT_DIR, name);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            const buf = Buffer.concat(chunks);
            fs.writeFileSync(target, buf);
            res.end(JSON.stringify({ ok: true, bytes: buf.length }));
          });
          return;
        }
        next();
      });
    }
  };
}

export default defineConfig({
  root: import.meta.dirname,
  server: { port: 5199, strictPort: true },
  plugins: [converterApi()]
});
