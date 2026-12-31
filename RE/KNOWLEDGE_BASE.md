# Ampero II Stage — Knowledge Base

Single entry point of the Hotone Ampero II Stage (MP-380) project. The owner has the unit. All documents of this project
are in **English**. Started 2026-12-17.

**Owner priority 1:** understand every function of the pedal and use it fully. Then a dedicated app. CFW comes last.

Evidence tags: **[H]** Hotone document, **[R]** community repo (read, not tested by us), **[PC]** seen on the owner's PC,
**[I]** inference.

## 0. Current state (2026-12-17, end of day): start here

**App Hompero Studio** (`app/`, local only, not published; preview `ampero-stage-app`, port 8775; the owner uses it in Chrome).
Works on the connected pedal: all patch editing, Save with name, backup, restore of patches and settings, writing the proven settings.
Commands are tested on the real pedal; the Save, Restore and Settings **buttons** only with a fake pedal so far.

**Night 6 (owner asleep, pedal unplugged; nothing sent to the pedal):** new effect picker with a picture and a description
for every effect, amp and cab (`RE/render/`, see section "Effect pictures" below); **Undo on the connected pedal** written
(`app/js/undo.js`, unit tests pass, **not tried on the pedal yet**); TONE3000 / Bluetooth study in `RE/docs/tone3000_bluetooth_study.md`.

