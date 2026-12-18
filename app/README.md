# Hompero Studio

A free, open-source web app for the **Hotone Ampero II Stage** (MP-380, firmware V1.7.0). It runs in the browser, with nothing to
install: see your chains the way the pedal builds them, edit every effect live, explore scenes, footswitches and settings with
an explanation for each one, back up the whole pedal and load NAM models and IRs (also straight from TONE3000).

Unofficial: not made, approved or supported by Hotone. "Hotone" and "Ampero" are trademarks of their owner and are used only to
say which pedal this works with.

## Use it

- **Chrome or Edge** on a computer or on Android (Web MIDI with SysEx; Firefox and Safari cannot talk to the pedal).
- Connect the pedal with a **USB cable** and press *Connect the pedal*. Bluetooth also works in Chrome/Edge; USB is faster for
  backups and files.
- **Apps that work offline:** a Windows installer (`windows/`, Electron) and an Android app (`android/`, which adds USB and
  Bluetooth MIDI through Android, since its WebView has neither). Both carry these same files.
- **Try the demo** needs no pedal: a virtual Stage with sample patches. Nothing is sent anywhere.
- What you change is heard at once and stays only when you press *Save* on a patch.
- Close the Hotone software before connecting: only one program can talk to the pedal at a time.

## How it is made

Plain JavaScript modules, no build step, no server: the files in this folder are the whole app.

| Folder | What |
| --- | --- |
| `index.html`, `css/`, `fonts/` | page and look |
| `js/` | app; `js/engine/` = MIDI protocol, LZO, patch and NAM/IR file formats |
| `data/library.json` | effect and parameter list of firmware V1.7.0 (Hotone data, see LICENSES.txt) |
| `data/effect_info.json`, `img/` | what each effect is based on, a tip and a 3D picture |
| `t3k_config.json`, `t3k_callback.html` | TONE3000 sign-in (publishable key and the page TONE3000 returns to) |
| `test/` | `npm test` (or `node test/run.mjs`): decoding, editing, uploads, TONE3000 and Bluetooth framing |

Run it locally with any static server from this folder, e.g. `python -m http.server 8775`, then open http://localhost:8775/.
Web MIDI and Web Bluetooth need `https://` or `localhost`.

**TONE3000:** the sign-in only returns to addresses registered for the key in `t3k_config.json`. A fork needs its own
publishable key (TONE3000 settings, API) with its own address `…/t3k_callback.html` registered.

## Safety

The app only sends requests and changes that were checked on a real Stage. Unknown messages can make the pedal stop answering
until it is switched off and on, so the app refuses them. Uploading NAM models and IRs replaces the file in that slot.

## Thanks

- dtnprt (Ampero II web editor and protocol notes) and jpfaria (hotone-ampero-2): the protocol work this app builds on, MIT.
- TONE3000 (nam-binary-loader, MIT, and the TONE3000 API).

Licence: MIT for the app's own code, pictures and texts (`LICENSE`); the other parts are listed in `LICENSES.txt`.
