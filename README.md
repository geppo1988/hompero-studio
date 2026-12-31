<p align="center"><img src="site/img/icon.png" width="96" alt="Hompero Studio logo"></p>

<h1 align="center">Hompero Studio</h1>

<p align="center"><b>The Hotone Ampero II Stage, made simple.</b><br>
Free and open source · Web, Windows and Android · works offline · unofficial</p>

<p align="center"><a href="https://geppo1988.github.io/hompero-studio/">Website</a> ·
<a href="https://geppo1988.github.io/hompero-studio/app/">Open the web app</a> ·
<a href="https://github.com/geppo1988/hompero-studio/releases/latest">Download</a></p>

<p align="center"><img src="site/img/patch.webp" alt="Hompero Studio: a patch with two chains, scenes, the selected effect and the footswitches" width="900"></p>

## Why this project

The Ampero II Stage sounds great and can do a lot: two chains that split and mix, five scenes per patch, footswitches and
expression pedals with many jobs, NAM models, IRs, USB audio, MIDI… But getting there is hard. The menus on the pedal are deep
and terse, and the official app does not explain much either: many settings are just a name and a value, and you find out what
they do by trial and error.

**The goal of Hompero Studio is to make setting up the pedal as easy as possible.** It shows what the pedal is doing in a way
you can read at a glance, and explains everything in plain words:

- **Chains drawn the way the pedal builds them** (serial, parallel, split and mix, two inputs or outputs), with a sentence that
  says the routing in words.
- **Every effect recognisable:** more than 500 effects, amps and cabs, most with a 3D picture, the real gear they are based on,
  what they sound like and a practical tip.
- **Every setting explained:** what it does, what each value means, and a tip for the usual case (guitar into an FRFR speaker
  or headphones).
- **Live editing that is safe:** you hear each change at once; nothing is stored until you press Save, and Undo takes it back.
- **Scenes and footswitches** side by side, so you see what each switch and pedal does in this patch.
- **Backups** of all 300 patches and the settings in one file.
- **NAM models and IRs**, from your own files or straight from **TONE3000**, converted for the pedal.
- **A demo** with a virtual pedal, to try everything without one.
- **USB or Bluetooth**, in the browser (Chrome/Edge) or as an app for **Windows** and **Android** that works without internet.

> Unofficial: not made, approved or supported by Hotone. "Hotone" and "Ampero" are trademarks of their owner and are used only
> to say which pedal this works with. Gear names describe the sound only.

## Get it

| | How | Notes |
| --- | --- | --- |
| **Web app** | [Open it](https://geppo1988.github.io/hompero-studio/app/) | Chrome or Edge on a computer or Android (Web MIDI). Nothing to install. |
| **Windows** | Installer from the [latest release](https://github.com/geppo1988/hompero-studio/releases/latest) | Windows 10/11 64-bit, works offline. Not signed yet: *More info → Run anyway*. |
| **Android** | APK from the [latest release](https://github.com/geppo1988/hompero-studio/releases/latest) | Android 8+, USB (OTG) or Bluetooth, works offline. |

Connect: save your edits on the pedal, close the Hotone software (only one program can talk to the pedal), plug in the USB
cable and press **Connect the pedal**.

Made for firmware **V1.7.0**. The app sends only requests and changes that were checked on a real Stage: unknown messages can
make the pedal stop answering until it is switched off and on, so the app refuses them.

**Ampero II** (MP-350, the floor model with the built-in pedal): recognised and editable, but not tried on one yet. The app
says so when it connects and lets you stay read only. Make a backup first, and please report how it goes.

**Found a bug?** [Report it here](https://github.com/geppo1988/hompero-studio/issues/new?template=bug.yml) (also from the
app: menu > Report a bug).

## What is in this repository

| Folder | What |
| --- | --- |
| [`app/`](app/) | The web app: plain JavaScript modules, no build step. `app/js/engine/` = MIDI protocol, LZO, patch, NAM and IR formats. Tests: `node app/test/run.mjs`. |
| [`site/`](site/) | The website: landing page, with the app under `/app` (`node site/build.mjs`). Published by `.github/workflows/pages.yml`. |
| [`windows/`](windows/) | Windows app (Electron): serves the app's files from inside, Web MIDI and Web Bluetooth. `npm install`, then `npm run dist`. |
| [`android/`](android/) | Android app: WebView with the app's files, USB and Bluetooth MIDI through Android (its WebView has neither). `build.cmd`. |
| [`GUIDE.md`](GUIDE.md) | A guide to the pedal itself: every function, in plain English. |
| [`RE/`](RE/) | Project notes: [`KNOWLEDGE_BASE.md`](RE/KNOWLEDGE_BASE.md) (protocol, findings, decisions), `docs/` (command list, chain view design, TONE3000/NAM/Bluetooth study), `tools/` (probes and tests used with a real pedal), `render/` (Blender scripts and specs for the effect pictures). |

Not in the repository: backups of the owner's pedal, copies of other projects and of Hotone's manuals and software data.

## Next

- Bluetooth works (live edits and Undo tested on a Stage); still to test over Bluetooth: backups, NAM/IR uploads, the Android app. NAM/IR uploads on the real pedal, signed release builds.
- Maybe later, if people ask for it: moving several patches at once in Reorder ([pull request 3](https://github.com/geppo1988/hompero-studio/pull/3)).
  Not now: the other patches shift, so one move can rewrite most of the pedal, one place at a time, and a connection lost
  midway (above all over Bluetooth) leaves the list half moved.
- Maybe later: custom firmware research for the Ampero family, if the app alone is not enough.

## Thanks

- [dtnprt](https://github.com/dtnprt): Ampero II web editor and protocol notes (MIT), the base of the USB code.
- [jpfaria/hotone-ampero-2](https://github.com/jpfaria/hotone-ampero-2): Stage request formats and real pedal images (MIT).
- [TONE3000](https://www.tone3000.com): models and IRs, the API, and nam-binary-loader (MIT) for the NAM conversion.
- [Oswald](https://github.com/googlefonts/OswaldFont) font (SIL Open Font License).

## Licence

MIT for this project's code, pictures and texts ([LICENSE](LICENSE)). Parts made by others keep their own licences, and the
effect list in `app/data/library.json` comes from Hotone's data and is not covered: see [app/LICENSES.txt](app/LICENSES.txt).
