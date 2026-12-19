// Every GLOBAL setting of the Stage with an explanation for the setting and for each value. Our own words, facts from manual V1.7.0.
// Setting: name (as on the pedal), about, options [value, label, text], def (factory value), tip (advice), and where to read it:
//   page + at = byte in a global page; sure = measured on a Stage (jpfaria), otherwise the app shows "not confirmed".
//   No page = the app cannot read it: the explanation is still shown.
// kind: 'choice' (default), 'switch', 'db', 'channel', 'bpm', 'number', 'fs', 'action'.

const SWITCH = (off, on) => [[0, 'Off', off], [1, 'On', on]];
const SOURCE = (jack) => [
  [0, 'Normal', `Your sound with effects, plus the audio from the computer, goes to ${jack}.`],
  [1, 'USB Only', `Only the computer is heard from ${jack}. Use it while you monitor through recording software, otherwise you hear yourself twice.`],
  [2, 'Dry', `The guitar without effects, plus the audio from the computer, goes to ${jack}.`]];
const USB_OUT = [[0, 'USB OUT OFF', 'No audio from the computer on this output.'], [1, 'USB OUT 1/2', 'The main pair: normal playback from the computer.'],
  [2, 'USB OUT 3/4', 'A second pair, chosen in your recording software.'], [3, 'USB OUT 5/6', 'A third pair, chosen in your recording software.'], [4, 'USB OUT 7/8', 'A fourth pair, chosen in your recording software.']];
const INPUT = [[0, 'E.GT', 'Electric guitar or bass.'], [1, 'A.GT', 'Acoustic guitar or another acoustic instrument with a pickup.'], [2, 'Line', 'Keyboard, synthesizer or another line-level source.']];
const LEVEL = [[0, 'Inst', 'Instrument level: for a guitar amp or another pedal.'], [1, 'Line', 'Line level, louder: for a mixer, an audio interface or an active speaker.']];
const NO_CAB = [[0, 'Off', 'Cabs work as saved in the patch. Right for an FRFR speaker, headphones or a mixer.'], [1, 'CAB Only', 'Bypasses the built-in CAB blocks on this side.'],
  [2, 'IR Only', 'Bypasses the IR blocks on this side.'], [3, 'CAB+IR', 'Bypasses both on this side. Right for a real guitar amp or cabinet.']];
const JACK = (first) => [[0, first, 'An expression pedal is plugged in. CALIBRATE appears on the pedal.'], [1, 'Single FS', 'One external footswitch.'], [2, 'Dual FS', 'Two external footswitches on one stereo cable.']];

export const FS_HELP = [
  ['EXP 1/2', 'Changes the pedal between EXP 1 and EXP 2, for example wah and volume. This is the job for a toe switch.'],
  ['Bank + / Bank −', 'Next or previous bank of five patches.'], ['Patch + / Patch −', 'Next or previous patch.'], ['Scene 1 to 5', 'Goes to that scene of the current patch, without a gap in the sound.'],
  ['A1 to B6 On/Off', 'Turns the block in that position on or off.'], ['Tap Tempo', 'Tap the tempo with your foot.'], ['Tuner', 'Opens and closes the tuner.'],
  ['Looper / Looper Exit', 'Opens or closes the looper screen.'], ['Loop Rec/Play, Stop, Undo/Redo', 'Controls the looper without opening it.'], ['Loop 1/2 SPD, Looper Rev', 'Half speed and reverse for the loop.'],
  ['Drum, Drum Play/Stop', 'Opens the drum screen, or starts and stops the drums.']];

