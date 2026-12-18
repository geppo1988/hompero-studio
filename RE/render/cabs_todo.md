# Ampero cab / speaker / acoustic pictures: status

Source of truth for which effect uses which picture: `specs/cabs.json` (`pics`). Cabs are built by `cabs_ampero.py`
(copy of PMR `cabs.py` + Ampero entries; PMR untouched), speakers by `speakers_ampero.py`. Previews (8 samples, hero only)
in `preview_cab/` and `preview_speaker/`; final renders are for the main session.

## Cabs (kind cab)

| model key | status | based on (look) | used by |
|---|---|---|---|
| `ac4_1x10` | new | VOX AC4-style small combo seen as a cab: black vinyl, brown diamond grille cloth, thin white piping, top handle | Voxy 1x10 A, Voxy 1x10 B, Voxy GRN 1x10, Voxy Custom 1x10 |
| `princeton1x10` | reused (PMR) | tweed Princeton-style small combo: lacquered tweed, brown / gold striped cloth, leather handle (PMR model) | TWD 1x10, TWD VN 1x10 |
| `gibson1x10` | new | 1950s Gibson GA-style small combo: brown covering, brown / gold striped cloth, gold piping, top handle | Golden 1x10 |
| `gibson1x12` | new | 1950s Gibson GA-style 1x12 combo: brown covering, brown / gold striped cloth, gold piping, top handle | Golden 1x12 |
| `brit1x12` | new | Marshall 1912-style 1x12 cab: black levant, black / gold basketweave cloth, white piping, black corners, top handle | UK Custom 1x12 |
| `tweed1x12` | new | Fender 5E3 Tweed Deluxe-style combo: lacquered tweed, brown / gold striped cloth, leather handle | TWD 1x12, TWD Dlx 1x12 |
| `deluxe1x12` | new | Fender blackface Deluxe Reverb-style combo: black tolex, silver grille cloth, white piping, plain top strip, handle | Black 1x12, Black Dlx 1x12 A, Black Dlx 1x12 B, Black Dlx 1x12 C |
| `bogner2x12` | new | Bogner-style closed 2x12: black bronco tolex, black cloth, silver piping, chrome corners, side handles | Boger 2x12 A, Boger 2x12 B |
| `shiva2x12` | new | Bogner Shiva-style 2x12 combo seen as a cab: black tolex, black cloth, silver piping, plain top strip, handle | Glacian 2x12 A, Glacian 2x12 B |
| `orange2x12` | new | Orange PPC212-style closed 2x12: orange tolex, beige basketweave cloth, black corners, side handles | Tang 2x12 A, Tang 2x12 B |
| `recto2x12` | new | Mesa Rectifier-style horizontal 2x12: black bronco tolex, black jute cloth, black corners, side handles | Messe 2x12, Rector 2x12 A, Rector 2x12 B, Rector 2x12 C |
| `ac30` | new | VOX AC30-style 2x12 combo seen as a cab: black vinyl, brown diamond grille cloth, white piping, top handle | Voxy 2x12 A, Voxy 2x12 B, Voxy Cream 2x12, Voxy Green 2x12, Voxy Gold 2x12 |
| `bogner4x10` | new | Bogner-style closed 4x10 (assumed look): black bronco tolex, black cloth, silver piping, chrome corners | Boger 4x10 A, Boger 4x10 B |
| `super4x10` | new | Fender blackface Super Reverb-style 4x10 combo: black tolex, silver grille cloth, white piping, plain top strip | Super 4x10 A, Super 4x10 B |
| `bogner4x12` | reused (PMR) | Bogner-style 4x12 (PMR model): black bronco tolex, black cloth, silver piping, chrome corners, casters | Boger 4x12 A, Boger 4x12 B |
| `diezel4x12` | reused (PMR) | Diezel-style straight 4x12 (PMR model): black vinyl, black cloth, black corners, casters | Dizzle 4x12 A, Dizzle 4x12 B |
| `evh4x12` | new | EVH 5150III-style slanted 4x12: black tolex, black cloth, black corners, side handles, casters | Eddie 4x12 A, Eddie 4x12 B |
| `engl4x12` | new | ENGL-style slanted 4x12: black tolex, black cloth, thin silver frame, black corners, casters | Engle 4x12 A, Engle 4x12 B |
| `friedman4x12` | new | Friedman-style slanted 4x12 (British look): black levant, black / gold cloth, white piping, black corners | Fryman 4x12 A, Fryman 4x12 B |
| `brit4x12_modern` | new | Marshall 1960A-style slanted 4x12, modern: black levant, black / gold cloth, white piping, black corners | UK Cream 4x12 |
| `brit4x12_check` | new | 1960s Marshall-style 4x12 with checkerboard (basketweave) cloth: black levant, white piping, black corners | UK Check 4x12 |
| `brit4x12` | reused (PMR) | Marshall 1960A-style slanted 4x12 (PMR model): black levant, salt & pepper cloth, white piping, corners | UK Green 4x12, UK Custom 4x12, UK Vintage 4x12, UK Black 4x12 |
| `brit1982b` | new | Marshall 1982B-style straight 4x12, taller than the 1960: black levant, black / gold cloth, white piping | UK 82 4x12 |
| `orange4x12` | new | Orange PPC412-style straight 4x12: orange tolex, beige basketweave cloth, black corners, side handles | Tang 4x12 A, Tang 4x12 B, Tang 4x12 C |
| `mesa4x12` | new | Mesa/Boogie-style straight 4x12: black bronco tolex, black jute cloth, black corners, side handles | Messe 4x12 A, Messe 4x12 B |
| `recto4x12` | reused (PMR) | Mesa Rectifier-style slanted 4x12 (PMR model): black bronco tolex, black jute cloth, black corners, casters | Rector 4x12 A, Rector 4x12 B, Rector 4x12 C, Rector 4x12 D |
| `svt210av` | new | Ampeg SVT-210AV-style 2x10: black tolex, silver / black striped cloth, white piping, chrome corners | Ampage 2x10 A, Ampage 2x10 B, Ampage 2x10 C, Ampage 2x10 D |
| `svt410hlf` | reused (PMR) | Ampeg SVT-410HLF-style 4x10 (PMR model): black vinyl, silver / black striped cloth, chrome corners | Ampage 4x10 A, Ampage 4x10 B, Ampage 4x10 C, Ampage 4x10 D |

