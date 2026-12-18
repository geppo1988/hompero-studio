# Ampero II Stage: practical guide to every function

For the Hotone Ampero II Stage (MP-380), firmware **V1.7.0**. Written from the official V1.7.0 manual, the V1.7.0 effect
list, and the MIDI and drum lists (all in `RE/refs/manual/`). Nothing here has been tried on the pedal yet.

Check your firmware first: GLOBAL > System > About. Items marked **[1.7]** are in the V1.7.0 manual and not in the V1.5.1
one. Per Hotone's release notes NAM needs V1.7.0; Auto-OFF, Link VOL, Hi-Prec and the Tuner / Looper footswitch
jobs arrived in V1.6.4.

**Contents**

1. [The mental model](#1-the-mental-model)
2. [Where is everything](#2-where-is-everything)
3. [Ten things most people miss](#3-ten-things-most-people-miss)
4. [Recipes: I want to...](#4-recipes-i-want-to)
5. [Chains, nodes and routing](#5-chains-nodes-and-routing)
6. [Footswitches, scenes, expression, quick knobs](#6-footswitches-scenes-expression-quick-knobs)
7. [Looper, drums, tuner](#7-looper-drums-tuner)
8. [GLOBAL settings, one by one](#8-global-settings-one-by-one)
9. [Effects: what to pick](#9-effects-what-to-pick)
10. [MIDI map](#10-midi-map)
11. [When something is wrong](#11-when-something-is-wrong)
12. [Learning path](#12-learning-path)

---

## 1. The mental model

Five levels, from big to small:

| Level | What it is | How many |
|---|---|---|
| **Bank** | 5 patches, one per footswitch 1–5 | 60 |
| **Patch** | A complete rig: chain, effects, footswitch jobs, expression, MIDI | 300 (A01-1 to A60-5) |
| **Scene** | A variation of the *same* rig: which blocks are on, and their knob values | 5 per patch |
| **Chain** | The signal path. A on top, B below | 2 |
| **Slot** | One block holding one effect | 6 per chain, 12 total |

**What belongs to what** is the key to the whole unit:

| Stored | Contents |
|---|---|
| Per **scene** | Slot on/off, knob values, patch tempo, patch volume |
| Per **patch** | Effects and their order, routing, footswitch jobs, quick knobs, expression targets, patch MIDI |
| **Global** | Inputs/outputs, USB, controls, MIDI channels, global EQ, display |

Patch changes are lost unless you press **SAVE**. Global changes save themselves.

### Patch or scene?

- **Use scenes inside a song** (clean, crunch, solo). The switch has no gap, and delay and reverb tails carry over.
- **Use patches between songs**, or when you need a different amp model. A scene cannot swap an effect for another one.
- Need two amps in one patch? Put both in the chain and let the scenes turn one on and the other off.

## 2. Where is everything

The unit has **two modes**. The **MODE** footswitch toggles between them.

| Mode | View | Footswitches 1–5 | Footswitches 6 / 7 | Use it to |
|---|---|---|---|---|
| **Patch** | Big patch name | Patches 1–5 of the bank | Bank − / Bank + | Change sounds |
| **Stomp** | **Footswitch View** | Whatever you assigned | Whatever you assigned | Play one rig like a pedalboard |
| **Stomp** | **FX Chain View** | As above | As above | Build and edit the sound |

Many functions only show in one view. This is the usual reason a menu seems to have disappeared:

| I am looking for | Go to |
|---|---|
| GLOBAL settings, Drum menu | **Patch Mode** |
| Adding effects, scenes menu, chain templates, DSP % | **Stomp > FX Chain View** |
| Patch Settings (footswitch jobs, quick knobs, MIDI, EXP) | **Stomp > Footswitch View** |
| Patch list: move, swap, copy, rename | Tap the **patch number** (Manage button) |
| Patch tempo and volume | Their icons, any view |

### Footswitch combinations

| Action | Result |
|---|---|
| Tap MODE | Patch / Stomp |
| Hold MODE | Bypass the unit. Any footswitch brings it back |
| Press 6 + 7 | Tuner |
| Hold 6 + 7 | Looper |

### Touch shortcuts (press and hold)

| Hold | Opens |
|---|---|
| A block in FX Chain View | Copy, paste, move, swap, delete |
| A footswitch box in Footswitch View | Its assignment |
| A quick knob name | Its assignment |
| The EXP 1/2 icon | Its assignment |
| VOLUME knob while powering on | Starts with all outputs muted |

Tap the left or right side of a parameter bar for −1 / +1. Press the VOLUME knob to choose which output it controls.

## 3. Ten things most people miss

1. **One footswitch can toggle several blocks at once.** Pick more than one slot under Effect Slot.
2. **Press the active patch footswitch again for a second sound.** GLOBAL > Controls > PATCH FS FUNC = *Patch/Scene 2*
   (or FX Slot 1, or Bypass). You get 10 sounds per bank without leaving Patch Mode.
3. **The wah can switch itself on.** Expression **Auto-OFF** turns the block on when you move the pedal and off after a
   set time. **[1.7]**
4. **Heel down for silent tuning.** With tuner **Link VOL** on, setting the VOL block to 0 opens the tuner, muted. **[1.7]**
5. **One pedal controls up to 4 parameters**, each with its own min, max and curve. MIN can be higher than MAX, so one
   parameter goes down while another goes up.
6. **NO CAB MODE is global and per side.** Left output to a real amp, right output to the mixer, without editing patches.
7. **White parameters are intentional.** In scenes 2–5, white means the value differs from scene 1. Set it back to the
   scene 1 value and it is linked again.
8. **Delay tails need Trail on**, a switch inside each delay, often on a second parameter page.
9. **Routing can be a template.** You have 5 user templates, global and usable in any patch.
10. **The dry guitar is always recorded** on USB inputs 7/8, whatever the patch does. You can re-amp it later.

## 4. Recipes: I want to...

### ...build a patch from zero

1. Patch Mode: go to an empty patch (A26-1 to A60-5 from the factory).
2. Press MODE, open **FX Chain View**.
3. Tap an empty slot and pick a module, then an effect.
4. A safe order: `gate > compressor > drive > amp > cab > EQ > modulation > delay > reverb`.
5. Tap a block, then turn the three quick knobs. The arrow shows more parameters.
6. Watch the DSP %. Greyed-out effects no longer fit.
7. SAVE > Save Patch.

### ...make clean / crunch / solo with scenes

1. Build the **complete** rig in Scene 1, with every block you will ever need, even if off.
2. FX Chain View > scenes menu > **Scene 2**. Turn blocks on/off, change knobs and patch volume.
3. Repeat for Scene 3.
4. Footswitch View > Patch Settings > FS Settings: FS1 = Scene 1, FS2 = Scene 2, FS3 = Scene 3.
5. SAVE. One save stores all scenes.

> Finish Scene 1 first. Changing effects, order or routing in Scene 1 later overwrites your other scenes.

### ...get a solo boost

- **Volume only:** raise *patch volume* in the solo scene. Cleanest method, the gain does not change.
- **More gain:** a boost before the amp, on a footswitch.
- **Cut through the mix:** an EQ after the cab with more mids, on the same footswitch as the delay.

### ...use an expression pedal as wah and volume

1. Plug it into EXP/CTRL 1 with a **TRS** cable.
2. GLOBAL > Controls > EXP/CTRL 1 FUNC = *EXP 1/2*, then **CALIBRATE**.
3. Add a WAH block early in the chain and a VOL block.
4. Patch Settings > EXP: **EXP 1** Target 1 = WAH **Position**, **EXP 2** Target 1 = VOL Volume.
5. Assign a footswitch to *EXP 1/2* to alternate them. A pedal with a toe switch can do this itself:
   expression output > EXP/CTRL 1, switch output > EXP/CTRL 2, with EXP/CTRL 2 FUNC = *Single FS* and EXT FS3 = *EXP 1/2*
   (the factory settings). The switch must be **momentary**.
   **Ampero II Press (owner's pedal):** two cables, EXP > EXP/CTRL 1 and FOOTSWITCH > EXP/CTRL 2. Use TRS for both.
6. Optional **[1.7]**: Auto-OFF on EXP 1, so the wah turns on by itself.

VOL **before** the amp acts like the guitar volume (cleans up). VOL **after** the amp only changes loudness.

### ...set it up for an FRFR speaker and headphones (owner's setup)

| What | Setting | Why |
|---|---|---|
| FRFR cable | **UNBALANCED OUTPUT L** | The phones share their volume with the *balanced* outputs, so this keeps the two volumes separate |
| I/O > UNBAL. OUTPUT | **Line** (factory: Inst) | If the speaker input is line level. Start with the volume low |
| I/O > NO CAB MODE L / R | **Off** | The FRFR and the phones both need the cab |
| I/O > UNBAL. / BAL. SOURCE | **Normal** | BAL. SOURCE also drives the phones |
| I/O > BYPASS MODE | **DSP** | Analog mutes the phones while bypassed |
| Global EQ > output | **Unbalanced only** | Corrects the speaker without touching the phones |

In every patch: AMP (or PRE AMP) **plus** CAB or IR. Without a cab it sounds fizzy and harsh. Never use two cabs in a row,
and leave CAB / IR off if a NAM or clone already includes the cab.

- **Press the VOLUME knob** to switch between the speaker and the phones volume.
- **Patches made on headphones at low volume** often get boomy and sharp when loud. Do the final pass on the FRFR at
  playing volume. Start with the Global EQ: low cut about 80-100 Hz, high cut about 8-10 kHz, adjusted by ear. Turn on
  the global EQ **and** each band.
- **One speaker = mono.** The manual says to use only the left output. Check stereo patches (ping-pong, wide chorus) on
  the speaker, because it does not say whether the right side is mixed in.

### ...play through a real amp

| Connection | What to do |
|---|---|
| Into the amp's **input** | No AMP or CAB blocks |
| Into the **FX return** or a power amp, guitar cab | AMP block, CAB off. If harsh, use **PRE AMP** instead of AMP |
| FRFR speaker, mixer, headphones | AMP (or PRE AMP) **and** CAB or IR |
| Stage amp **and** mixer | NO CAB MODE on one side, or the Y-A/B routing in section 5 |

Set UNBAL. OUTPUT to *Inst* for amps and pedals, *Line* for mixers and interfaces.

### ...use the four-cable method with my amp's preamp

1. Guitar > INPUT L. SEND > amp input. Amp FX send > RETURN. OUTPUT L > amp FX return.
2. Put drives first, then an **FX LOOP** block, then delay and reverb.
3. In FX LOOP set **Mix = 100** (serial). Do not mute Send Level.
4. Turn the FX LOOP block off and use an AMP block when you want the internal amp.

This wiring is the standard method applied to the FX LOOP block; the manual documents the block, not the wiring.

### ...load my own NAM, IR or capture

| What | Slots | Goes in | Notes |
|---|---|---|---|
| **NAM** | 30 | NAM module **[1.7]** | A2 files, loaded in *Lite* format. Heavy on DSP |
| **IR** | 50 user | IR module | WAV, mono, 24-bit, 44.1 kHz, 1024 or 2048 points |
| **Sound Clone** (.clo) | 30 | CLONE module | Made on the pedal, or downloaded |

NAM and IR files are loaded with Hotone's editor. If the capture already includes a cab, leave CAB and IR off.

### ...capture my own amp or pedal

GLOBAL > Sound Clone.

1. SEND > input of the gear. Its output (or a mic) > INPUT R. Guitar > INPUT L.
2. Set TARGET TYPE, CAB INCLUDED and TARGET LEVEL. Press CLONE and do not touch the gear.
3. Compare with the original. If needed, turn on FINETUNE and play full chords over a wide range.
4. Save. It appears in the CLONE module.

> **Never connect an amp's speaker output straight to INPUT R.** Use a load box or the DI out, and always keep a load on
> a tube amp.

Not suited to: modulation, delay, reverb, and drives that blend in clean signal (Tube Screamer types).

### ...record on the computer, then re-amp

| USB channels | Pedal > computer | Computer > pedal |
|---|---|---|
| 1/2 | Chain A + Bluetooth audio | Main playback |
| 3/4 | Chain B | Free, use for re-amping |
| 5/6 | FX Return | Free |
| 7/8 | **Dry guitar** (7 = L, 8 = R) | Free |

**Record:** one track from USB 1/2 (wet) and one from USB 7 (dry), at the same time.

**Re-amp:** send the dry track to USB out 3/4. In the patch set the **Input Node** SOURCE = *USB 3/4*, INPUT CH = *L*.
Record the result from USB 1.

> Put SOURCE back to *Input* afterwards, or that patch ignores the guitar.

Hearing yourself twice? Set UNBAL. and BAL. SOURCE to *USB Only*, or switch off monitoring in the DAW.

On Windows, install Hotone's ASIO driver.

### ...practise with backing tracks

Bluetooth > AUDIO on, pair with *Ampero II Stage Audio*. Or use AUX IN. Bluetooth turns itself off at every power-up.

### ...back up everything

| Backup | Covers | Where it goes |
|---|---|---|
| Pedal: GLOBAL > Internet > Backup and Restore | All data, **global settings included** (per the manual) | Hotone cloud, tied to your account |
| PC software 1.5.1: *Machine Backup* | Present in the program files, **not found in the menus** by the owner | Hotone cloud |
| PC software: export of the selected patches | Patches only (`.prst`) | Files on your PC |

Hotone does not list what "all data" contains: whether your own IR and NAM files are included is **not confirmed**.

Do both a cloud backup and a patch export. Loading a cloud backup **overwrites** what is on the pedal. Keep your original
IR and NAM files on the PC, and photograph the GLOBAL pages: no file export of the global settings was found.

### ...hold a chord and solo over it

Add **MOD > Freeze** and put it on a footswitch. *Momentary* on = only while you press (footswitches 1–5 only).

## 5. Chains, nodes and routing

Four kinds of **nodes** sit on the chains. Tap one to see its settings.

| Node | Settings |
|---|---|
| **Input** | SOURCE (Input, FX RTN, USB 3/4–7/8), channel (L, R, Sum, Stereo), level. Chain B also has *None* and *Chain A* |
| **Output** | OUTPUT TO (All, Unbal., Bal. & Phones, FX SND), level, pan |
| **Split** | A goes to A + B. Mode I or II |
| **Mixer** | A/B level and pan, B polarity, master (default 50), mono sum |

**Change the routing by dragging nodes**, or load a factory template from the template menu:

| Type | Drag | Good for |
|---|---|---|
| **Parallel** | (default) | Guitar on A, voice or second guitar on B |
| **Serial** | B input onto A output | More than 6 blocks in a row |
| **Split-Mix** | B input and B output onto A | Two amps together, parallel delay and reverb |
| **Y-A/B** | B input onto A | One guitar, two destinations (stage + mixer) |
| **A/B-Y** | B output onto A | Two sources, one output |

**Split Mode I** sends the same signal to both. **Mode II** lets you choose how much of left or right each chain gets. Use
it after a stereo effect when mono blocks follow.

**Two amps sound thin or hollow?** Try **B POLARITY** in the Mixer node.

**Stage + mixer, done right (Y-A/B):** chain A with a cab, output to *Bal. & Phones* (XLR to mixer). Chain B without a
cab, output to *Unbal.* (to the amp).

**Mono blocks break stereo.** A mono effect only takes the *left* channel. Place stereo effects after the last mono one.
The effect menu shows an icon for mono-in/stereo-out and stereo effects. No icon means mono.

### FX loop blocks

| Block | Does |
|---|---|
| **FX LOOP** | Send and return in one slot |
| **FX SND / FX RTN** | Split them, with other blocks in between |

For a serial loop, set Mix to 100 on LOOP/RTN, or Thru Level to Mute on SND. Anything else is parallel. Use one loop
per chain, with SND always before RTN. The wrong order can make loud noise.

## 6. Footswitches, scenes, expression, quick knobs

All in **Stomp > Footswitch View > Patch Settings**, stored per patch.

### Footswitch jobs (FS1–FS7, one job each)

Effect Slot (one or many), Scene 1–5, Bank ±, Patch ±, Tap Tempo, EXP 1/2, Tuner **[1.7]**, Looper **[1.7]**, OFF.

Each can also send up to **3 MIDI messages** when its job is Effect Slot, Scene or OFF.

### A layout that covers most gigs

| FS1 | FS2 | FS3 | FS4 | FS5 | FS6 | FS7 |
|---|---|---|---|---|---|---|
| Scene 1 clean | Scene 2 crunch | Scene 3 lead | Boost | Delay | Modulation | Tap tempo |

A suggestion. Build it once, then copy that patch as your starting point.

### Assignments break when you move blocks

Moving, deleting or replacing a block resets its quick knob and expression targets to *None*. One user review also
reports that footswitch assignments do not follow a moved block. **Finish the chain first, assign controls last.**

### External controllers

Two jacks. Each takes an expression pedal, one footswitch, or two footswitches, set in GLOBAL > Controls. External
switches can do more than the built-in ones: looper controls, drum play/stop, and any single slot.

EXP 1 and EXP 2 share **one** pedal. EXP 3 is for a **second** pedal.

### Quick knobs

Three per patch: any effect parameter, patch volume, patch tempo or input level. Good defaults: amp gain, delay mix,
reverb mix.

### Tap tempo

Assign a footswitch to Tap Tempo, then turn on **SYNC** in each delay or modulation. The Time knob then selects a note
value: `D` = dotted, `T` = triplet. For the classic U2 delay pick **1/8D**.

GLOBAL TEMPO replaces every patch's own tempo with one shared tempo.

## 7. Looper, drums, tuner

### Looper (hold 6 + 7)

60 seconds, stereo. The manual gives these default footswitches:

| FS1 | FS2 | FS3 | FS4 | FS5 |
|---|---|---|---|---|
| Rec / play / overdub | Tap stop, hold clear | Undo / redo | Half speed | Reverse |

| Setting | Meaning |
|---|---|
| **PRE** | Records the dry guitar. Change the sound while the loop plays |
| **POST** | Records the effected sound. The loop keeps its tone when you change patch |
| **CHAIN** | Puts the looper on A or B |

Switching PRE/POST while it runs **erases the loop**. Leaving the looper screen does not stop it.

### Drums (Patch Mode, drum icon)

100 rhythms, including metronomes in many time signatures. DRUM SYNC ties the drum tempo to the patch tempo.
**Start the drums before recording a loop**, so that the loop syncs.

### Tuner (press 6 + 7)

| Mode | Sound |
|---|---|
| Thru | Effects stay on |
| Bypass | Dry |
| Mute | Silent |
| **Hi-Prec [1.7]** | Silent, more accurate and faster |

## 8. GLOBAL settings, one by one

Open from **Patch Mode**. Only the ones worth touching have advice.

### I/O

| Setting | Options | Advice |
|---|---|---|
| INPUT MODE L / R | E.GT, A.GT, Line (Mic with XLR) | E.GT for electric and bass |
| 48V (R) | On/off | Condenser mics only. Off at every power-up |
| UNBAL. / BAL. OUTPUT | Inst, Line | Inst to amps, Line to mixers |
| BYPASS MODE | DSP, Analog | DSP, unless a fuzz dislikes it. Analog mutes phones and XLR, no tails |
| UNBAL. / BAL. / FX SND SOURCE | Normal, USB Only, Dry | Normal. Anything else may look like "no sound" |
| POWER-ON | Normal, Mute | Mute protects speakers |
| NO CAB MODE L / R | Off, CAB, IR, CAB+IR | Per side, for real amps |

### USB Audio

REC LEVEL for each input pair, MONITOR LEVEL, and which USB pair feeds each output. Defaults are fine.

### Controls

| Setting | Meaning |
|---|---|
| PATCH FS FUNC | What a second press on the active patch does. Try *Patch/Scene 2* |
| BANK SEL MODE | *Initial* = changes sound at once. ***Wait*** = you confirm with a footswitch. Better live |
| AUTO CAB MATCH | Changes the cab with the amp. Only for patches with one amp and one cab |
| EXP/CTRL 1/2 FUNC | What is plugged in: expression, single or dual footswitch. CALIBRATE is here |
| GLOBAL TEMPO | One tempo for everything |

### MIDI

Input source, channel per input, clock source, clock out. Defaults accept everything (Mixed, Omni). If clock source is
*TRS Only* or *USB Only*, **tap tempo stops working**.

### Global EQ

Low cut, low shelf, 4 bands, high shelf, high cut. **Each band has its own on/off switch.** You can choose which outputs
it affects. It does not affect USB recording. Use it to correct the room, not the patch.

### Display

Patch Mode layout (number or name), Stomp Mode start view, 7 colours, screen timeout, LED strip, brightness. *Mode 2*
shows the patch name big.

### Bluetooth

AUDIO = music playback. CONTROL = phone app and Bluetooth MIDI. Both turn off at power-up.

### Internet (Wi-Fi)

Download community patches and clones, **back up the whole unit to the cloud**, and update the firmware without a
computer. Back up before every update.

### System

| Reset | Deletes |
|---|---|
| Reset global | Global settings only |
| Reset patches | **A01-1 to A21-5**, back to factory |
| Reset all data | Everything |

If you keep your own sounds after A21-5, *Reset patches* does not touch them.

## 9. Effects: what to pick

Counts come from Hotone's editor data. The full list with parameters is in the V1.7.0 effect list PDF. The names are
Hotone's nicknames; the PDF says what each is based on.

| Module | Models | Start with |
|---|---|---|
| **DYN** | 19 | AI Gate (noise), Squeezer (full compressor), Enhancer (always-on boost), Limiter |
| **FREQ** | 49 | Pitch Shift HQ, Bass Line (octave below your low notes), Harmony 1/2, AC Sim, 12-Stringer, Vocal Harmony |
| **WAH** | 13 | Cry Wah, Voxy Wah |
| **DRV** | 39 | Green Drive (mid push), Noble Drive, Black Tail (distortion), Big Pie (fuzz) |
| **AMP** | 87 | Black Twin (clean), Voxy 30HW TB (chime), Marshell 800 (rock), Rector Dual (modern) |
| **PRE AMP** | 98 | Same amps without the power amp, for a real amp's return. Plus acoustic and bass |
| **CAB** | 68 | Match the amp, or turn on AUTO CAB MATCH |
| **IR** | 80 | 20 Celestion, 10 acoustic, 50 yours |
| **EQ** | 10 | Graphic EQ (10 bands), Para EQ |
| **MOD** | 30 | 90 Phaser, Minivibe, 3D Chorus, Rotary, Sweller (volume swells), Freeze, Feedback |
| **DLY** | 32 | Digital Delay HQ, Tape Delay S, Ping-Pong, 2290 Ducker (repeats duck while you play) |
| **RVB** | 14 | Velvet Verb HQ, 140 Plate HQ, Combo Spring, Shimmer |
| **CLONE / NAM** | 30 + 30 | Your captures |
| **VOL, FX SND / RTN / LOOP** | 4 | Utilities |

**AMP or PRE AMP?** AMP is the complete amplifier. PRE AMP is only the first half. PRE AMP + **Power Amp** (in the AMP
module) lets you mix a preamp with other power tubes (6L6, EL34, EL84, 6V6, KT66, KT88, 6550), with Sag and Presence.

**Noise gate warning:** the **Side Chain** parameter says where the gate listens. If it does not match your input, the gate
can **mute everything**. Guitar in INPUT L = *Input L*.

**Freeze and Feedback** are special: the footswitch fires the effect instead of turning the block on.

## 10. MIDI map

Complete map from Hotone's *MIDI Control Information List* V1.0.2. **It is still the current list**: checked on Hotone's
support page on 2026-12-17, there is no newer one for the Stage. The release notes up to V1.7.0 mention no change to these
commands, and the V1.7.0 manual only refers to that list. Not tested on the pedal with V1.7.0.

The CC numbers are fixed. Receive channel and source are set in GLOBAL > MIDI. "Any" = any value 0-127.

### Patches, scenes, views

| CC | Function | Values |
|---|---|---|
| 0 + PC | Patch select | CC0 = 0, PC 0-127: A01-1 to A26-3. CC0 = 1, PC 0-127: A26-4 to A52-1. CC0 = 2, PC 0-43: A52-2 to A60-5 |
| 22 / 23 | Bank - / Bank + | Any |
| 24 | Pre-select menu | Any |
| **25** | **Scene** | 1-5 |
| 26 / 27 | Patch - / Patch + | Any |
| 28 | Unit mode | 0-63 Patch, 64-127 Stomp |
| 29 | Display | 0-63 Mode 1 / Footswitch View, 64-127 Mode 2 / FX Chain View |
| 77 | Screen lock | **0-63 lock, 64-127 unlock** |
| 78 | Bypass | 0 analog bypass, 1 DSP bypass, 2 engage |

**Patch number:** `n = (bank - 1) x 5 + (position - 1)`, then CC0 = whole part of `n / 128`, PC = `n mod 128`.
Example: A30-3 is n = 147, so CC0 = 1, PC = 19.

### Sound control

| CC | Function | Values |
|---|---|---|
| 7 | Patch volume | 0-100 |
| 11 | Expression pedal (EXP 1/2) | 0-127 |
| 13 | EXP 1/2 switch | 0-63 EXP 1, 64-127 EXP 2 |
| 16 / 18 / 20 | Quick knob 1 / 2 / 3 | 0-127. The list adds "Main Menu only" next to CC 16 |
| 17 / 19 / 21 | Quick knob 1 / 2 / 3 by one step | 0-63 down, 64-127 up |
| 48-53 | Slots A1-A6 | 0-63 off, 64-127 on |
| 54-59 | Slots B1-B6 | 0-63 off, 64-127 on |
| 79-85 | Effect slots of footswitch 1-7, on/off | 0-127, thresholds not given |
| 74 + 75 | Tempo (MSB + LSB) | CC74 = 0, CC75 40-127: 40-127 BPM. CC74 = 1, CC75 0-127: 128-255 BPM. CC74 = 2, CC75 0-44: 256-300 BPM |
| 76 | Tap tempo | Any |

### Tuner, drums, looper

| CC | Function | Values |
|---|---|---|
| 60 | Tuner | 0-63 off, 64-127 on |
| 36 | Drum menu | 0-63 off, 64-127 on |
| 37 | Drum play / stop | 0-63 stop, 64-127 play |
| 38 | Drum rhythm | 1-100 |
| 39 | Drum volume | 0-100 |
| 62 | Looper menu | 0-63 off, 64-127 on |
| 63 | Looper record / overdub | Any |
| 64 | Looper play / stop | 0-63 stop, 64-127 play |
| 65 | Looper speed | **0-63 half speed, 64-127 normal** |
| 66 | Looper direction | **0-63 reverse, 64-127 normal** |
| 67 | Looper undo / redo | Any |
| 68 | Looper clear | Any |
| 69 / 70 | Looper record level / loop level | 0-100 |
| 71 | Looper position | 0-63 Post, 64-127 Pre |
| 72 | Looper chain | 0-63 A, 64-127 B |

No CC is listed for functions added after V1.0.2 (for example tuner Hi-Prec, Link VOL, expression Auto-OFF). Blocks of any
type, NAM included, should still follow the slot commands CC 48-59, because those address the slot and not the effect.

## 11. When something is wrong

| Symptom | Check, in this order |
|---|---|
| **No sound at all** | VOLUME knob and which output it controls, POWER-ON = Mute, noise gate **Side Chain**, Input Node SOURCE, output SOURCE = Normal, expression pedal on volume |
| No sound on phones | BYPASS MODE = Analog while bypassed |
| Function missing on screen | You are in the other mode or view (section 2) |
| Effect greyed out | Not enough DSP. Remove a block, or use one reverb for the whole patch |
| DSP overload warning | Same, or turn off Global EQ, or move blocks |
| Sound lost after changing patch | Not saved |
| Scenes lost | Scene 1 was rebuilt afterwards, or not saved |
| Expression pedal does nothing | TRS cable, jack function, target not *None*, EXP on, calibrate |
| Delay cuts off | Trail off, or the bypass is Analog |
| Tap tempo dead | SYNC off in the effect, or MIDI clock source is *Only* |
| Thin or hollow with two chains | B POLARITY |
| Stereo collapsed | A mono block after the stereo one |
| Global EQ band does nothing | That band's own switch is off |
| Screen does not react | Screen lock button |

## 12. Learning path

One session each, in this order. Each builds on the previous one.

1. **Views.** Move between Patch, Footswitch View and FX Chain View until it is automatic. Set BANK SEL MODE = *Wait*.
2. **One patch from zero.** Gate, drive, amp, cab, delay, reverb. Save it.
3. **Three scenes** on that patch, on FS1–FS3.
4. **Footswitches.** Boost, delay and tap tempo on FS4, FS5, FS7. Set SYNC in the delay.
5. **Expression.** Wah with Auto-OFF, volume with Link VOL.
6. **Second chain.** Split-Mix with two amps. Try B POLARITY.
7. **Your outputs.** NO CAB MODE and output levels for how you really play.
8. **Looper and drums.**
9. **Your files.** One IR, one NAM.
10. **USB.** Record wet and dry, then re-amp.
