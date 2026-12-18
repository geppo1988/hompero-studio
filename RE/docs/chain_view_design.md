# Chain view and app design (2026-12-17)

## Decision
Plain JavaScript (no build step, GitHub Pages ready). Transport and codec modules are copied from the dtnprt web editor (MIT,
`app/js/engine/`). The Stage decoder and the whole UI are ours. The dtnprt UI is **not** usable on a Stage as it is: it expects
`1224 x scenes + 317` bytes in the scene section, a Stage has `+ 319` (6439), so it falls back to 3 scenes and wrong on/off
offsets; it also uses the Stomp offsets for footswitches (3 instead of 7), expression (8 targets instead of 12) and FS slots,
and 3 patches per bank. **Do not use it to write to a Stage.**

## Stage patch layout (TLV, checked on 3 real USB images from jpfaria and 6 .prst files)
USB image = u32 index + TLV chain (7701 bytes). Offsets below are inside each section.

| Tag | Bytes | Content |
|---|---|---|
| 1 | 101 | name at 4 (17) |
| 2 | 6 | quick knobs: target position [3], parameter [3] |
| 3 | 15 | footswitch function [7], rest not decoded |
| 4 | 72 | order [12] (screen position -> slot), category [12], model u32 [12] |
| 5 | 6439 | f32 [5][12][25]; on [5][12] at 6000; volume u16 [5] at 6060; tempo u16 [5] at 6070; names char [5][8] at the end |
| 6 | 540 | routing, see below |
| 7 | 266 | EXP state [2]; position [12]; parameter [12]; f32 min, max, curve, auto-off, off time [12] each from 26. Index = exp x 4 + target |
| 8 | 91 | LED [7]; switched positions [7][12] |
| 9 | 81 | MIDI [27][3]: FS n message r at 3n + r, patch messages at 21-26 |

Exported .prst files on hand are an older variant: tag 5 = 6399 (no scene names), tag 7 = 170 (no auto-off), no tag 9.

## Routing (tag 6)
`i16 in[2]`, `i16 out[2]`, node parameters, `split` at 456, `mix` at 457 (0-6 = before that A position, 6 = after A6, 255 = none).

| split | mix | Type | Signal path |
|---|---|---|---|
| none | none | Parallel | A and B separate. B input None = B unused |
| k | m | Split-Mix | A1..k, then A and B side by side, then the rest of A |
| k | none | Y-A/B | A1..k, then two outputs |
| none | m | A/B-Y | two inputs, B joins A before position m |
| 6 | none, in B = Chain A | Serial | A then B, output on B |

## Screen design (third version, approved by the owner on 2026-12-17)
The second version (neutral greys, values as text) was refused as too bare. The app now looks and works like a piece of hardware.
1. One metal chassis with three parts: the **display** (name, volume, tempo, scenes, chain), the **plate** (controls of the selected
   thing) and the **pedal** (MODE, three quick knobs, seven footswitches, two expression pedals) with the real layout (manual p. 9).
2. Colours: the plate and the block have the LED colour of the effect category. Steel = parts of the pedal (nodes, switches, pedals).
   Lime = the interface itself (selection of scene, values of the pedal). No other accent.
3. One control kit, `app/js/controls.js`, used everywhere, settings included: knob, bat switch, fader (graphic EQ bands), keys,
   footswitch, treadle. Named values: a knob with steps, and a list when you touch its display.
4. Same chain geometry as the pedal: A on top, B below, nodes on A, B loops back to the left (manual p. 30-37). Moving dots show the
   direction of the signal. Five dots under a block = on / off per scene. Small dots on a knob ring = values in the other scenes.
5. Editing (`app/js/edit.js`) changes a copy of the patch image. Only the demo can be edited. Scene 1 carries along the scenes that still
   have the same value (manual p. 51); on / off changes only the current scene (our choice, not checked on a pedal).
6. Dragging a block swaps two places. Switches, quick knobs and pedals follow the block. The real pedal clears them: our choice.
7. Settings: one card per setting with control, explanation and meaning of the current value; "What each value does" opens all values.
8. Desktop 1440 x 900: no page scroll for normal effects. Phone: Chain, Pedal, Settings; the patch list is behind the patch name.
Ranges we assumed, to check on a pedal before any write: node pans and balances (-50 to 50), Global EQ limits (the app uses 20-20000 Hz, +-12 dB, Q 0.1-10, like the EQ effects).

## Read-only rule of version 0.1
(Version 0.1 only; now `link.js` lets the proven commands through, see `stage_commands.md`.) The link refuses every message of kind 0x12 (set). Only requests (0x11) and the editor's hello frame are sent. Reading another patch
makes the pedal switch to it, so this always asks first.
