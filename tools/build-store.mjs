// Chrome Web Store csomag készítése: dist/menza-kepek-<verzió>-webstore.zip
// A közös képtár Firebase-beállítását (projectId + webes apiKey) BEÉGETI a csomagba, így a szülőknek
// csak a jelszót kell megadniuk. A beállítás a git-be nem kerül: store/cloud-config.local.json (gitignore)
// vagy MENZA_FB_PROJECT + MENZA_FB_APIKEY környezeti változó.
//   node tools/build-store.mjs
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const localCfg = path.join(ROOT, 'store/cloud-config.local.json');
const cfg = fs.existsSync(localCfg) ? JSON.parse(fs.readFileSync(localCfg, 'utf8'))
  : { projectId: process.env.MENZA_FB_PROJECT || '', apiKey: process.env.MENZA_FB_APIKEY || '' };
if (!/^[a-z0-9-]{4,40}$/.test(cfg.projectId || '') || !/^[\w-]{20,60}$/.test(cfg.apiKey || '')) {
  console.error('Hiányzik vagy hibás a Firebase-beállítás (store/cloud-config.local.json: {"projectId","apiKey"}).');
  process.exit(1);
}

// Csak ami a bővítmény futásához kell – tesztek, Firebase-szabályok, eszközök, README nélkül.
const INCLUDE = ['manifest.json', '_locales', 'assets', 'icons', 'options', 'src', 'LICENSE'];
const out = path.join(ROOT, 'dist', 'webstore');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of INCLUDE) fs.cpSync(path.join(ROOT, f), path.join(out, f), { recursive: true });
for (const f of fs.readdirSync(path.join(out, 'assets'))) if (f.endsWith('.svg')) fs.rmSync(path.join(out, 'assets', f));

fs.writeFileSync(path.join(out, 'src/cloud-config.js'),
  '// A közös képtár beégetett beállítása (Web Store-csomag). A Firebase webes API-kulcs nem titok:\n' +
  '// a hozzáférést az osztályjelszó és a Firestore-szabályok védik.\n' +
  `self.MENZA_CLOUD_CONFIG = { projectId: ${JSON.stringify(cfg.projectId)}, apiKey: ${JSON.stringify(cfg.apiKey)} };\n`);

const zip = path.join(ROOT, 'dist', `menza-kepek-${manifest.version}-webstore.zip`);
fs.rmSync(zip, { force: true });
execFileSync('zip', ['-r', '-X', '-q', zip, '.'], { cwd: out });
console.log('Kész:', path.relative(ROOT, zip), `(${Math.round(fs.statSync(zip).size / 1024)} KB)`);
