# Effect info + look specs (Hompero Studio effect picker)

One JSON file per group in `RE/render/specs/<group>.json`:

```json
{
  "effects": {
    "<exact app name>": {
      "basedOn": "Ross Compressor",          // real unit it is modelled on, plain "Brand Model"; null for Hotone originals
      "about": "…",                           // OUR words, 1-2 sentences, max 35 words: what it sounds like / what it is for
      "tip": "…",                             // optional, max 20 words, a practical hint
      "pic": "<pic key>"                      // picture to show; several effects may share one (M/S versions, channels, mic positions)
    }
  },
  "pics": { "<pic key>": { …look… } }
}
```

Rules for the text: never copy Hotone's sentences (they are copyrighted); facts only (based on X, what it does), in plain English,
short sentences, no marketing words. Brand names only in `basedOn` and only as "based on" facts, like Hotone does.

## Look of a pedal / unit (pics)
```json
{ "enclosure": "boss|mxr|compact|standard|large|round|wedge|wah|volume|graphic|rack|tape|rotary|none",
  "color": "#RRGGBB", "finish": "gloss|metallic|matte|hammered|wrinkle|brushed|sparkle",
  "ink": "#RRGGBB",                       // text / label colour
  "knob": "classic|boss|chicken|chrome|big_skirt|davies", "knobColor": "#RRGGBB",
  "controls": ["SUSTAIN", "LEVEL"],       // labels printed on the unit = the controls of the REAL unit that our model has, max 6
                                          // (graphic: slider labels like "100","200",...; rack/tape: up to 8)
  "accent": {"kind": "stripe|band|panel|plate|none", "color": "#RRGGBB"},
  "footswitches": 1, "led": "red|green|blue|none",
  "name": "Comprosso",                    // text where the real logo is: OUR model name (the app name), never the real brand
  "basedOnLook": "Ross Compressor, grey box, 2 knobs" }   // one line: what it should look like, for the person checking
```
- Enclosures: boss = Boss compact; mxr = small MXR box; compact = 1590B (1-3 knobs, vertical); standard = 125B (up to 4 knobs);
  large = wide box (up to 6 knobs, 1-2 footswitches); round = Fuzz Face style; wedge = sloped vintage box; wah / volume = treadle;
  graphic = EQ pedal with sliders; rack = 19" studio unit (front panel, 1U-2U); tape = tape echo box; rotary = Leslie cabinet;
  none = no picture (FX loop, volume block, Sound Clone / NAM / user IR slots).
- Colours: as the real unit; Hotone originals: an original look that fits the category (do not imitate another brand).