export const SETTINGS = [
  { id: 'io', title: 'Input and output', about: 'What is plugged into the jacks and how loud it leaves the pedal.', rows: [
    { name: 'INPUT MODE (L)', page: 1, at: 0, sure: 1, def: 0, options: INPUT, about: 'Matches the left input to your instrument.', tip: 'Leave it on E.GT for an electric guitar.' },
    { name: 'INPUT MODE (R)', page: 1, at: 1, sure: 1, def: 0, options: INPUT, about: 'The same for the right input. With an XLR cable plugged in, the pedal offers Line and Mic instead.' },
    { name: '48V (R)', page: 1, at: 9, sure: 1, kind: 'switch', def: 0, options: SWITCH('No power on the XLR input.', 'Sends 48 volts to a condenser microphone.'), about: 'Phantom power for a microphone on the right input. It goes back to Off every time you switch the pedal on.', tip: 'Turn it on only for a microphone that needs it.' },
    { name: 'UNBAL. OUTPUT', page: 1, at: 2, sure: 1, def: 0, options: LEVEL, about: 'Level of the two jack outputs.' },
    { name: 'BAL. OUTPUT', page: 1, at: 3, sure: 1, def: 1, options: LEVEL, about: 'Level of the two XLR outputs. The phones are not affected.' },
    { name: 'NO CAB MODE (L)', page: 1, at: 15, sure: 1, def: 0, options: NO_CAB, about: 'Takes the cabinet out of the left outputs for every patch, without changing your patches.', tip: 'Keep it Off for an FRFR speaker or headphones, or the sound turns harsh and fizzy.' },
    { name: 'NO CAB MODE (R)', page: 1, at: 16, sure: 1, def: 0, options: NO_CAB, about: 'The same for the right outputs. Left and right can differ: for example, left to a real amp and right to the mixer.' },
    { name: 'UNBAL. SOURCE', page: 1, at: 6, sure: 1, def: 0, options: SOURCE('the jack outputs'), about: 'What the jack outputs play.', tip: 'If you hear nothing or only a dry guitar, look here first.' },
    { name: 'BAL. SOURCE', page: 1, at: 10, sure: 1, def: 0, options: SOURCE('the XLR outputs and the phones'), about: 'What the XLR outputs and the phones play.' },
    { name: 'FX SND SOURCE', page: 1, at: 7, sure: 1, def: 0, options: SOURCE('the FX SND jacks'), about: 'What the FX SND jacks play. How the patch uses the FX loop also matters.' },
    { name: 'BYPASS MODE', page: 1, at: 8, sure: 1, def: 1, options: [[0, 'Analog Bypass', 'A direct wire from input to output. Phones and XLR go silent, and delay or reverb tails are cut.'], [1, 'DSP Bypass', 'The signal passes through the pedal without effects. All outputs and tails keep working.']], about: 'What happens when you bypass the whole pedal by holding MODE.', tip: 'Use DSP Bypass with headphones or XLR. Analog helps when a fuzz after the pedal sounds wrong.' },
    { name: 'POWER-ON', page: 1, at: 11, sure: 1, def: 0, options: [[0, 'Normal', 'Starts with the volume you used last.'], [1, 'Mute', 'Starts silent, until you turn the volume up.']], about: 'The volume when you switch the pedal on.', tip: 'Mute protects your ears and your speaker.' },
  ] },
  { id: 'controls', title: 'Footswitches and pedals', about: 'How the footswitches choose patches, and what is plugged into EXP/CTRL.', rows: [
    { name: 'PATCH FS FUNC', page: 7, at: 14, def: 51, options: [[51, 'Patch', 'A second press does nothing.'], [52, 'Patch/FX Slot 1', 'A second press turns Effects Slot 1 of the patch on or off.'], [53, 'Patch/Scene 2', 'A second press goes to scene 2.'], [54, 'Patch/Bypass', 'A second press bypasses the pedal.']], about: 'What happens in Patch Mode when you press the footswitch of the patch you are already on.', tip: 'Patch/Scene 2 gives you two sounds per footswitch: rhythm, then lead.' },
    { name: 'BANK SEL MODE', page: 8, at: 3, sure: 1, def: 0, options: [[0, 'Initial', 'The sound changes as soon as you change the bank.'], [1, 'Wait', 'The old sound stays until you choose a patch in the new bank.']], about: 'What happens when you change the bank.', tip: 'Wait is safer on stage.' },
    { name: 'AUTO CAB MATCH', page: 8, at: 0, sure: 1, kind: 'switch', def: 0, options: SWITCH('The cab stays as it is.', 'Changing the AMP model also picks its matching CAB.'), about: 'Chooses a cabinet for you while you build a sound.', tip: 'Made for patches with one AMP and one CAB.' },
    { name: 'EXP/CTRL 1 FUNC', page: 7, at: 0, sure: 1, def: 0, options: JACK('EXP 1/2'), about: 'What is plugged into the EXP/CTRL 1 jack.' },
    { name: 'EXT FS1 (single)', page: 7, at: 2, sure: 1, kind: 'fs', def: 41, when: { at: 0, is: 1 }, about: 'The job of the single footswitch on EXP/CTRL 1.' },
    { name: 'EXT FS1 (dual)', page: 7, at: 4, sure: 1, kind: 'fs', def: 16, when: { at: 0, is: 2 }, about: 'The job of the first footswitch on EXP/CTRL 1.' },
    { name: 'EXT FS2 (dual)', page: 7, at: 5, sure: 1, kind: 'fs', def: 15, when: { at: 0, is: 2 }, about: 'The job of the second footswitch on EXP/CTRL 1.' },
    { name: 'EXP/CTRL 2 FUNC', page: 7, at: 1, sure: 1, def: 1, options: JACK('EXP 3'), about: 'What is plugged into the EXP/CTRL 2 jack.', tip: 'Toe switch of your expression pedal: Single FS here, EXP 1/2 as its job.' },
    { name: 'EXT FS3 (single)', page: 7, at: 3, sure: 1, kind: 'fs', def: 41, when: { at: 1, is: 1 }, about: 'The job of the single footswitch on EXP/CTRL 2.' },
    { name: 'EXT FS3 (dual)', page: 7, at: 6, sure: 1, kind: 'fs', def: 16, when: { at: 1, is: 2 }, about: 'The job of the first footswitch on EXP/CTRL 2.' },
    { name: 'EXT FS4 (dual)', page: 7, at: 7, sure: 1, kind: 'fs', def: 15, when: { at: 1, is: 2 }, about: 'The job of the second footswitch on EXP/CTRL 2.' },
    { name: 'CALIBRATE', kind: 'action', about: 'Teaches the pedal where heel and toe of your expression pedal are. The screen guides you: heel up, NEXT, toe down, NEXT.', tip: 'Do it when the effect does not reach its lowest or highest value.' },
    { name: 'GLOBAL TEMPO', page: 7, at: 15, sure: 1, kind: 'switch', def: 0, options: SWITCH('Each patch uses its own tempo.', 'One tempo for all patches. It stays when you change patch and is kept after power-off.'), about: 'One tempo for delays, modulation and drums that have Sync on.' },
    { name: 'Global tempo value', page: 7, at: 16, sure: 1, kind: 'bpm', range: [40, 300], when: { at: 15, is: 1 }, about: 'The tempo used while GLOBAL TEMPO is on. Set it with the tempo icon or with Tap Tempo.' },
  ] },
  { id: 'eq', title: 'Global EQ', about: 'One equalizer after all patches. Use it to correct the room or the speaker, not a single sound. USB recording is not affected.', eq: true, rows: [
    { name: 'Global EQ', page: 3, at: 'eq', sure: 1, kind: 'switch', def: 0, options: SWITCH('No global correction.', 'The bands that are on shape every patch.'), about: 'The main switch. Each band also has its own switch.', tip: 'If a patch is already heavy, the Global EQ can overload the pedal.' },
    { name: 'EQ output', page: 3, at: 'eqout', sure: 1, def: 2, options: [[0, 'Unbal.', 'Only the jack outputs.'], [1, 'Bal.', 'Only the XLR outputs.'], [2, 'All', 'Every output.']], about: 'Which outputs the Global EQ works on. For example, only the outputs to your speaker and not the XLR to the mixer.' },
    { name: 'EQ volume', page: 3, at: 'eqvol', sure: 1, kind: 'number', range: [0, 100], def: 50, about: 'The level after the EQ. Use it to make up for what the bands add or remove.' },
  ] },
  { id: 'usb', title: 'USB audio', about: 'Levels and routing when the pedal is the sound card of your computer.', rows: [
    { name: 'REC LEVEL (1/2)', page: 2, at: 0, sure: 1, kind: 'db', range: [-60, 20], def: 0, about: 'Recording level of chain A with effects, plus Bluetooth audio.' },
    { name: 'REC LEVEL (3/4)', page: 2, at: 1, sure: 1, kind: 'db', range: [-60, 20], def: 0, about: 'Recording level of chain B with effects. The same signal as 1/2 when the chains are in series.' },
    { name: 'REC LEVEL (5/6)', page: 2, at: 2, sure: 1, kind: 'db', range: [-60, 20], def: 0, about: 'Recording level of the FX RTN jacks.' },
    { name: 'REC LEVEL (7/8)', page: 2, at: 3, sure: 1, kind: 'db', range: [-60, 20], def: 0, about: 'Recording level of the dry guitar, straight from the inputs.', tip: 'Record 7/8 together with 1/2: you can change the sound later by re-amping.' },
    { name: 'MONITOR LEVEL', page: 2, at: 4, sure: 1, kind: 'db', range: [-60, 6], def: 0, about: 'How loud the computer plays through the pedal.' },
    { name: 'UNBAL. SOURCE', page: 2, at: 5, sure: 1, def: 1, options: USB_OUT, about: 'Which pair from the computer the jack outputs play.' },
    { name: 'BAL. SOURCE', page: 2, at: 6, sure: 1, def: 1, options: USB_OUT, about: 'Which pair from the computer the XLR outputs and the phones play.' },
    { name: 'FX SND SOURCE', page: 2, at: 7, sure: 1, def: 0, options: USB_OUT, about: 'Which pair from the computer the FX SND jacks play.' },
  ] },
  { id: 'midi', title: 'MIDI', about: 'For external controllers and for sharing a tempo with other devices.', rows: [
    { name: 'MIDI IN SOURCE', page: 6, at: 0, sure: 1, def: 3, options: [[0, 'TRS Only', 'Only the MIDI IN jack.'], [1, 'BT Only', 'Only Bluetooth.'], [2, 'USB Only', 'Only USB.'], [3, 'Mixed', 'All three together.']], about: 'Where the pedal accepts MIDI messages from.' },
    { name: 'INPUT CH (TRS)', page: 6, at: 1, sure: 1, kind: 'channel', def: 16, about: 'MIDI channel for the MIDI IN jack.' },
    { name: 'INPUT CH (BT)', page: 6, at: 8, sure: 1, kind: 'channel', def: 16, about: 'MIDI channel for Bluetooth.' },
    { name: 'INPUT CH (USB)', page: 6, at: 2, sure: 1, kind: 'channel', def: 16, about: 'MIDI channel for USB.' },
    { name: 'CLOCK SOURCE', page: 6, at: 7, sure: 1, def: 4, options: [[0, 'Internal', 'Only the tempo of the pedal.'], [1, 'TRS Only', 'Only the clock from the MIDI IN jack. Tap Tempo stops working.'], [2, 'USB Only', 'Only the clock from USB. Tap Tempo stops working.'], [3, 'External', 'The clock from the MIDI IN jack or USB.'], [4, 'Mixed', 'Pedal and external clock: the latest one wins.']], about: 'Who sets the tempo.' },
    { name: 'CLOCK OUT (TRS)', page: 6, at: 5, sure: 1, kind: 'switch', def: 0, options: SWITCH('No clock is sent.', 'The pedal sends its tempo to other devices and ignores an external clock.'), about: 'Sends the tempo from the MIDI OUT jack. It needs a clock source other than TRS Only or USB Only.' },
    { name: 'CLOCK OUT (USB)', page: 6, at: 6, sure: 1, kind: 'switch', def: 0, options: SWITCH('No clock is sent.', 'The pedal sends its tempo to the computer and ignores an external clock.'), about: 'Sends the tempo over USB.' },
  ] },
  { id: 'drum', title: 'Drums', about: 'The drum machine. It is not in the GLOBAL menu: open it with the drum icon in Patch Mode.', rows: [
    { name: 'DRUM SYNC', page: 10, at: 0, kind: 'switch', options: SWITCH('The drums have their own tempo.', 'The drums follow the patch tempo and Tap Tempo. Changing the drum tempo also changes the patch tempo.'), about: 'Ties the drums to the tempo of the patch.' },
    { name: 'VOLUME', page: 10, at: 1, kind: 'number', range: [0, 100], about: 'How loud the drums are.' },
    { name: 'TEMPO', page: 10, at: 2, kind: 'bpm', range: [40, 300], about: 'The speed of the drums.', tip: 'Start the drums first, then record the loop.' },
  ] },
  { id: 'display', title: 'Display', about: 'How the screen and the LED strip look.', rows: [
    { name: 'PATCH MODE', page: 8, at: 1, sure: 1, def: 0, options: [[0, 'Mode 1', 'Big patch number, with the three quick knobs below.'], [1, 'Mode 2', 'Big patch name.']], about: 'The main screen in Patch Mode.' },
    { name: 'STOMP MODE', page: 8, at: 12, sure: 1, def: 0, options: [[0, 'Footswitch', 'Shows what each footswitch does.'], [1, 'FX Chain', 'Shows the chain with its blocks.']], about: 'The first screen in Stomp Mode.' },
    { name: 'LANGUAGE', about: 'The language of the menus.' },
    { name: 'COLOR', page: 8, at: 5, sure: 1, def: 0, options: [[0, 'Gold', ''], [1, 'Red', ''], [2, 'Blue', ''], [3, 'Purple', ''], [4, 'Cyan', ''], [5, 'Green', ''], [6, 'Orange', '']], about: 'The accent colour of the screen.' },
    { name: 'DISPLAY TIME', page: 8, at: 6, sure: 1, def: 5, options: [[0, 'Always on', 'The screen never turns off.'], [1, '1 min', ''], [2, '5 min', ''], [3, '10 min', ''], [4, '20 min', ''], [5, '30 min', ''], [6, '40 min', ''], [7, '50 min', ''], [8, '60 min', '']], about: 'Turns the screen off after a while to save energy. Any touch or footswitch wakes it.' },
    { name: 'LED STRIP', page: 8, at: 10, sure: 1, def: 0, options: [[0, 'Normal', 'The length of the light shows the level.'], [1, 'Intensity', 'The brightness of the light shows the level.'], [2, 'OFF', 'The strip stays dark.']], about: 'How the LED strip shows the signal level.' },
    { name: 'BRIGHTNESS', page: 8, at: 9, sure: 1, kind: 'number', range: [0, 100], def: 50, about: 'Brightness of the screen.' },
  ] },
  { id: 'wireless', title: 'Bluetooth and internet', about: 'Wireless connections. Both Bluetooth switches go back to Off every time you switch the pedal on.', rows: [
    { name: 'Bluetooth AUDIO', kind: 'switch', options: SWITCH('No Bluetooth audio.', 'Play backing tracks from your phone. The device is called Ampero II Stage Audio.'), about: 'Music from your phone through the pedal.' },
    { name: 'Bluetooth CONTROL', kind: 'switch', options: SWITCH('No app and no Bluetooth MIDI.', 'Connects the phone app and Bluetooth MIDI pedals. SEARCH finds them.'), about: 'Control the pedal without a cable.' },
    { name: 'WLAN and Account', kind: 'action', about: 'Connects the pedal to your Wi-Fi and to your Hotone account. Needed for the community, backup and updates.' },
    { name: 'Backup and Restore', kind: 'action', about: 'Saves the whole pedal, with the global settings, to your Hotone account, and puts it back.', tip: 'Do it before every firmware update.' },
    { name: 'Firmware Update', kind: 'action', about: 'Downloads and installs new firmware without a computer. A red dot means that an update is ready.' },
  ] },
  { id: 'system', title: 'System', about: 'Firmware version and resets. A reset cannot be undone: make a backup first.', rows: [
    { name: 'About', kind: 'action', about: 'Shows the firmware version.' },
    { name: 'Reset global', kind: 'action', about: 'Puts all global settings back to the factory values. Your patches stay.' },
    { name: 'Reset patches', kind: 'action', about: 'Puts patches A01-1 to A21-5 back to the factory sounds. Your own patches in those places are lost.' },
    { name: 'Reset all data', kind: 'action', about: 'Deletes everything you saved and puts the whole pedal back to the factory state.' },
  ] },
];

