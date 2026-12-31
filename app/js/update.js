// "A new version of the app is available", for the Windows, Mac and Android apps only (as in the Sonicake CFW apps).
// The feed is the site's site.json: {"repo", "version", "files": {"windows": {"name", "bytes", "sha256"}, "android": {...},
// "mac-arm64": {...}, "mac-x64": {...}}}.
// The installers are assets of the GitHub release v<version>. The app checks a few seconds after start and every 6 hours.
// Windows: "Download and install" fetches the setup in the app (size + sha256 checked), starts it and closes the app.
// Android: the button opens the APK in the browser; Android then asks to install it over the app (same package and key).
// Mac: the button opens the .dmg for this processor in the browser; the user drags the new app over the old one.
// The web app never checks: it is always the newest on the site.

export const FEED = 'https://geppo1988.github.io/hompero-studio/site.json';

/** The native app around this page, or null in a browser. */
export function nativeApp(w = globalThis) {
  if (w.hompero?.platform === 'windows') return { kind: 'windows', version: () => w.hompero.version(), install: (r, p) => w.hompero.installUpdate(r, p) };
  if (w.hompero?.platform === 'mac') return { kind: 'mac', version: () => w.hompero.version(), file: async () => `mac-${await w.hompero.arch()}` };
  if (w.HomperoAndroid?.version) return { kind: 'android', version: async () => w.HomperoAndroid.version() };
  return null;
}

/** '0.1' / '0.1.0' / 'v1.2.3' -> [0, 1, 0]; null when not a version. */
export function versionNumbers(v) {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/.exec(String(v ?? '').trim());
  return m ? [+m[1], +(m[2] ?? 0), +(m[3] ?? 0)] : null;
}

/** True when `a` is newer than `b`. */
export function isNewer(a, b) {
  const x = versionNumbers(a), y = versionNumbers(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

/** The release for this kind of app in a feed, or null. */
export function releaseFor(feed, kind) {
  const f = feed?.files?.[kind];
  if (!versionNumbers(feed?.version) || !f?.name || /[\\/]/.test(f.name) || !/^[\w.-]+\/[\w.-]+$/.test(feed.repo ?? '')) return null;
  return { version: String(feed.version), name: f.name, url: `https://github.com/${feed.repo}/releases/download/v${feed.version}/${encodeURIComponent(f.name)}`,
    bytes: Number.isInteger(f.bytes) && f.bytes > 0 ? f.bytes : null, sha256: /^[0-9a-f]{64}$/i.test(f.sha256 ?? '') ? f.sha256.toLowerCase() : null, size: f.size ?? '' };
}

let later = null; // "Later": hidden until the next start, or until a newer version than this one

/** Starts the checks. `banner(release, actions)` shows the notice; it gets null to hide it. */
export function startUpdateChecks(banner, { feed = FEED, first = 5000, every = 6 * 3600e3 } = {}) {
  const check = async () => {
    const native = nativeApp(); // looked up at each check: the Android bridge and the Windows preload are there before, a test stub after
    if (!native) return;
    try {
      const [mine, j] = await Promise.all([native.version(), fetch(feed, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))]);
      const r = releaseFor(j, native.file ? await native.file() : native.kind);
      if (!r || !isNewer(r.version, mine) || (later && !isNewer(r.version, later))) return;
      banner(r, {
        mine,
        kind: native.kind,
        later: () => { later = r.version; banner(null); },
        // Windows: in the app, with progress; Android and Mac: the browser downloads (the Mac app sends outside links to it)
        install: native.kind === 'windows' ? (progress) => native.install(r, progress) : async () => { location.assign(r.url); },
      });
    } catch { /* offline or no feed: try again later */ }
  };
  const t = setTimeout(check, first), i = setInterval(check, every);
  return () => { clearTimeout(t); clearInterval(i); };
}
