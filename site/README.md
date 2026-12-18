# Hompero Studio site

What GitHub Pages serves: the landing page (`index.html`, `landing.css`, `landing.js`, `img/`) and the web app under `app/`.

- `node build.mjs` copies `../app` (without tests) to `app/`, copies the newest installers from `../windows/dist` and
  `../android/dist` to `downloads/` (local preview only) and writes `site.json` (file names, sizes, version).
- On GitHub: set `"repo": "user/repo"` in `site.json`; the download buttons then point to that repo's latest release
  (`releases/latest/download/<name>`), because Pages refuses files over 100 MB. Attach both installers to the release with the
  names in `site.json`.
- TONE3000 return address on Pages: `https://<user>.github.io/<repo>/app/t3k_callback.html` (register it for the key).
- Screenshots: `tools/shots.js` (app demo on :8775), full-page checks: `tools/page.js` (site on :8776); run with
  `..\windows\node_modules\.bin\electron`.