**Next, in this order**
1. Owner: look at the new picker and the pictures (wrong colours / models are listed in each spec file's "notes"). Undo: tested on A59-5 2026-12-18, works.
2. What the owner finds while using the app.
3. Settings without a proven command: MIDI page, USB levels, colour, brightness, dual-switch jobs, Global EQ main switch, global BPM.
   The rule "byte = id - 1" suggests their ids, but nothing is proven: ask the owner before a try.
4. Loading IR / NAM files: converters + upload images done and checked byte for byte against real Stage uploads
   (`app/test/uploads.mjs`, study doc section 5). **"NAM & IR" view done (2026-12-18)**: `js/files-view.js` + `loadFile` in app.js,
   30 NAM / 50 IR slots, Load / Replace / drop a file, name check (ASCII, 16), demo works; on the pedal `StageLink.uploadFile` opens the
   guard for that one slot only (`uploadTo`), then reads the list back and checks the name. **Never tried on the pedal**: next = one NAM
   + one IR into a slot the owner picks, owner present. Rename / delete not offered: dtnprt (0x08000002/1) and jpfaria (0x02000008/
   0x01000008) disagree on the commands. **TONE3000 integrated (2026-12-18)**: `js/t3k.js` (port of the Sonicake CFW app `lib/t3k/`: OAuth PKCE popup, TONE3000's own
   picker `prompt=select_tone` with `format=nam&architecture=2` or `format=ir`, /tones, /models, Bearer download in memory, tokens in
   sessionStorage), `t3k_callback.html` (copied from the CFW app), `t3k_config.json` (**the Sonicake CFW publishable key, reused (owner 2026-12-18: only one key per account)**, copied from the live CFW app's
   public config; the CFW sources hold only the placeholder. The owner must add `http://localhost:8775/t3k_callback.html` — later the
   GitHub Pages address — to the redirect URIs in TONE3000 settings). "TONE3000" button on every slot; creator + licence kept per slot in
   localStorage and shown under the name. `?t3kmock=1` = mock (made-up A2 model and WAV). Tests `app/test/t3k.mjs`. **Tried by the owner
   against the real TONE3000 in the demo (2026-12-18): works** ("in demo è ottimo").
5. **Owner's wishes (2026-12-17, night), details to agree:**
   - **Bluetooth code done (2026-12-18), never tried on the Stage:** `app/js/ble.js` makes Web Bluetooth BLE-MIDI look like Web
     MIDI ports, so `StageLink.connect(log, ports)` runs the same device code and guards (`frameDelayMs` 8 over BT). Spec framing in
     20-byte packets (`packSysex` / `Unpacker`, test `app/test/ble.mjs`); start card link "connect over Bluetooth" (Chrome/Edge).
     Unknown: whether the Stage offers the standard BLE-MIDI service at all, and whether it takes SysEx split over packets (the CFW
     pedals got one whole message per write). First test with the owner: connect + read only, then one live edit on A59-5.
   - **Bluetooth** (owner 2026-12-18: the app connects over BT like the Sonicake CFW app) and **TONE3000** (integrated like in the
     CFW app): analysis + plan in `RE/docs/tone3000_bluetooth_study.md`. Key fact: the Stage runs NAM A2 slim 0 natively in float
     (NAMB), the same network as our PM NAM CFW but without quantisation; Hotone's software only links to the TONE3000 site.
   - **Effect picker**: done in night 6 (owner had said "vai, fai quello che vuoi"); review with the owner.
   - "Segnali e cia": dropped by the owner (2026-12-18).
6. **GitHub Pages ready (2026-12-18), nothing published (ask first):** `app/` is the whole site (relative paths, checked from a
   sub-path), `README.md`, `LICENSE` (MIT, holder "Hompero Studio authors" until the owner picks a name), `LICENSES.txt` (+ Oswald OFL in
   `fonts/OFL.txt`, test fixtures, renders), `.nojekyll`, test fixtures copied to `app/test/fixtures` (jpfaria, MIT) so `npm test`
   runs inside the repo. `data/library.json` kept with an exclusion note, as dtnprt does with the same data on his Pages site.
   On publishing: register `https://<user>.github.io/<repo>/t3k_callback.html` on TONE3000.

7. **2026-12-18 (day):** start screen = central card like the CFW app (Connect / Try the demo / Open a file); About page
   (`app/js/about.js`: version 0.1 alpha, connection, credits, licences, REPO empty until published); 9 acoustic body renders
   (`RE/render/acoustics_ampero.py`, `render_aco.ps1`, `app/img/aco/`, 32 samples) → 377 of 517 effects with a picture; expert review
   of all spec texts (20 `about`/`tip` fixes, every `basedOn` confirmed, open doubts in each spec's `notes`), effect_info rebuilt.
   Owner asked about APK + Windows installer instead of a PWA: Android WebView has no Web MIDI / Web Bluetooth, so Android = TWA of the
   published site (needs the PWA manifest + offline), Windows = Electron installer; proposed order PWA → TWA → Electron, plus a landing
   page at the Pages root with the app under `/app/`. Waiting for the owner's go.

8. **Offline apps (owner 2026-12-18: "windows app e android che funzionino offline"):**
   - **Windows = Electron** in `windows/` (`npm run dist` → `dist/HomperoStudio-Setup-0.1.0.exe`, 128 MB, NSIS per user, unsigned).
     `copy-app.mjs` copies `app/` (minus tests) to `web/`; `main.js` serves it on `http://localhost:47808` (fixed port, so the TONE3000
     return address is `http://localhost:47808/t3k_callback.html`, to register), grants midi/midiSysex/bluetooth to that origin only,
     Web Bluetooth chooser (4 s scan, dialog if several), TONE3000 popup as child window, other links in the system browser.
     `npx electron selftest.js` (or the packaged exe with HOMPERO_SELFTEST=1) checks MIDI SysEx, files, demo, screenshot: PASS
     unpacked and packaged. Installer not run on this PC; real pedal not tried.
   - **Android** in `android/` (`build.cmd` → `dist/HomperoStudio-0.1-debug.apk`, 8.1 MB, debug-signed, `io.github.hompero.studio`,
     minSdk 26): WebView + WebViewAssetLoader (`https://appassets.androidplatform.net/`, files copied from `app/` at build, shim
     injected first), `navigator.requestMIDIAccess` via MidiManager (SysEx rebuilt in Kotlin), `window.HomperoBle` = Android BLE MIDI
     with a chooser, file picker, blob downloads saved via SAF, TONE3000 window in-app (register
     `https://appassets.androidplatform.net/t3k_callback.html`; Google sign-in likely blocked in WebViews). Kotlin tests 11/11, shim
     tests 9/9 (`node android/test/shim.test.mjs`). No emulator here: nothing run on a phone yet. Release keystore = owner's, later;
     before GitHub move the `.gradle/uds` line from `android/gradle.properties` to the user-level file.

9. **Landing page (owner 2026-12-18: landing as home, app under /app, apps to download):** `site/` = Pages root (`index.html`,
   `landing.css`, `landing.js`, `img/` demo screenshots + icon; README there). `node site/build.mjs` copies `app/` → `site/app/` and the
   newest installers → `site/downloads/` (gitignored) and writes `site.json`; with `repo` set, downloads come from GitHub Releases
   (Pages max 100 MB per file, the exe is 122 MB). Preview: launch config `hompero-site` (:8776). Checked desktop 1440 + phone 390,
   no 404s, /app/ demo works, APK served. Not published.

10. **PUBLISHED 2026-12-18 (owner "Sì, pubblica"):** repo https://github.com/geppo1988/hompero-studio (commit 58fb933 on main,
   author geppo1988 noreply), site https://geppo1988.github.io/hompero-studio/ (Pages from Actions), release v0.1.0 (latest, not
   prerelease, so `releases/latest/download` works) with the exe + APK. The AmperoStage2 folder is the repo. Root `README.md` (intro: make setting up the pedal as easy as possible), `LICENSE` (MIT,
   geppo1988 and contributors), `.gitignore` keeps out backups/, previews/, promo/, RE/refs, RE/firmware, RE/analysis (Hotone text),
   render outputs, builds. 441 files, 8.7 MB, scanned: no personal paths/names/tokens (render scripts now use env BLENDER /
   PEDAL_LIB, KB credentials note made generic, android gradle.properties without the user path). `.github/workflows/pages.yml`
   runs the tests + `site/build.mjs` and deploys `site/`. `site/site.json` repo set → download buttons = latest release assets
   `HomperoStudio-Setup-0.1.0.exe`, `HomperoStudio-0.1-debug.apk`. Android build: Gradle file watching misses changes on
   SynologyDrive, use `build.cmd --no-watch-fs`.