// ---- Ampero II (MP-350): the same menus without Bluetooth, internet, LED strip and second EXP/CTRL jack (AmperoII/RE/KNOWLEDGE_BASE.md).
// Its global pages are not measured by us: every row is "not confirmed". Ids and bytes from IDS_AMPERO2 in globals.js (third-party
// captures of a real MP-350): the same as the Stage, except one EXP/CTRL jack (page 7) and GROUND LIFT. Drum page: not read.
const AMPERO2_DROP = new Set(['EXP/CTRL 2 FUNC', 'EXT FS3 (single)', 'EXT FS3 (dual)', 'EXT FS4 (dual)', 'LED STRIP', 'INPUT CH (BT)']);
const ampero2Row = (s) => {
  const r = { ...s, sure: 0 };
  if (s.page === 10) { delete r.page; delete r.at; } // drum page: not checked
  const at7 = { 'EXT FS1 (single)': 1, 'EXT FS1 (dual)': 2, 'EXT FS2 (dual)': 3, 'PATCH FS FUNC': 7, 'GLOBAL TEMPO': 8 }[s.name]; // one jack: other bytes
  if (s.page === 7 && at7 !== undefined) r.at = at7;
  if (s.name === 'Global tempo value') { delete r.page; delete r.at; delete r.when; }
  if (r.when?.at === 15) r.when = { ...r.when, at: 8 };
  if (s.name === 'MIDI IN SOURCE') r.options = [[0, 'DIN Only', 'Only the MIDI IN jack.'], [2, 'USB Only', 'Only USB.'], [3, 'Mixed', 'Both together.']];
  if (s.name === 'INPUT CH (TRS)') r.name = 'INPUT CH (DIN)';
  if (s.name === 'CLOCK OUT (TRS)') r.name = 'CLOCK OUT (DIN)';
  if (s.name === 'CLOCK SOURCE' && r.options) r.options = r.options.map(([v, t, x]) => [v, t.replace('TRS', 'DIN'), x.replace('MIDI IN jack', 'MIDI IN jack (DIN)')]);
  if (s.name === 'EXP/CTRL 1 FUNC') { r.name = 'EXP/CTRL FUNC'; r.about = 'What is plugged into the EXP/CTRL jack. The built-in pedal is EXP 1/2; the jack is EXP 3.'; r.options = JACK('EXP 3'); }
  if (s.name.startsWith('REC LEVEL (1/2)')) r.about = 'Recording level of chain A with effects.';
  if (s.name === 'Reset patches') r.about = 'Puts patches A01-1 to A31-4 back to the factory sounds. Your own patches in those places are lost.';
  if (s.name === 'PATCH MODE' && r.options) r.options = [[0, 'Mode 1', 'Big patch number.'], [1, 'Mode 2', 'Big patch name.']];
  return r;
};
const GROUND_LIFT = { name: 'GROUND LIFT', page: 1, at: 4, def: 0, kind: 'switch', options: SWITCH('The ground of the outputs is connected.', 'Lifts the ground of the XLR outputs, against hum from a ground loop.'), about: 'On the Ampero II this is a menu setting, not a switch on the back.', tip: 'Try it only when you hear hum with the XLR outputs connected.' };
export const AMPERO2_SETTINGS = SETTINGS.filter((g) => g.id !== 'wireless').map((g) => ({ ...g,
  about: g.id === 'display' ? 'How the screen looks.' : g.id === 'controls' ? 'How the footswitches choose patches, and what is plugged into the EXP/CTRL jack.' : g.id === 'midi' ? 'For external controllers (5-pin DIN or USB) and for sharing a tempo.' : g.about,
  rows: [...g.rows.filter((s) => !AMPERO2_DROP.has(s.name)).map(ampero2Row), ...(g.id === 'io' ? [GROUND_LIFT] : [])] }));

