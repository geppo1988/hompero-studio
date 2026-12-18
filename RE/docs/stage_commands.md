# USB commands: Stage vs Stomp (checked 2026-12-17)

Two sources: **jpfaria/hotone-ampero-2** measured a Stage (V1.7.0); the **dtnprt** editor was measured mostly on a Stomp (V2.5.0).
Never assume that a Stomp command is right on a Stage: a wrong id or value hangs SysEx until a power cycle.

## Reading (kind 0x11): all confirmed on a Stage
`app/test/run.mjs` compares the app's frames byte by byte with jpfaria's builders: scene, patch, pages 0-3 and 6-10, patch / IR /
NAM / clone names, firmware. Only the checksum byte is ignored (the pedal does not verify it).
- Current patch index = page 9 (`0x00090000`), no payload. Global page n = `0x000n0000`, **no payload** (dtnprt's Stomp code adds a
  u32; our first version did the same, fixed).
- Reading a patch by index selects it and drops unsaved edits; for the current patch it returns the edit buffer.

## Tested on the owner's Stage (V1.7.0, 2026-12-17, patch A59-5, nothing saved)
`RE/tools/live_test.mjs` sends with the app's own code and compares the whole patch after each step. Confirmed: scene, model (put,
replace, clear), parameter, on / off, scene volume and tempo **with the scene number**, scene name. 40 ms between messages is fine.
No hang. The app sends only these (`LIVE` in `app/js/live.js`); save and reset are refused in the app and in `midi_bridge.py`.
- **Own-value flags** (section 5 of the patch, one byte each, bit n = scene n+1 follows scene 1): 6085 volume, 6086 tempo, 6087 + slot
  on / off, 6099 + 25 x slot + parameter. 6080 + n = 1 when scene n+1 has own values. The stored number of a scene that follows is old until
  that scene is opened. A value set equal to scene 1 makes it follow again (parameter, volume, tempo; **not** on / off).
- A new effect gets its factory values in scene 1 only, its flags go back to "follows". Clearing a slot zeroes scene 1.
- The first effect on chain B also changed split / mix from 255 / 255 to 0 / 6: read the patch again after a model change.

- Second test the same day (`live_test.mjs A59-5 --jobs`, `live_probe.mjs`): order, footswitches, quick knobs, EXP, sources, nodes, all 20 changes
  between the five chain types. After a move the pedal clears quick knobs of the moved blocks and leaves footswitches on the old place: the app sends them again.
  Pushes seen: 0x03000003 (1 = patch changed, 0 = clean), 0x0105000b (new routing), 0x01020001 (knob cleared).

- **Save** tested with `RE/tools/save_test.mjs` (A59-5 only): stored, still there after changing patch, then emptied and saved as "Empty". The pedal pushes
  0x03000003 = 0 after a save. Saving also copies scene 1 into the scenes that follow it. A59-5 now differs from the first backup in 7 bytes without
  effect (rest of the old name, a state byte at tag 1 offset 0, the parameter bytes of unused quick knobs). All 300 names equal to the backup.

- **Whole patch write** 0x01000001 (`u32 patch` + 7701-byte TLV, 3-5 frames, 40 ms apart) tested with `RE/tools/restore_test.mjs` (A59-5 only), also on the
  active patch: stored at once, no save needed, other names unchanged. Used patches come back equal byte by byte. In the empty patch the pedal rewrites
  4 bytes itself (tag 1 offset 0, parameter bytes of unused quick knobs): `samePatch` in `link.js` ignores only those.

- **Settings** tested with `settings_test.mjs`, `setting_probe.mjs`, `settings_restore_test.mjs` (every value of every setting in `IDS` of
  `app/js/globals.js`, then the owner's value back; kept at once, no save). All 30 Global EQ fields work (0x00030002 u32 field, f32).
  **Correction to jpfaria's table, page 1:** byte = id - 1, so UNBAL. OUTPUT = byte 2, BAL. OUTPUT 3, UNBAL. SOURCE 6, FX SND SOURCE 7,
  BYPASS MODE 8. The command ids were right, the byte positions wrong. Page 7 bytes 8-11 change by themselves. Page 7 byte 14 (PATCH FS FUNC)
  holds 51-54, as on the Stomp. Still not tried: MIDI page, USB levels, colour, brightness, dual-switch jobs, Global EQ main switch, global BPM.

## Writing (kind 0x12)
| Function | Command | Stage status | Note |
|---|---|---|---|
| Select scene | 0x03000001 u8 | confirmed | |
| Load patch | 0x00090000 u32 | confirmed | no answer when already active |
| Save | 0x05000000 u32, name[17] | confirmed | |
| Parameter | 0x01040003 slot, 0, param, 0, f32 | confirmed | scene 1 changes spread to all scenes |
| Model | 0x01040002 slot, category, u32, 1 | confirmed | wrong category hangs; addresses the **slot**, not the position |
| Block on / off | 0x01090004 scene, 12 x u8 | confirmed | |
| Scene name, volume, tempo | 0x01090007, 01, 02 | confirmed | all scenes work |
| Footswitch functions | 0x01030001 | confirmed, **differs** | Stage 7 bytes, Stomp 3 |
| Footswitch slots | 0x01070001 fs, 12 x u8 by **position** | confirmed | |
| Expression target | 0x01060002 | confirmed: `[exp][target][pos][category][code u32][param]` | dtnprt was right; 12 volume, 13 tempo, FF nothing |
| Expression range | 0x01060003 u16 exp, u16 target, f32 min, max, curve, auto-off, off time | confirmed | 3 EXP x 4 targets |
| Quick knob | 0x01020001 | confirmed | |
| Patch MIDI | 0x010b0002 | confirmed | footswitch MIDI 0x010b0001: Stomp only |
| Sources, levels | 0x01050001-04 u16 chain, u16 code (or u16 param, f32) | confirmed, both chains | |
| Split / mix nodes | 0x01050005-07, 09, 0A | confirmed | FFFFFFFF = none; templates 0x02000003 not tried |
| Reorder blocks | 0x01040001 order[12] | confirmed | |
| Write whole patch | 0x01000001 | confirmed | image size differs (Stage 7701) |
| Global settings | page id + value | confirmed for `IDS` in `app/js/globals.js` | one at a time, never in bursts |
| Factory reset | 0x05000006 | never send | |

## Still unknown on a Stage
Page 10 meaning (the app shows the Stomp reading, marked "to check"), USB record levels, dual-switch codes, order of the Side Chain
values, PATCH FS FUNC, display colour and brightness.