11. **2026-12-18 (afternoon), pedal attached, owner busy: read-only checks only, nothing written.**
   - Active patch A60-1 "9CORE SOLDANO" differs from the 12-17 backup in 3 bytes: footswitches 1/2 = Scene 1 / Scene 2
     (codes 27, 28; were 255) and byte 43 (32 -> 0). Saved or not is unknown (reading another patch would drop it): copy in
     `backups/edits/A60-1_edited_2026-12-18T1327.bin`. **Do not leave A60-1 without the owner's OK.**
   - Settings pages 1, 2, 3, 6, 10 equal to the backup. Page 7 bytes 8-11 (00000000 -> 28a30120) and page 8 byte 7 (4f -> 29)
     changed: none of them is a setting the app shows or writes (unknown, maybe live values).
   - NAM list empty (30 free slots), IR names all "User IR n": any slot is free for the first upload test.
   - **Windows app on the real pedal: works over USB** (`npx electron selftest.js pedal` = start without demo, press Connect,
     read only): port "Ampero II Stage MIDI", SysEx OK, "Live, V1.7.0", A60-1 shown with its chain, patch list read.
   - **Bluetooth:** a 12 s BLE scan from the PC finds no Ampero: BT CONTROL is off (it turns off at every power-up, GUIDE.md).
     Next: owner turns on Bluetooth > CONTROL, then scan again (look for the BLE-MIDI service) and connect read only.
   - **Undo works on the pedal (owner OK to leave A60-1; its edits were already saved, A60-1 came back byte for byte).**
     `RE/tools/undo_test.mjs A59-5 --leave A60-1 <copy>`: 11 live changes (add drive, gain, off, add Ping-Pong, swap, FS job, knob
     job, volume, scene name, Serial, replace a model), each read back, then undone one by one with `undo.js`: 7 exact, the 4 on
     added blocks 'scene' (as designed). End state = empty A59-5 except 2 bytes: the on/off byte of the 2 removed slots is 1 on the
     pedal (was 0); an empty slot, nothing heard. Stored A59-5 unchanged (nothing saved). Two app fixes found and made:
     `edit.js` effect(): the pedal sets the values the new model does not use to 0 (the app kept the old ones);
     `undo.js`: unused routing floats are NaN on the pedal, now compared as equal (it tried to send NaN and stopped; nothing sent).
     Scene name: the pedal ends a shorter name with 0 and keeps the old letters after it (same name shown). Pushed (e2bedfa).
   - **Bluetooth, owner turned CONTROL on (USB still plugged in):** the Stage advertises as **"Ampero II Stage BLE"** with the
     standard BLE-MIDI service 03b80e5a… (+ 0x8001 in the advert, not in GATT); GATT: one characteristic 7772e5db… (write without
     response, notify, read), MTU 517, connect without pairing. **But no answer at all:** no notification to the app's first request
     (0x03000005) or to the Hotone identity request, framed as 20-byte BLE-MIDI packets, one BLE-MIDI packet, or raw SysEx; a read
     only gives back the last value written. Tools: scratch `ble_bridge.py` + `bt_read.mjs` (the app's ble.js + link.js through bleak,
     requests only). Electron's Web Bluetooth chooser saw no device in the selftest (to look at). To try with the owner: USB unplugged
     (maybe the pedal answers on one port only), Windows pairing (maybe notifications need bonding), the Hotone phone app over BT to
     see that BT control works at all.

