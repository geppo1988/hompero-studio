// What an agent needs to know to make a patch for a song, served by the tool preset_guide, one topic at a time. General rules only.
// What was measured on a real Stage says so; the rest is advice to start from. Routing, order, gear, levels and scenes follow GUIDE.md, sections 4 and 13, the guide for people:
// when one of the two changes, look at the other.
export const GUIDE = {
  workflow: `How to make a patch for a song, from the request to a patch the user approves. Read the other topics when you get there.
1. ASK what is missing: song, artist, which version (without an answer: the studio version), which guitar the user plays, and whether they listen on headphones, a flat speaker (FRFR), a PA or a real guitar amp. Ask once, then work.
2. RESEARCH the sound part by part (topic research).
3. DESIGN: one scene per part of the song, and one chain that serves them all (topics routing, design, gear, scenes, levels). Plan the chain with every block that any scene needs. The feet come last (topic controls).
4. BUILD with make_patch. It makes a draft in the app, with a file number. Nothing is on the pedal yet. It answers with findings: correct "problem" and "risk" with edit_patch_file, or tell the user why you leave one.
5. ASK for an empty place, and put the draft there with install_patches, in one go. Then open_patch, and ask the user to look at the DSP % on the pedal: it should leave some room, and you cannot see it.
6. THE USER LISTENS and plays, scene by scene (topic listening). Only they can judge the sound: you cannot hear it. Change what they ask for with edit_patch (live), then save_patch. Two or three rounds are normal.
7. When the user says it is good: save_patch_file gives them the finished .prst file, if they want one. Sharing it is up to the user.
Never call a patch finished or checked by ear before the user has listened. Say what you know from sources and what you guessed.`,

  research: `Find out how the sound was made, part by part: guitar and pickup, amp and its settings, cabinet, pedals, echo time in ms, reverb.
- Open and really read the pages. A search result is not a source. Good: interviews with the player, technician or producer, rig rundowns, magazine lessons. Weak: forums, preset shops, lists without a source.
- Two pages that quote the same person, or come from the same publisher, count as ONE witness. Guitar, amp and drive should each have two independent witnesses. If not, search once more, then say that it is not confirmed.
- Studio and stage gear often differ: keep to the version the user asked for.
- When sources disagree, decide, and write down why.
- Compare with at least one published setting of the same sound, if there is one.
- Panel settings of the real amp are a start, not a result: the model can break up earlier or later than the description. "Clean", "edge of breakup" and "saturated" in the sources count more than a number.
- Give the user a short list: part, element, what you chose, sources, and how sure it is (two witnesses, one, or a guess).`,

  routing: `Choose the routing before the effects. Decide first: where the sound comes out (topic design), how many sounds the song has, and if it needs one amp or two. One amp is easier to mix; two make a wide or layered sound and use more DSP.
- One guitar, up to 6 blocks: chain A alone. Leave "routing" out in make_patch.
- One guitar, 7 to 12 blocks: Serial. Gate, drives, amp and cabinet on A; equaliser, modulation, delay and reverb on B.
- Two amps at the same time: Split-Mix. Gate and drives before the split, one amp with its cabinet on each path, delay and reverb after the mix.
- Clear repeats that do not blur the dry sound: Split-Mix with the split after the cabinet. Delay and reverb on B with a high Mix; Level B of the mixer sets how much is heard.
- Stage amp and mixing desk: Y-A/B. Shared effects before the split, the path to the desk with a cabinet, the path to the amp without.
- Two instruments with their own outputs: Parallel. Two instruments into one output: A/B-Y, each with its own amp, shared reverb after the mix.
For two paths:
- Each path needs its own cabinet: an amp on B does not use the one that is on A before the mix.
- Two amps panned left and right only sound wide on two speakers or headphones. On one speaker leave both in the centre.
- Two amps together can sound thin. The user should try the polarity of B both ways and keep the fuller one.
Set it with set_routing, then set_split and set_mix. read_patch shows their names and values.`,

  design: `Choose effects with search_effects: it knows the real gear each one is based on. Take the model of the same gear first. If there is none: same family, same technology, same behaviour, and tell the user.
Order that works for most patches: gate, wah, compressor, drive or fuzz, amp, cabinet or IR, equaliser, modulation, delay, reverb. Change it for a reason:
- The gate cuts long notes: lower its Threshold first. Only then try it after the drive.
- A vintage phaser or vibe: in front of the amp, less clear and more part of the sound.
- A volume pedal for swells: in front of the delay, so that the repeats ring on. As a master volume: last.
Rules:
- Headphones, flat speaker, PA or USB: every path with an amp needs ONE cabinet or IR behind it. A NAM model or clone that already includes a cabinet needs none. A real guitar amp: no amp model and no cabinet.
- Models that exist as AMP and as PRE AMP: take AMP, unless the user has their own power amp.
- Stereo effects go behind the amp and the cabinet, with no mono block after them. In front of them the sound becomes mono again.
- Keep room for loudness: leave one free block behind the last effect that colours the sound (amp, drive, compressor), or put a neutral Para EQ 1 there. With two paths it must be behind the point where they join.
- Sounds without an amp (acoustic, direct, piezo) come out much quieter: always plan an equaliser with a Level for them.
- Delay and reverb: start with a Mix of 15 to 25, and let the user turn it up in the band, not alone in the room. One reverb for the whole patch is enough. The more distortion, the less reverb.
- Delay time: in ms when the source gives ms. Otherwise Sync on, the tempo of the song, and Tap tempo on a footswitch. Trail on for delay and reverb, so that they do not stop when the scene changes.
- A block that is off still takes its place. Take blocks out that no scene uses.
- User IR, NAM Slot and Sound Clone play the user's own files (list_files): the patch works only where the same file is in the same slot.`,

  gear: `Start from the kind of sound, then look up the family with search_effects. The names are Hotone's nicknames. What you found in the sources about the song comes before this list.
- Clean: Black, Silver, Jazz. Light compressor, spring reverb.
- Funk: Black, Jazz. Compressor with a fast attack, less bass.
- Chime, edge of breakup: Voxy, Match, Emperor. Slap or dotted-eighth delay.
- Blues: Tweed, Baseman, Marshell Blues. Low-gain drive on a footswitch.
- Classic rock: Marshell 45, 50, SLP. Boost for the solo, plate reverb.
- Hard rock: Marshell 800, 900, Fryman. Gate, mid boost for the solo.
- Metal rhythm: Rector, Eddie, Engle, Dizzle, Soloist Lead. Gate, tight drive in front of the amp, almost no reverb.
- Ambient: any clean amp. Volume swells, long delay and reverb, parallel path.
- Bass: Ampage, Tang Bass, Messe Bass. Compressor, bass cabinet, a clean path under the drive (Split-Mix).
Gain:
- Choose the amp for its gain range, then set the gain: a clean amp pushed to its limit and a high-gain amp turned down do not sound the same.
- Use less gain than you think, above all for fast muted parts and double-tracked guitars. Most values run from 0 to 100 without a unit: start moderate, say that it is a guess, and let the user's ears decide.
- Tight rhythm: a mid-push drive (Green Drive, Precise Attack) with Gain 0 to 20 and Volume high, in front of the amp. For the sound of the pedal itself: a clean amp with a full drive or fuzz.
Cabinet: small open 1x12 or 2x12 for clean and edge of breakup, closed 4x12 for rock and metal. It changes the sound more than most amp knobs. On full-range speakers a Low Cut of 80 to 100 Hz and a High Cut of 6 to 9 kHz remove rumble and fizz.
Compressor: light, and for a reason. In quiet scenes with hard attacks (acoustic, clean arpeggio, no amp) it can cost loudness, because its attack lets the peaks through: measured on a real Stage, switching it off gave 6 to 10 dB more in three such scenes. If such a scene stays too quiet, offer the user to try without.
If the guitar on the record is very different from the user's, a gentle Para EQ 1 in front of drive and amp can help. Few dB, and tell the user.`,

  scenes: `A scene is one sound of the song. The effects are the same in all scenes; on / off, values, volume and tempo belong to the scene.
- One scene per part that sounds different, in the order of the song, named after the part (7 characters at most). Two parts with the same sound are one scene.
- Give each scene its role: rhythm (chords), riff (low repeated line), arpeggio (single notes of a chord), fill (short phrases), solo (the line that must stand out, louder: also a melody that carries the intro). The role decides how loud the scene starts. The name does not decide, the playing does.
- Scenes you do not use sound like scene 1 and keep the names Scene 3, Scene 4 and so on. That is normal.
- Build scene 1 completely, then the others. Scenes follow it until a value is changed in them, and a later change in scene 1 reaches the ones that still follow. Changing effects, order or routing later can undo work in the other scenes.
- Change few things per scene: a drive on or off, amp gain, delay Mix, scene volume. Big changes are easy to hear, but harder to keep equally loud. A real difference comes from gain and effects, not from volume.
- A scene cannot swap an effect for another one. For two amps, put both in the chain and switch them.
- The number of scenes depends on the pedal: 5 on the Stage, 4 on the Ampero II, 3 on the Stomp. With 3: clean, rhythm, solo.`,

  levels: `Loudness cannot be calculated from the values. Build, then let the user compare at the volume they really play. Louder always seems better, so compare carefully.
Gain and loudness are two things: set the sound with the gain controls first, then the loudness, in this order:
1. Drive pedals: on and off about equally loud, unless it is a boost. Correct with the Volume of the drive.
2. The amp: set its Volume, Master and Output for the sound. As on the real amp, they can change the distortion too, so they are not the way to correct a scene that is too quiet.
3. Scene volume: match the scenes with it. Leave it out in make_patch: the app starts with a careful value. Chords and riffs about equally loud, single notes as loud as the chords around them.
4. A solo: a few points more scene volume, and a little more middle. More gain alone makes it quieter in the mix.
Still too quiet? Keep scene volumes at 70 or below, so that the user can turn up by hand, and raise the Level of an equaliser behind the amp: it is clean, and the sound of the amp does not move. Never the reverb or the delay, and not gain or sustain: that changes the sound.
- Measured on a real Stage: one Para EQ 1 gives at most about 6 dB more (Level 100 instead of 50). AC Sim Volume 100 instead of 50 gives about 10 dB, Dual Pitch Output 6 dB, and with two joined paths the Master of the mixer 6 dB (set_mix, for all scenes at once).
- No scene may have volume 0. A Level at 0 can be intended: it may switch a path off.
- Leave room below clipping: a hard touch is much louder than soft playing.
- Drive pedals with a lot of gain hiss, and a gate in front does not solve it. Use less pedal gain and more amp.
- Compare with a patch the user already likes: read it with read_patch, and let them switch between the two.`,

  controls: `Choose these last, when the chain is finished. A good default, unless the user wants something else. Keep it the same in all their patches: look at one of their patches with read_patch first, and copy its habits.
- Footswitches 1 to 5: one scene each (make_patch does that). On free ones: a drive or boost, a modulation or a delay on and off, and Tap tempo when a delay follows the tempo. 6 and 7 are off in a new draft: give them the jobs they have in the user's other patches.
- Quick knobs: 1 the gain of the main amp or drive, 2 its treble or tone, 3 the Mix of the reverb. Choose blocks that are on in most scenes.
- Expression pedal 1: a wah if the song has one. No pedal connected: leave it out. Otherwise a Volume block behind the amp and in front of delay and reverb, so that echoes ring out. Heel 1, toe 100. Heel 0 only if the user wants silence and the tuner there: with Link VOL on, the pedal opens it at 0.
- A target cannot be a Level that the loudness needs.
Give these to make_patch in "changes": set_footswitch, set_knob, set_exp.`,

  listening: `You cannot hear the pedal. This is how the user and you find the right sound together.
- BEFORE the first sound of a new patch, tell the user to turn the speakers down.
- Ask the user to play every scene, at the volume they really play, and in the band or with the record if they can. Ask about ONE thing at a time, in plain words: too loud or too quiet against the scene before? too dark, too sharp? too much distortion, or too little? does the echo get in the way?
- Loudness first, then gain, then tone, then echo and reverb: each step changes how the next one is heard.
- Small steps, one change at a time, with edit_patch: the user hears it at once, and undo_edit takes it back. Say what you changed and by how much.
What the words often mean:
- "too quiet", scene volume already at 70: the Level of an equaliser behind the amp (topic levels). No equaliser and no free block there: make room, take out a block that no scene needs.
- "gets lost in the band": a little more middle and volume, less gain and less reverb. More gain makes a solo smaller, not louder.
- "breaks up where it should be clean", or crackles: too loud inside the chain. Lower the output of the block in front, not only the scene volume.
- "hiss": less gain in the drive pedal, more from the amp; then the gate.
- "the attack jumps out", or "the picking disappears": look at the compressor, and let the user hear the scene without it. Without one, a scene with hard attacks stays a little quieter: say so.
- "no sound": a block that is off, a muted input or output, a file missing in its slot, or Side Chain of the gate on the wrong input.
In the demo there is no sound at all: you can only practise how to build there.
The user's ears have the last word. When they are happy, stop.`,
};
export const TOPICS = Object.keys(GUIDE);
