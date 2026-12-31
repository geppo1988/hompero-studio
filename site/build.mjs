// node build.mjs : makes the whole site in this folder: landing (index.html) + the web app under app/ + site.json for downloads.
// Installers found in ../windows/dist, ../mac/dist (made on GitHub, .github/workflows/mac.yml) and ../android/dist are copied to downloads/ for the local preview; on GitHub they are
// attached to a release instead (Pages refuses files over 100 MB) and site.json gets "repo".
import { cpSync, rmSync, mkdirSync, readdirSync, statSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));
const src = join(here, '..', 'app'), app = join(here, 'app'), tests = join(src, 'test');
rmSync(app, { recursive: true, force: true });
cpSync(src, app, { recursive: true, filter: (p) => !p.startsWith(tests) });

// Cache busting: browsers keep JS modules for a while (Pages: 10 min), so after a release one page could mix old and new
// modules. Every module import, app.js / app.css in index.html and the two data files get ?v=<hash of the app's files>.
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = walk(app).sort();
const stamp = createHash('sha256'); for (const f of files) stamp.update(f.slice(app.length)).update(readFileSync(f));
const v = stamp.digest('hex').slice(0, 10);
for (const f of files.filter((x) => x.endsWith('.js'))) {
  const t = readFileSync(f, 'utf8'), u = t.replace(/((?:from|import\()\s*['"])(\.{1,2}\/[^'"?]+\.js)(['"])/g, `$1$2?v=${v}$3`)
    .replace(/fetch\('(data\/(?:library|effect_info)\.json)'/g, `fetch('$1?v=${v}'`);
  if (u !== t) writeFileSync(f, u);
}
const html = join(app, 'index.html');
writeFileSync(html, readFileSync(html, 'utf8').replace('href="css/app.css"', `href="css/app.css?v=${v}"`).replace('src="js/app.js"', `src="js/app.js?v=${v}"`));

const cfgFile = join(here, 'site.json');
const cfg = existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : { repo: '' };
const mb = (n) => `${(n / 1048576).toFixed(n > 20e6 ? 0 : 1)} MB`;
const pick = (dir, re) => { try { return readdirSync(dir).filter((f) => re.test(f)).map((f) => join(dir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]; } catch { return null; } };
const found = { windows: pick(join(here, '..', 'windows', 'dist'), /^HomperoStudio-Setup-.*\.exe$/), android: pick(join(here, '..', 'android', 'dist'), /^HomperoStudio-.*\.apk$/),
  'mac-arm64': pick(join(here, '..', 'mac', 'dist'), /^HomperoStudio-Mac-arm64-.*\.dmg$/), 'mac-x64': pick(join(here, '..', 'mac', 'dist'), /^HomperoStudio-Mac-x64-.*\.dmg$/) };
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
for (const k of ['mac-arm64', 'mac-x64']) if (cfg.files[k] && !cfg.files[k].name.endsWith(`-${cfg.version}.dmg`)) delete cfg.files[k]; // no Mac build of this version: no dead link
writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
console.log(`app version stamp ${v};`, 'site ready:', Object.keys(cfg.files).join(', ') || 'no installers', cfg.repo ? `(downloads from ${cfg.repo})` : '(local downloads/)');
