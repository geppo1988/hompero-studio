// node build.mjs : makes the whole site in this folder: landing (index.html) + the web app under app/ + site.json for downloads.
// Installers found in ../windows/dist and ../android/dist are copied to downloads/ for the local preview; on GitHub they are
// attached to a release instead (Pages refuses files over 100 MB) and site.json gets "repo".
import { cpSync, rmSync, mkdirSync, readdirSync, statSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));
const src = join(here, '..', 'app'), app = join(here, 'app'), tests = join(src, 'test');
rmSync(app, { recursive: true, force: true });
cpSync(src, app, { recursive: true, filter: (p) => !p.startsWith(tests) });

const cfgFile = join(here, 'site.json');
const cfg = existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : { repo: '' };
const mb = (n) => `${(n / 1048576).toFixed(n > 20e6 ? 0 : 1)} MB`;
const pick = (dir, re) => { try { return readdirSync(dir).filter((f) => re.test(f)).map((f) => join(dir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]; } catch { return null; } };
const found = { windows: pick(join(here, '..', 'windows', 'dist'), /^HomperoStudio-Setup-.*\.exe$/), android: pick(join(here, '..', 'android', 'dist'), /^HomperoStudio-.*\.apk$/) };
const dl = join(here, 'downloads');
rmSync(dl, { recursive: true, force: true }); mkdirSync(dl);
cfg.files ??= {}; // kept when no installer is built here (e.g. on GitHub): the release holds them
for (const [k, f] of Object.entries(found)) {
  if (!f) continue;
  const name = f.split(/[\\/]/).pop();
  cpSync(f, join(dl, name));
  // bytes + sha256: the apps check the download against them (app/js/update.js)
  cfg.files[k] = { name, size: mb(statSync(f).size), bytes: statSync(f).size, sha256: createHash('sha256').update(readFileSync(f)).digest('hex') };
}
if (Object.values(found).some(Boolean)) cfg.version = JSON.parse(readFileSync(join(here, '..', 'windows', 'package.json'), 'utf8')).version;
writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
console.log('site ready:', Object.keys(cfg.files).join(', ') || 'no installers', cfg.repo ? `(downloads from ${cfg.repo})` : '(local downloads/)');