12. **Update notice in the native apps (owner 2026-12-18: "come facevamo per CFW"), centred popup on a blurred dark background:**
   `app/js/update.js` (+ `test/update.mjs`). Feed = the site's `site.json` (https://geppo1988.github.io/hompero-studio/site.json):
   `version` + per app `name`, `bytes`, `sha256` (`site/build.mjs` writes them from the built files; the 0.1.0 values are the
   release assets' digests). Download URL = `github.com/<repo>/releases/download/v<version>/<name>`, so **every release tag is
   `v<version>` and its assets keep the names in site.json**. Check 5 s after start, then every 6 h; "Later" = until the next
   start or a newer version. Windows (`preload.js` exposes `hompero.version/installUpdate`, `main.js` `updates()`): downloads in
   the app with progress, refuses other URLs, checks size + sha256, starts the setup, quits (`selftest.js update` = dry run with
   the real 0.1.0 setup: PASS, wrong sha and wrong URL refused). Android: opens the APK URL in the browser, Android installs it over
   the app (needs a higher `versionCode` and the same signing key: debug key of this PC until the owner's release key).
   **The 0.1.0 apps already out have no notice: it starts working from the first app with this code.**
   **0.1.1 released 2026-12-18 (owner "si release apps incluse")**: update popup + Undo fixes; Windows 0.1.1, Android versionName
   0.1.1 / versionCode 2 (debug key of this PC); feed site.json version 0.1.1 with both sha256. Next release: bump
   windows/package.json, android appVersion + versionCode, about.js VERSION; build both; `node site/build.mjs`; draft release
   v<version> with the two files, push, then publish the draft (so the feed never points to missing files).

13. **"Select a device" popup (owner 2026-12-18: no device list for BT or USB; "like CFW")**, commit e4588f0, not released:
   `app/js/device-picker.js`: USB / Bluetooth switch, Rescan, Cancel. USB = Web MIDI ports paired by name, Ampero first
   (`pairPorts`). Bluetooth: in the Windows app Chromium's scan results go to the page (`main.js` `bluetoothChooser` ->
   `hompero:bt-devices`, pick -> `hompero:bt-choose`); in a browser / Android their own chooser opens from a button. Filters: BLE-MIDI
   service or name prefix "Ampero". Tested in the Windows app with the real Stage (`selftest.js picker`, port 47809 beside an open
   app, no single-instance lock in self-tests): USB row "Ampero II Stage MIDI · in + out" connects and reads A60-1; BT list shows
   "Ampero II Stage BLE"; **BT connect: GATT opens but no answer** (same as bleak) -> research running (Hotone BLE protocol).
   **BLE research (agent, 2026-12-18):** Hotone's own Stage app (Android V1.2.2, decompile notes in `AmperoII/RE/refs/projects/
   RenatoValentim_ampero-ii-usb/PROTOCOL.md` and dtnprt FORMAT.md §6.1) uses exactly this service/characteristic and the same
   `F0 21 25 4D 50` frames, plus a BLE reliability layer (per-chunk acks `SendTransRSP`, retransmit requests, transType 0x13) whose
   bytes are unknown. No public project does SysEx over BLE with Hotone. Our app already sends the HANDSHAKE (keepalive-style frame)
   first. To try with the owner, in order: power-cycle the Stage (a bad frame can silence SysEx until then), CONTROL on, **USB
   unplugged**, Hompero/Hotone software closed; watch the BT icon (flashing = waiting, solid = connected); Global > MIDI: MIDI IN
   SOURCE Mixed (not USB Only); `RE/tools/ble_listen.py` (sends nothing) while pressing footswitches; then connect again. Last resort:
   HCI snoop log of Hotone's phone app on the owner's phone. 0x8001 in the advert = probably a Hotone marker.
   Note: the earlier "no device seen" in the Electron self-test came from the owner's installed app holding port 47808 + the
   single-instance lock, not from Bluetooth. Ampero II study: `Sonicake CFW/AmperoII/RE/KNOWLEDGE_BASE.md` (MP-350); device
   profile work on branch `ampero2-profile` (worktree `../AmperoStage2-profile`).

14. **Ampero II profile merged into main (owner OK, fast-forward to b31c134), checked 2026-12-18, not pushed:** unit tests all
   pass (incl. `test/profile.mjs`); browser: Stage demo unchanged (5 scenes, 60 banks), `?demo=ampero2` = 4 scenes, 75 banks,
   4 footswitches, EXP 3 (jack), phone 390 no overflow, no console errors; real Stage: `undo_test` + `live_test` + `live_test
   --jobs` same results as before (only the known 'loose' split/mix steps differ), stored A59-5 unchanged; Windows app (merged):
   popup -> USB connect "Live, V1.7.0"; Android build OK (`android/dist/HomperoStudio-wip-debug.apk`).
   **The owner has no Ampero II** and decided (2026-12-18) to unlock it anyway: `AMPERO2.live = true, tested = false`. On
   connect the app asks once ("not tested yet", backup first) with *Edit anyway* or stay read only (`link.editing = false`);
   the Stage (`tested: true`) gets no question. Users with an Ampero II report via GitHub issues.
   Browsers kept old JS modules after the files changed (localhost:8775 showed the Stage in `?demo=ampero2`): `site/build.mjs`
   now stamps every module import, app.js/app.css and the two data files with `?v=<hash of the app files>`.
   **Report a bug**: landing (nav + footer), app menu, About, README -> `issues/new?template=bug.yml`
   (`.github/ISSUE_TEMPLATE/bug.yml`: pedal, firmware, app, version, connection). Released as **0.1.2** (versionCode 3).

15. **Bluetooth works (2026-12-18).** The Stage takes plain BLE-MIDI (CC 60 turned the tuner on) and answers our SysEx over
   BLE once two things change, both only when `dev.bluetooth` (USB untouched):
   - **serId (byte 5) counts 1..126 per message.** The Stage drops a message whose serId equals the previous one (a resend),
     so with a fixed 0 only the first message after connecting got through (that was CONNECT). Measured with
     `ble_hotone*.py` probes: same request with serId 0 after a serId-0 session = silence, serId 5 = answer.
   - **No USB start-up** (CONNECT + 5x handshake): Hotone's phone app starts straight with the firmware request.
   - The pedal confirms every message with kind **0x14** (same serId, offset = total, no data) and may ask to resend from an
     offset with **0x13**: both are kept out of the reassembler. We confirm each complete answer with 0x14 (echo of its
     module byte, offset = total).
   Checked: Windows app -> picker -> Bluetooth -> "9CORE SOLDANO", "Live, V1.7.0"; `BLE=1 undo_test` and `live_test` on A59-5
   = same results as USB. **First NAM + IR uploads ever, over Bluetooth** (`upload_test.mjs 30 50`, owner's slots): red01.namb ->
   NAM 30 "HS NAM test" in 7.1 s, ir_normalized.wav -> IR 50 "HS IR test" in 7.7 s, both confirmed by the lists read back.
   Not yet tested over BLE: save, backups, the Android app. Source: Hotone's official Android app V1.2.2 (res.hotoneaudio.com, owner OK), decompiled with
   blutter outside the repo (`C:\Users\d.dandrea\re_tools`); only behaviour noted here, no Hotone code copied. Their app
   writes with response, one whole frame per write (MTU 517, 240 stream bytes per frame, ~100 ms between chunks), checksum
   byte = `(cmd >> 16) & 0xFF`; the Stage also accepted our 20-byte BLE-MIDI packets, write without response and our checksum.

16. **MODE and Global EQ switch (2026-12-18, tested on the Stage over Bluetooth).**
   - MODE: the app's MODE footswitch now also sends **CC 28** (Hotone MIDI list: 0-63 Patch, 64-127 Stomp) as a plain control
     change (`dev.controlChange`, only CC 28 allowed; BLE: one packet `80 80 B0 1C vv`). The owner saw the pedal switch.
     The pedal pushes **0x00080003 u32 1 = Stomp / 0 = Patch** at every mode change (was mislabelled NAME_EDIT): the app follows
     it (`mode` event), so pressing MODE on the pedal moves the app too. No known GET: at connect the app view may differ.
   - Global EQ main switch = float 0 of page 3, its **own command 0x00030001 u32 0/1** (Hotone app `GlobalModel.setEQSwitch`,
     kind 0x12). Before, the card treated it like a byte setting: no id -> "Change this one on the pedal", nothing sent.
     `eq_switch_test.mjs`: on -> off -> on, read back each time. Backups restore it too (`settingChanges` -> `eq.main`).

17. **Settings from the Hotone app (2026-12-18, all tried on the Stage over Bluetooth).** Each setting card of the Hotone app
   calls `globalDataSingleParamChange(cmd)`: cmd = page << 16 | id, payload 1 byte (page 7 ids 1-3: `[n, 0, value, 0]`).
   Byte in the page = id - 1, also on page 6 (USB channel = byte 2, BT channel = id 9 = byte 8: jpfaria's [1..3] was a guess).
   `settings_test.mjs hotone`: 23 settings, each changed only its own byte and was put back. Global EQ: output 0x00030003 u32
   (0 unbal., 1 bal., 2 all; float at byte 144 of page 3), volume = field 30 (0-100) via 0x00030002 (`eq_switch_test.mjs`).
   48V (R) = page 1 id 0x0A, tried 2026-12-18 (on, then off). No command in the Hotone app for: language, global tempo,
   PATCH FS FUNC, drum page, calibrate. Backups restore every writable setting.
   Ampero II: writable too with `IDS_AMPERO2` (globals.js): the same ids (Hotone's app is one code base, package `mp350`),
   confirmed by RenatoValentim/ampero-ii-usb (captures of a real MP-350): + GROUND LIFT 1/5, no BT, no LED strip, one EXP/CTRL
   jack on page 7 (type byte 0, single 1, dual 2-3, PATCH FS FUNC 0x70005 u32 byte 7, GLOBAL TEMPO byte 8). Not tried by us.

**Rules agreed with the owner:** tests write only to patch **A59-5**; never send factory reset 0x05000006; only proven ids and values;
leaving a patch loses its unsaved edits, so ask first. App and documents in English, chat in Italian.

**Pedal as left:** patch A60-1, all settings as before the tests, A59-5 empty. The owner's unsaved edit of A60-1 (first effect off in scene 2)
was dropped with their OK; copy in `backups/edits/A60-1_edited_2026-12-17T2055.bin`.

**Test tools** (`RE/tools/`, run with node, Chrome disconnected): `live_test`, `save_test`, `restore_test` (A59-5), `reorder_test` (A59-5 + A59-4), `settings_test`, `setting_probe`,
`settings_restore_test`, `page_watch` (read only). All go through `midi_bridge.py`, which has its own whitelist.

## 1. Folder layout

| Path | Content |
|---|---|
| `../GUIDE.md` | **Practical user guide, task-oriented (owner priority 1)** |
| `refs/manual/` | Official PDFs + extracted text: manual V1.5.1 and V1.7.0, effect list V1.7.0, MIDI list V1.0.2 (still the newest for the Stage, checked 2026-12-17), drum list V1.0.4 |
| `refs/projects/` | Source snapshots of community repos, for reading only (no `.git`). Not our code |
| `refs/photos/` | Empty: no Stage internal photos found |
| `firmware/` | Empty: firmware not downloaded (ask the owner first) |
| `docs/` | `stage_commands.md` (commands, tests), `chain_view_design.md` (app design) |
| `tools/` | Test and backup tools, see section 0 |
| `../app/`, `../backups/`, `../previews/` | The app, pedal backups, screenshots |

## 2. Device facts

- 12 slots (2 chains × 6), 300 patches, 5 scenes, 60 s stereo looper, 100 drum rhythms. [H]
- 24-bit / 44.1 kHz, 5" 800×480 touch screen, USB audio 8×8, Bluetooth 4.2 audio + BLE MIDI, Wi-Fi. [H]
- 50 user IRs (1024 / 2048 points), 30 Sound Clone, 30 NAM (A2, Lite format). [H]
- USB ids on the owner's PC: `84EF:0053` (MIDI) and `84EF:0052` (audio, plus a "Hotone Audio DFU" interface). The audio
  and DFU interfaces showed status *Error* in Windows; cause not investigated. MIDI is OK. [PC]
- Latest firmware on Hotone's site: **V1.7.0** (2026-07-22, needs Ampero II Software V1.5.1). Earlier: 1.6.5, 1.6.4, 1.5.1,
  1.4.1, 1.3.3, 1.2.1, 1.1.0, 1.0.x. [H] The owner has V1.7.0.
- Official editors exist for Windows, macOS, iOS and Android. [H]

### Hardware

Ampero II **Stomp** (MP-300): ADSP-21573 (2× SHARC+ + ARM) + NXP i.MX RT1052, per earlier research in
`../../PocketMaster/RE/docs/mini_multifx_landscape.md`. Our older notes list the same chips + XU210 for the Stage, without
a teardown behind it. **Stage chips are unconfirmed.** The FORMAT.md author also places an ESP32 (Bluetooth) in the Stage,
from the Android app code. [R]

A teardown video of an "Ampero II" exists (VTR Effects, youtube.com/watch?v=VzWcWAVc4fo): model and contents not checked.
No FCC filing of the MP-380 found.

## 3. Manual V1.5.1 → V1.7.0

NAM module; tuner Hi-Prec mode and Link VOL; Tuner and Looper as footswitch jobs; expression Auto-OFF with OFF Time.
Effects added in V1.6.4 per Hotone's news post: Limiter, Bass Line, Pitch Shift HQ, Vocal Harmony, four PRE AMPs, Feedback,
Velvet Verb HQ. V1.6.5 is a stability fix.

Release notes (V1.7.0 PDF): NAM module = V1.7.0; Auto-OFF, Tuner / Looper footswitch jobs, Hi-Prec and Link VOL = V1.6.4.

### Hotone PC software 1.5.1: "credentials expired" in the Community

Data in `%APPDATA%\com.hotone.mp380\Ampero II\shared_preferences.json` (Flutter). The saved login token (`flutter.token`,
JWT) can expire and still be sent, which gives this message. The file also stores the password: never copy, print or share it. **Fix, confirmed by the owner 2026-12-17:** close the app, remove only `flutter.token`, reopen and log in.

### Full device backup (PC software 1.5.1, strings in `data/app.so`)

A "Machine Backup" module exists (`Views/Global/MachineBackup/`), cloud only: the first run uploads everything, later runs
only changes; it walks numbered data "types" (meaning not known) and uploads a final JSON. The owner does not find it in
the menus (2026-12-17); why is not known. The manual says "all data, including global settings", with no item list.
Patch export warns that NAM and third-party IR files are not exported. A local full backup = candidate first app feature.

## 4. Community projects

| Project | Device | Content | Licence |
|---|---|---|---|
| **jpfaria/hotone-ampero-2** | **Stage V1.7.0** | Protocol measured on a real Stage, Python CLI (macOS) | MIT |
| **dtnprt/ampero2-com-re** | Stomp | `tools/FORMAT.md` (German): SysEx, presets, firmware container, IR / NAM upload | MIT + exclusions |
| **dtnprt web editor** (`dtnprt.github.io/ampero`) | Stomp, Stage branches | Full Web MIDI editor, plain JS, `?sim` simulator | MIT, except the effect data from Hotone |
| Daniellopezluis/ampero2-forge | All three (claimed) | Python / MCP server, backup scripts, DSP check | MIT per its README |
| davidjaneiro92/ampero-prst-research | Stage | `.prst` format study (Portuguese) | none |
| koschrys7/chrysiko-remote | Stomp | Phone remote | none |
| xCONEx/VLTN-Tone-Studio-ampero | Stomp | Desktop editor (beta), not downloaded | GPL-3.0 |
| maxsuelslima/ampero2-reverse-firmware | Ampero II (MP-350) | "Open firmware" plan, no working firmware. Docs kept | MIT |
| **Dubshift** (dubshift.dev) | Stomp, Mini | Working custom firmware. **States that the Stage is not supported** | closed |
| FredLabWorks/ampero-ii-stage-releases | Stage V1.7.0 | Third-party firmware patcher, seen in search results; **repo now 404** | ? |

`refs/projects/maxsuelslima_docs/` **is not reliable**: placeholder USB ids (`1234:5678`), a CRC32 claim and a memory map
that conflict with the verified HTFW facts in FORMAT.md. Do not build on it.

## 5. Protocol (short; details in the repos)

- SysEx `F0 21 25 4D 50 …`, nibble-encoded, LZO1X payload. Same USB vendor (84EF) as our other devices. [R, PC]
- Covered on a real Stage by jpfaria: patches, scenes, knobs, block on/off, models, scene names, tempo, volume, footswitch
  jobs, quick knobs, expression targets, patch MIDI, many globals, global EQ, NAM / IR / clone upload. [R]
- Not captured there: chain topology, expression range / curve, some globals. dtnprt documents routing and expression
  range for the Stomp. [R]
- Stage patch image: 7701 bytes (7705 with the patch number), 5 scenes × 12 slots × 25 floats. [R]

### Safety rules for any tool of ours

1. A wrong id or value can **silence the pedal's SysEx until a power cycle** (seen 3 times by jpfaria).
2. Reading a patch by index **switches the pedal to it** and loses unsaved edits (dtnprt, on a Stomp).
3. Global writes one at a time, only documented values, then read back.
4. Input source left on USB 3/4 makes the patch silent: always restore it.
5. Close Hotone's editor first (Windows MIDI ports).
6. Full preset backup before the first write.
7. **Patch-wide changes only in scene 1.** A new effect sent over SysEx while the Stage plays scene 3 stops its firmware:
   "Record the error and restart", `SceneNum == SCENE_1`, `PresetInterface.c` line 2279, V1.7.0; Patch and Stomp mode alike
   (owner, 2026-12-19, twice, with app 0.1.5). The app now sends patch-wide messages (link.js `WIDE`: effect, order, quick knobs,
   footswitch jobs, EXP targets, I/O, split/mix, routing) in scene 1 and goes back. Tested on A59-5 with
   `RE/tools/scene1_hop_test.mjs`: scene 3, Digital Octa in and out, no crash, scene 3 kept (PASS 2026-12-19). Only the effect
   message is proven to crash; the others go through scene 1 to be safe.

## 6. Dedicated app: assessment

Feasible without touching the firmware: most of the protocol is known and MIT-licensed. The existing web editor is
complete but follows Hotone's structure, so it does not solve the owner's problem (knowing *how* to do things).

Where ours would differ:

| Idea | Why |
|---|---|
| **Task wizards** (scenes, wah/volume, 4-cable, two outputs, re-amp) | The manual explains menus, not goals |
| **One-page patch view**: chain, scenes × blocks grid, footswitches, expression together | The pedal spreads them over 3 views |
| **Scene compare**: differences from scene 1 | Only a colour on the pedal |
| **Patch doctor**: gate side chain, USB source, muted outputs, lost targets, mono after stereo | Finds "no sound" causes |
| **Move a block without losing assignments** | The pedal resets quick knob and expression targets |
| **Backup / library / search by effect** | 300 patches |

Open: new app or a module in the Sonicake CFW app; reuse of dtnprt code (MIT); effect names come from Hotone data.

### App (first version built 2026-12-17; present state in section 0)
Folder `app/`, name **Hompero Studio** (owner, 2026-12-17; no trademark check done). Plain JavaScript, no build step, made for GitHub Pages.
- Engine copied from dtnprt (MIT) in `app/js/engine/`; decoder, chain view, checks, globals and UI are ours.
- Design and patch layout: `docs/chain_view_design.md`. Commands, Stage vs Stomp: `docs/stage_commands.md`.
- `link.js` lets only the proven messages through. Run the checks with `node app/test/run.mjs`.
- Local preview: launch entry `ampero-stage-app` (port 8775), `?demo` opens the demo.
- `app/data/library.json` is built by `tools/build_app_library.py` from Hotone's data: decide about this before publishing.
- Rebuild the request references with `tools/make_get_vectors.py`.
- The dtnprt editor must not be used to write to a Stage: several offsets are for the Stomp.

### Effect pictures (night 6, 2026-12-17/18)
Same method as the PocketMaster CFW app: real look minus logos, our model name only, Blender with `pedal_lib` from
`PocketMaster/RE/cfw/design/img/pedal_render` (read only, never changed).
- Specs `RE/render/specs/*.json` (one entry per Hotone effect: basedOn, about, tip, picture shape and colours; doubts in each file's `notes`).
  `cabs.json` is the master for cabs: do not regenerate it.
- Scripts: `pedals_ampero.py` (generic shapes: stomp sizes, round, wedge, treadle, graphic EQ, rack, tape, rotary), `amps_ampero.py`
  (PocketMaster amps + `ampero_amp_models.py`), `cabs_ampero.py`, `speakers_ampero.py`. Runners `render_fx.ps1` (24 samples),
  `render_amps.ps1` / `render_cabs.ps1` (32 samples), all -t 3, BelowNormal. One picture again: `REDO=1` + its key.
- `to_webp.py <fx|amp|cab|spk> <out dir>` crops and writes `app/img/<kind>/<key>.webp`; then `build_info.py` writes `app/data/effect_info.json`
  (a picture is listed only if its webp exists). `sheet.py` makes contact sheets.
- State 2026-12-18: 172 effect pictures, 58 amps, cabs and speakers rendered; the 9 acoustic-body sims (`aco/*`) have no model yet and show
  the category icon. About 5 MB of webp in `app/img`.

## 7. Custom firmware: assessment

- For the **Stomp** V2.5.0, the container is LZO without encryption, with CRC-16 checks only [R], and Dubshift shows that
  modified images run on that model. The Stage container has **not** been examined by us.
- No public Stage custom firmware is available now. Update-mode keys and recovery for the Stage are unknown.
- Different architecture from our MVsilicon devices: almost nothing of the current CFW can be reused.
- Owner rule: no extra hardware for recovery. So no flashing before the recovery path is known.

Order: guide > app > firmware study (offline, read-only) > decide.

## 8. Open questions

1. (answered: V1.7.0)
2. The owner plays through an **FRFR speaker or headphones** (2026-12-17). Has an expression pedal with a toe switch (Hotone Ampero II Press, per the owner, "mi pare"; manual in `refs/manual/`). External switches: not known.
3. Which functions are unclear in practice: they decide the first wizards.

## Diary

- **2026-12-17** Project created. Manual V1.5.1 read in full, V1.7.0 by differences; MIDI list read; effect list read in
  part, names and counts from the editor data. GUIDE.md written. Community repos surveyed. Nothing sent to the pedal.
- **2026-12-17 (evening)** App 0.1 built and checked in demo, desktop and phone. Commands re-checked against the Stage captures.
  Nothing sent to the pedal yet.
- 2026-12-17: app redesigned as hardware (third version, owner: "bellissimo"). Name Hompero Studio, new logo. The demo is fully editable (`js/edit.js`, `js/controls.js`), a connected pedal stays read only. Screens in `previews/v3_*`.
- **2026-12-17 (night): first contact with the owner's pedal**, read only. Firmware V1.7.0, USB 84EF:0053. `RE/tools/stage_pull.mjs` (app code + `midi_bridge.py`,
  winmm) read 300 patches, 9 global pages and the name lists in 62 s with no error; the active patch came back. Backup: `backups/2026-12-17_first/` (ZIP + raw
  reads). `verify_backup.mjs`: ZIP = raw reads, names = name list, every effect code known, our layout decodes all 300. 135 patches are listed with content.
  Empty NAM and Sound Clone lists, 50 user IR slots with default names. The IR files themselves are not read.
- Learned: with Sync on, Time / Rate hold a note index 0-10 (1/1 1/2 1/2D 1/2T 1/4 1/4D 1/4T 1/8 1/8D 1/8T 1/16; 4, 5, 7, 8 confirmed, the rest from the manual
  order). The app reads this with `asRead()` in library.js. The app opens a backup ZIP as if it were the pedal (`BackupLink`), changes stay in the page.
- The built-in browser of Claude refuses Web MIDI: use Chrome / Edge for a live connection in the app.
- **2026-12-17 (late): first live edits on the owner's pedal**, on the empty patch A59-5, not saved, stored patch checked unchanged. See "Tested on the
  owner's Stage" in `docs/stage_commands.md`. The app now edits a connected pedal live: knobs, on / off, effect choice, scenes, volume, tempo, scene names.
  Not possible yet on the pedal: save, undo, patch name, moving blocks, routing, footswitch / knob / EXP jobs, settings. Not yet tried in Chrome with the pedal.
- A60-5 is **not** empty (9CORE patches: A59-1, A60-1 to A60-5). Empty test patch agreed with the owner: A59-5.
- **2026-12-17 (night, 2)**: moving blocks, routing, footswitch / knob / EXP jobs now work live too (tested on A59-5). Still missing on the pedal: save, undo, patch name, settings. The owner used the app in Chrome with the pedal: the connection works.
- **2026-12-17 (night, 3)**: Save works on the pedal (tested on A59-5). The app has a Save button with name and confirmation; `link.savePatch` can write only the active patch. Still missing on the pedal: undo, settings, restore of a backup.
- **2026-12-17 (night, 4)**: Restore from a backup works (tested on A59-5 with copies of A01-2 and A02-2, then emptied again). App menu: Restore from a backup; each patch is read before it is replaced and checked after. The copies of the replaced patches live only while that window is open. Not restored: settings, IR, NAM. Still missing on the pedal: undo, settings.
- **2026-12-17 (night, 5)**: settings can be changed on the pedal and restored from a backup (inputs, outputs, EXP/CTRL jacks, display mode, bank select, auto cab, global tempo switch, USB output of the jacks, Global EQ bands). Five page 1 settings were read from the wrong byte before: fixed. Still missing: undo on the pedal, and the settings without a proven command.
- **2026-12-17 (night, 6)**, owner asleep, pedal unplugged. **Effect picker**: a click shows a card with a 3D picture, "Based on", a short text in our own words
  and a tip; "Use …" or a double-click puts the effect in. Data `app/data/effect_info.json` (built by `RE/render/build_info.py` from `RE/render/specs/*.json`,
  written by 5 agents from the Hotone Effect List, uncertain models marked "(?)" and listed in each file's "notes"). Pictures `app/img/{fx,amp,cab}/*.webp`
  from Blender (`RE/render/pedals_ampero.py` generic shapes from the specs, `amps_ampero.py`, `cabs_ampero.py`; PocketMaster `pedal_lib` reused;
  `to_webp.py` crops and converts). **Undo on the pedal**: `undo.js` compares the patch with the one before the change and sends the live changes back,
  only if the result is exactly the patch before ('exact'), or the same in the scene that plays when a block was put back ('scene': its other scenes then
  follow scene 1, as on the pedal). Refuses changes made in another patch or scene. Unit tests in `app/test/run.mjs`; not tried on the pedal.


- **2026-12-20**: app 0.1.8 (reorder patches/banks, put a .prst file on the pedal) tried on the Stage with `RE/tools/reorder_test.mjs A59-5 --leave A01-1`,
  owner's OK for A59-5 **and A59-4** (both empty): a real patch (A01-1 of the 12-17 backup) into A59-5, swap A59-5 <-> A59-4 with the app's
  `applyPlan`, `putBack`, A59-5 empty again: **PASS**, all 300 names as before. One write + check ≈ 1.1-1.2 s over USB.
  `midi_bridge.py --write-to` now takes a list (`293,294`). **A written place is never byte-identical**: the pedal sets section 1 byte 0 to 3
  (empty factory place: 2) and three unused bytes of section 2 from 255 to 0; `samePatch` already ignores exactly these. A59-4 and A59-5 now carry
  those bytes; their content (empty, name "Empty") is the same.

- **2026-12-31**: GitHub issue 1 (sebastien-ashm): "Put a patch file" refused the .prst files of Hotone's software. True: they leave out the
  auto-off data of section 7 (Stage 7605 bytes instead of 7701, Stomp 5004 instead of 5068). Older files (six "9CORE" ones on the owner's PC, 7472) also have
  6 counts in section 0, no scene names, no section 9. `completePatch` (profile.js) fills the gaps with what all 300 patches of the owner's Stage
  hold (auto-off 0, 600 ms, "Scene n", MIDI ff 00 00). Tests `app/test/shortprst.mjs`; real files tried in the demo, **not on the pedal yet**.
  The 2026-12-20 PASS used a backup patch (already 7701), so it did not show this. Restore text corrected: MIDI, USB levels and colours ARE restored.

## 18. One platform for Stomp, Ampero II and Stage (firmware check, 2026-12-19)

Unpacked Ampero II V1.4.0 (MP-350) and Stage V1.7.0 (MP-380) with dtnprt's `ampero_fw.py`; Stomp V2.5.0 (MP-300) sizes from FORMAT.md. [F]

| | Stomp V2.5.0 | Ampero II V1.4.0 | Stage V1.7.0 |
|---|---|---|---|
| ARM (section 0x00) | 0x458000, NXP i.MX RT1052 | 0x45F000, `MIMXRT1052` | 0x4B6000, `MIMXRT1052` |
| DSP (section 0x10) | 0xB14B34 | 0xB14D04, `MP-300_DSP_Main_Core1/2.dxe` | 0xB14CDC, `MP-300_DSP_Main_Core1/2.dxe` |
| Factory IR (0x01) | 0x3C3C0 | 0x3C3C0 | 0x3C3C0, same SHA-1 as Ampero II |
| ESP32 (0x20/0x21) | none | none (ESP32 strings in the ARM code only) | ESP-IDF v4.4.8 DFU + app (Bluetooth) |

The DSP code of the Ampero II and Stage is the **Stomp's DSP build** (file names say MP-300): two-core CrossCore `.dxe`, so a
dual-core SHARC+ (ADSP-2157x family [I]). Same ARM MCU in all three. The Stage only adds the ESP32 Bluetooth module, more
footswitches/scenes and its own front panel. Chips still not seen on a board [I].

**Stomp profile in the app (2026-12-19, not tried on a Stomp):** `STOMP` in `app/js/profile.js` (descriptor 3 2 12 2 3 3 1 1 3 6,
3 scenes, 3 footswitches, footswitch section 8 B, 100 banks of 3 named A00-1 … A99-3, section 7 = 8 expression targets: 178 B
on the device, 114 B in a file). The five dtnprt preset files decode as Stomp patches (test `app/test/profile.mjs`). Safety from
dtnprt: patch footswitch jobs only Ctrl n of that switch or Scene 1–3 / Tap / EXP 1/2 / Bypass / Tuner / Looper / Off; no edit
while the pedal is in scene 4/5 (the app asks the scene before each burst of live messages). Settings: `IDS_STOMP` in
`globals.js`; MIDI IN SOURCE left read only; backup skips page 0.