// ---- Ampero II Stomp (MP-300): one stereo pair of jacks in and out, no XLR, no Bluetooth, one EXP/CTRL jack, three quick knobs.
// Ids and bytes from IDS_STOMP in globals.js (dtnprt's captures of a real Stomp): "not confirmed" until someone tries them.
const OUT_SOURCE = [[0, 'Normal', 'Your sound with effects, plus the audio from the computer.'], [1, 'USB Only', 'Only the computer. Use it while you monitor through recording software, otherwise you hear yourself twice.'], [2, 'Dry', 'The guitar without effects, plus the audio from the computer.']];
const STOMP_IO = { id: 'io', title: 'Input and output', about: 'What is plugged into the jacks and how loud it leaves the pedal.', rows: [
  { name: 'INPUT MODE (L)', page: 1, at: 0, def: 0, options: INPUT, about: 'Matches the left input to your instrument.', tip: 'Leave it on E.GT for an electric guitar.' },
  { name: 'INPUT MODE (R)', page: 1, at: 1, def: 0, options: INPUT, about: 'The same for the right input.' },
  { name: 'OUTPUT LEVEL', page: 1, at: 13, def: 0, options: LEVEL, about: 'Level of the outputs.' },
  { name: 'OUTPUT SOURCE', page: 1, at: 14, def: 0, options: OUT_SOURCE, about: 'What the outputs play.', tip: 'If you hear nothing or only a dry guitar, look here first.' },
  { name: 'FX SND SOURCE', page: 1, at: 7, def: 0, options: OUT_SOURCE, about: 'What the FX SND jack plays. How the patch uses the FX loop also matters.' },
  { name: 'NO CAB MODE (L)', page: 1, at: 15, def: 0, options: NO_CAB, about: 'Takes the cabinet out of the left output for every patch, without changing your patches.', tip: 'Keep it Off for an FRFR speaker or headphones, or the sound turns harsh and fizzy.' },
  { name: 'NO CAB MODE (R)', page: 1, at: 16, def: 0, options: NO_CAB, about: 'The same for the right output. Left and right can differ: for example, left to a real amp and right to the mixer.' },
  { name: 'BYPASS MODE', page: 1, at: 8, def: 1, options: [[0, 'True Bypass', 'A direct wire from input to output. Delay or reverb tails are cut.'], [1, 'DSP Bypass', 'The signal passes through the pedal without effects. Tails keep working.']], about: 'What happens when you bypass the pedal.' },
] };
const STOMP_USB = (g) => ({ ...g, rows: [...g.rows.filter((s) => s.page === 2 && s.at <= 4).map((s) => ({ ...s, sure: 0, about: s.at === 0 ? 'Recording level of chain A with effects.' : s.about })),
  { name: 'OUTPUT SOURCE', page: 2, at: 8, def: 1, options: USB_OUT, about: 'Which pair from the computer the outputs play.' },
  { name: 'FX SND SOURCE', page: 2, at: 6, def: 0, options: USB_OUT, about: 'Which pair from the computer the FX SND jack plays.' }] });
