# TONE3000, NAM, IR and Bluetooth: study (2026-12-18, nothing built, nothing sent to the pedal)

Owner (2026-12-18): **Bluetooth = the app connects to the pedal over BT, like the Sonicake CFW app. TONE3000 = integrated
in the tool, like the CFW app.** Also: analyse what Hotone does and which standard it uses, compare with our CFW algorithm.

Sources: Hotone Ampero II PC software (`C:\Program Files\Hotone\Ampero II\`, Dart in `data\app.so`, converter in
`assets\HTUSBTools.dll`; strings with offsets in the scratch dir, read-only); community repos dtnprt (`tools/FORMAT.md` 6.3,
`tools/nam2namb.py`, web editor `ampero/js/nam2namb.js`, `irwav.js`) and jpfaria (`docs/protocol.md` 114-129,
`docs/learnings.md`, fixtures `tests/fixtures/red01.namb`, `nam_upload_image.bin`, `ir_upload_image.bin`, measured on a Stage V1.7.0);
the Sonicake CFW app 1.6 (`Music_tools/guitar-training-generator/sonicmaster-cfw-1.6/app`, `lib/t3k/`, `lib/device/`,
`third_party/nam_a2r_converter`).

## 1. What the Stage runs: native NAM A2, float

- The Stage runs the **open NAM "A2" architecture**, smallest submodel (slim 0) of the A2 `SlimmableContainer`: WaveNet, 3 channels,
  23 layers (K6 dilations 1..239 twice, then K15 at 1 and 13, then K6 1..239), LeakyReLU, no gating, **1871 float32 weights, 48 kHz**.
  Decoded from a real Stage upload (jpfaria `red01.namb`).
- **This is the same network our NAM CFW runs on the Pocket Master** (A2-Lite, shape id 0x77D72AB3). Difference: the PM needs our
  integer quantisation (power-of-two exponents, 4448 B A2R1 blob, check vs float, median -72 dB); **the Stage takes the float
  weights as they are (NAMB)**. So here our CFW algorithm is not needed and would only lose precision: the Stage is native.
- File sent: **NAMB** = TONE3000's open binary form of a .nam (32-byte header with CRC32, 48 bytes metadata, config, float32 weights).
  Hotone's software converts with TONE3000's own `nam2namb` code compiled into `HTUSBTools.dll` (`convertNamToNamb`), A2 files cut to
  slim 0. No retraining, no resampling, no quantisation.

## 2. What the Hotone software does (and does not)

- Takes a `.nam` file from disk, converts to NAMB on the PC, uploads into one of 30 slots ("will be overwritten" warning).
- **TONE3000 is only a link** (`https://www.tone3000.com/search` opens in the browser): no API, no login, the user downloads by hand.
- Second path: renders a NAM over a wav and fits a Sound Clone `.clo` (DLL `namConvertClo`, `getNamOutput`).
- IR: any wav → mono, 44.1 kHz, 24-bit with the r8brain resampler; names without Chinese characters.
- Unknown (needs a USB capture or a decompile): what it does with A1 / non-A2 files.

## 3. Upload commands (from the repos, not tried by us)

- **NAM** `0x08000000`: u32 checksum (sum of following bytes & 0xFFFF), u32 slot 0-29, char name[16], u32 0, u32 1, NAMB.
  Reply `0x06000000` (cmd, 1, slot). List `0x08000003` (30×17-byte names + 30 flag bytes). Rename `0x02000008`, delete `0x01000008`.
- **User IR** `0x04000000`: 8230 bytes: u32 30+slot (slot 0-49), char name[32], **i32 sample[2048] = 24-bit values at 44.1 kHz**,
  u16 sum of bytes 0-8227. List `0x04000003` (50×32 bytes). Only 2048 samples ever seen on the wire.
- Sent as one LZO image in 183-byte chunks, usual `F0 21 25 4D 50` transport.
- Fixtures of real uploads exist (jpfaria) → **our encoder can be checked byte for byte offline, before any pedal test.**

## 4. Sonicake CFW app: what we reuse

- **Bluetooth (web build):** Web Bluetooth GATT straight to the BLE-MIDI service `03b80e5a-ede8-4b33-a751-6ce34ec4c700`,
  characteristic `7772e5db-3868-4112-a1a9-f2669d106bf3`; chooser from the Connect click; listener attached before
  `startNotifications`; writes without response, each packet `80 80 F0 … F7`; incoming cut at the first `F0`; half-duplex pacer
  (wait reply ≤250 ms, 15 ms quiet, 8 ms gap). Chrome/Edge (desktop + Android) only. No OS pairing needed.
  Bulk uploads over BT are discouraged (CFW shows a "use USB" notice).
- **TONE3000:** OAuth 2.0 PKCE in a popup (`t3k_callback.html`, postMessage / BroadcastChannel / localStorage fallback),
  publishable client id in a run-time json, tokens in sessionStorage; TONE3000's own picker `prompt=select_tone&format=nam&architecture=2`
  (`format=ir` for IRs), then `/tones/{id}`, `/models?tone_id=`, Bearer download. Validation messages from
  `nam_a2r_converter` (`pickWavenet` / `checkA2`: "plays NAM A2 models only", 48 kHz only).
- The redirect URI must be registered with TONE3000 for the new host (GitHub Pages / localhost) and CORS checked.

## 5. Plan

1. **Offline (no pedal): DONE 2026-12-18.** `app/js/engine/nam2namb.js` + `irwav.js` (dtnprt, MIT; nam2namb = port of TONE3000's
   nam-binary-loader, MIT), `app/js/files.js` (checks + messages for the user: A2 only, 48 kHz only, WAV info), upload payloads
   already in `engine/protocol.js` (`namPayload`, `irPayload`). `app/test/uploads.mjs` (run by `run.mjs`): NAM upload image, IR
   upload image and an A2 .nam rebuilt from the Stage's own upload → NAMB **identical byte for byte, CRC included**.
   Uploads stay blocked in `link.js` (ReadOnlyDevice) until the pedal test.
2. **Pedal, owner present:** one NAM upload and one IR upload into a slot the owner picks; check the `0x06000000` reply, the list and the sound.
3. **UI: DONE 2026-12-18 (NAM & IR view + TONE3000, see KB section 0).** NAM / IR slots in the app (list, rename, delete with confirm, "Load file", drag and drop); "From TONE3000" button
   with the CFW OAuth flow.
4. **Bluetooth transport** in `link.js` (Web Bluetooth, CFW framing and pacer), same guards as USB; read-only check first, then a
   live edit on A59-5. USB stays the advice for backups / uploads.

## 6. Open points

- Does the Stage take larger NAMB (A2 slim 1+, A1 lite)? Never tested by anyone; could mean better tone. Try only with the owner.
- 48 kHz models on a 44.1 kHz pedal: does it resample? jpfaria notes NAM output ~8 dB quieter.
- 1024-point IR setting: pedal side only? (only 2048 samples seen on the wire.)
- Meaning of the 30 flag bytes in the NAM list and of the u32 0 / u32 1 pair.
- Licence of the dtnprt JS (`nam2namb.js`, `irwav.js`) before copying; TONE3000 nam2namb is open.