PMR cabs in the table but not used by any Ampero effect: `champ1x8`, `tweed2x12`, `vibrolux1x12`, `twin2x12`, `ac15`, `lonestar2x12`, `jc2x12`, `brit2x12`, `6505_4x12`, `soldano4x12`, `mark210`, `svt410he`.

## Speakers (kind speaker, `speakers_ampero.py`)

| pic | speaker | status | look | used by |
|---|---|---|---|---|
| `spk_alnico_blue` | Celestion Alnico Blue | new (key `alnico_blue`) | 12-inch: grey pressed-steel frame, bright blue painted alnico magnet can, dark paper cone with ribbed surround, label on the can | Blue 1x12 Close, Blue 1x12 Open, Blue 2x12 Close, Blue 2x12 Open |
| `spk_g12h_creamback` | Celestion G12H-75 Creamback | new (key `g12h_creamback`) | 12-inch: grey pressed-steel frame, large ceramic magnet with a cream plastic cover, dark paper cone, label on the cover | G12H-C 1x12 Close, G12H-C 1x12 Open, G12H-C 2x12 Close, G12H-C 2x12 Open, G12H-C 4x12 |
| `spk_g12h_anniversary` | Celestion G12H Anniversary | new (key `g12h_anniversary`) | 12-inch: grey pressed-steel frame, heavy ceramic magnet with a black cover, dark paper cone, cream label (assumed colours) | G12H-A 2x12 Close, G12H-A 2x12 Open, G12H-A 4x12 |
| `spk_g12m_creamback` | Celestion G12M-65 Creamback | new (key `g12m_creamback`) | 12-inch: grey pressed-steel frame, ceramic magnet with a cream plastic cover, dark paper cone, label on the cover | G12M-C 2x12 Close, G12M-C 2x12 Open, G12M-C 4x12 |
| `spk_greenback` | Celestion G12M Greenback | new (key `greenback`) | 12-inch: grey pressed-steel frame, ceramic magnet with a green plastic back cover, dark paper cone, label on the cover | Green 2x12, Green 4x12 |
| `spk_vintage30` | Celestion Vintage 30 | new (key `vintage30`) | 12-inch: grey pressed-steel frame, ceramic magnet with a black cover, dark paper cone, cream label (assumed colours) | V30 2x12, V30 4x12 |
| `spk_g12_65` | Celestion G12-65 | new (key `g12_65`) | 12-inch: grey pressed-steel frame, large ceramic magnet with a black cover, dark paper cone, label on the cover (assumed colours) | G12-65 4x12 |