const stompRow = (s) => {
  const r = ampero2Row(s);
  if (s.name === 'GLOBAL TEMPO') r.at = 5; // dtnprt: byte 5 of page 7 on the Stomp
  if (r.when?.at === 8) r.when = { ...r.when, at: 5 };
  if (s.name === 'EXP/CTRL 1 FUNC') { r.about = 'What is plugged into the EXP/CTRL jack.'; r.options = JACK('EXP 1/2'); }
  if (s.name === 'MIDI IN SOURCE') r.options = [[0, 'DIN Only', 'Only the MIDI IN jack.'], [1, 'USB Only', 'Only USB.'], [2, 'Mixed', 'Both together.']]; // read only (globals.js)
  if (s.name === 'Reset patches') r.about = 'Puts patches A00-1 to A32-3 back to the factory sounds. Your own patches in those places are lost.';
  if (s.name === 'PATCH MODE' && r.options) r.options = [[0, 'Mode 1', 'Big patch number, with the three quick knobs below.'], [1, 'Mode 2', 'Big patch name.']];
  return r;
};
const STOMP_DROP = new Set([...AMPERO2_DROP, 'EQ output', 'BRIGHTNESS']); // one output pair: the EQ output choice is not known on the Stomp
export const STOMP_SETTINGS = SETTINGS.filter((g) => g.id !== 'wireless').map((g) => (g.id === 'io' ? STOMP_IO : g.id === 'usb' ? STOMP_USB(g) : { ...g,
  about: g.id === 'display' ? 'How the screen looks.' : g.id === 'controls' ? 'How the footswitches choose patches, and what is plugged into the EXP/CTRL jack.' : g.id === 'midi' ? 'For external controllers (5-pin DIN or USB) and for sharing a tempo.' : g.about,
  rows: g.rows.filter((s) => !STOMP_DROP.has(s.name)).map(stompRow) }));

/** The settings list of a device profile (profile.js). */
export const settingsFor = (profile) => ({ ampero2: AMPERO2_SETTINGS, stomp: STOMP_SETTINGS })[profile?.id] ?? SETTINGS;