## Acoustic bodies (kind acoustic, drawn by the main session)

| pic | body | look | used by |
|---|---|---|---|
| `ac_dreadnought` | dreadnought | dreadnought steel-string: natural spruce top, dark rosewood-style back / sides, black pickguard | Dreadnought 1, Dreadnought 2 |
| `ac_om` | orchestra | OM (Orchestra Model) steel-string: smaller waist, natural spruce top, tortoise pickguard | Orchestral |
| `ac_jumbo` | jumbo | jumbo steel-string: large round lower bout, natural or sunburst top, large pickguard | Jumbo |
| `ac_hummingbird` | square_shoulder_dreadnought | Gibson Hummingbird-style square-shoulder dreadnought: cherry sunburst top, large decorated pickguard | Hum Bird |
| `ac_ga` | auditorium | GA (Grand Auditorium) steel-string with cutaway: natural spruce top, dark back / sides | Auditorium |
| `ac_classical` | classical | classical nylon-string: light spruce or cedar top, round soundhole with rosette, slotted headstock, no pickguard | Classical |
| `ac_mandolin` | mandolin | A-style (teardrop) mandolin: sunburst carved top, f-holes or oval soundhole, 8 strings | Mandolin |
| `ac_acoustic_bass` | acoustic_bass | fretless acoustic bass guitar: large jumbo-like body, natural top, long neck without frets | Fretless Bass |
| `ac_double_bass` | double_bass | upright double bass: large violin-shaped body, dark varnished wood, f-holes, endpin | Double Bass |

## No picture

- `user_ir` (enclosure none): User IR 1-50.

## Look doubts (no photo comparison done)

- `gibson1x10` / `gibson1x12`: single-tone brown covering, real 1950s Gibson combos are often two-tone brown / tan.
- `evh4x12`: black corners assumed (could be chrome); no piping.
- `engl4x12`: thin silver frame round the cloth assumed.
- `bogner4x10`: no reference, drawn like `bogner4x12`.
- `shiva2x12`: cloth / piping of the Shiva combo assumed (black cloth, silver piping).
- `orange2x12` / `orange4x12`: no piping, black corners.
- `brit4x12_modern`, `brit1982b`, `brit1x12`, `friedman4x12`: black / gold cloth (modern Marshall look); vintage cabs use PMR `brit4x12` (salt & pepper).
- `brit4x12_check`: own deterministic `checker_cloth` material (cab_mats.basketweave is random and read as TV noise).
- Speakers: G12H Anniversary, Vintage 30, G12-65 cover colours (black) and label colours assumed; frames all hammer grey.

## Preview status (8 samples, hero, RE/render/preview_cab + preview_speaker)

All 22 new cabs rendered without builder errors; checked visually: ac30, orange4x12, brit4x12_check, gibson1x12,
deluxe1x12, svt210av, brit1x12, ac4_1x10, shiva2x12, engl4x12, super4x10, brit1982b. Speakers: all 7 rendered.
