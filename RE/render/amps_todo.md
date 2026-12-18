# Amp pictures (categories 4 AMP + 5 PRE AMP) — status per pic key

Source of the effect info: `specs/amps.json` (99 app names, 62 pic keys).
Amp models: **reused** = key of PocketMaster `pedal_render/amp_models.py` (PMR, render exists in PMR `out_amp/<key>/`, do
not touch); **new** = `ampero_amp_models.py` (this folder). Builder: `amps_ampero.py` (copy of PMR `amps.py`, imports PMR
`pedal_lib` / `cab_mats`, execs both model tables, hero view by default).

    blender -b --factory-startup -t 3 -P amps_ampero.py -- <out dir> <samples> <key1,key2|all> hero

Preview (8 samples, hero) of all 29 new keys: `preview_amp/<key>/<key>_hero.png` (+ `preview_amp/sheet_new.jpg`).
Final quality (PMR uses 32 samples): still to do by the main session. `(?)` = look from memory, not verified.

## Amp models (kind "amp")
| key | status | basedOn (real amp) | used by |
|---|---|---|---|
| tweed_champ | new | Fender Tweed Champ 5F1 | Tweed Chap |
| tweed_deluxe | reused | Fender Tweed Deluxe 5E3 | Tweed Lux |
| tweed_princeton | new | Fender Tweed Princeton 5F2-A | Tweed Prince |
| bassman59 | reused | Fender Bassman 5F6-A | Baseman Norm, Baseman Bright |
| twin65 | reused | Fender '65 Twin Reverb | Black Twin |
| deluxe_reverb_bf | new | Fender Deluxe Reverb (blackface) | Black Deluxe, Black Deluxe+ |
| princeton_bf | new | Fender Princeton AA964 (blackface) | Black Prince |
| super_reverb_bf | new | Fender Super Reverb AB763 | Black Super |
| vibroverb_bf | new | Fender Vibroverb AA763 | Black Vibra |
| vibroking | new (?) panel colour | Fender Vibro-King | Brown King Clean, Brown King Drive |
| vibrolux_brown | new | Fender Vibrolux 6G11 (brownface) | Brown Vibra |
| concert_brown | new | Fender Concert 6G12 (brownface) | Brown Concert |
| super_brown | new | Fender Super 6G4 (brownface) | Brown Super |
| twin_silver | new | Fender Twin Reverb AC568 (silverface) | Silver Twin |
| bandmaster_silver | new | Fender Bandmaster (silverface) | Silver Master |
| supro | reused | Supro Dual-Tone 1624T | Superb Dual Clean, Superb Dual Drive |
| ac15 | new | VOX AC15 Top Boost | Voxy 15 TB |
| ac30hw | reused | VOX AC30HW | Voxy 30HW Norm, Voxy 30HW TB |
| dr103 | new | Hiwatt DR103 | Hiway 103 Norm |
| scout | new (?) | Gibson Scout | Watchman |
| jc120 | reused | Roland JC-120 | Jazz Clean |
| chieftain | reused | Matchless Chieftain 212 | Emperor Clean, Emperor Drive |
| dc30 | new | Matchless DC-30 | Match 30 Clean |
| ad30 | new | Orange AD30 | Tang A30 Clean, Tang A30 Drive |
| lonestar | reused | Mesa/Boogie Lone Star | Superstar Clean, Superstar Drive |
| shiva | reused | Bogner Shiva 20th Anniversary | Glacian Clean, Glacian Drive |
| drz | reused | Dr. Z Maz 38 Sr. | Dr. 38 Clean, Dr. 38 Drive |
| route66 | new (?) | Dr. Z Route 66 | Dr. 66 |
| pendragon | new (?) weakest | Grindrod Pendragon PG20C | Pendragon Clean, Pendragon Clean+, Pendragon Drive |
| tw_express | new (?) | Trainwreck Express | Press Wrecker |
| tw_liverpool | new (?) | Trainwreck Liverpool | Pool Wrecker |
| hotcat30 | new (?) | Bad Cat Hot Cat 30 | Hot Kitty Clean, Hot Kitty Drive |
| ods | new (?) | Dumble Overdrive Special | Dumbell ODS 1, Dumbell ODS 2 |
| m1958 | new | Marshall 1958 18 W combo | Marshell Blues |
| jtm45 | reused | Marshall JTM45 | Marshell 45, 45+, 45 Jump |
| jtm50 | reused | Marshall JMP 50 | Marshell 50, 50+, 50 Jump |
| slp1959 | new (same recipe as jtm50) | Marshall Super Lead 1959 | Marshell SLP, SLP+, SLP Jump |
| jcm800 | reused | Marshall JCM800 2203 | Marshell 800 |
| jcm900 | reused | Marshall JCM900 4100 | Marshell 900 |
| be100 | reused | Friedman BE-100 | Fryman B, Fryman HB |
| ecstasy | reused | Bogner Ecstasy | Boger XT Blue V/M, Red V/M |
| slo100 | reused | Soldano SLO-100 | Soloist 100 Clean/Crunch/Lead (+ HQ) |
| jp2c | new | Mesa/Boogie JP-2C | Petrus Clean/Crunch/Lead HQ |
| mark2c | reused | Mesa/Boogie Mark IIC+ | Messe IIC+ |
| mark4 | reused | Mesa/Boogie Mark IV | Messe IV Lead |
| 5150 | reused | Peavey 5150 | Eddie 51 |
| savage120 | reused | ENGL Savage 120 E610 | Engle Saga 1, Engle Saga 2 |
| powerball2 | reused | ENGL Powerball II E645/2 | Powerengle Lead |
| vh4 | reused | Diezel VH4 (blue panel) | Dizzle VH B, VH+ B |
| vh4_silver | new | Diezel VH4 (silver panel) | Dizzle VH S, VH+ S |
| dualrect | reused | Mesa/Boogie Dual Rectifier | Rector Dual V, Rector Dual M |
| rockerverb | reused | Orange Rockerverb 100 | Tang R100 |
| svt | reused | Ampeg SVT | Ampage Classic |
| b15 | new (?) panel | Ampeg B-15 Portaflex | Ampage Flip |
| ac100 | reused | VOX AC100 | Voxy Bass |
| ad200b | new | Orange AD200B | Tang Bass |
| bass400 | reused | Mesa/Boogie Bass 400 | Messe Bass 400 |

Totals: 57 amp keys = 28 reused (all PMR models) + 29 new.

## Pedal-look pics (SPEC_FORMAT look, rendered by the pedal pipeline, not by amps_ampero.py)
| key | enclosure | basedOn | used by |
|---|---|---|---|
| alembic_f2b | rack | Alembic F-2B | Alchemy Pre |
| aer_colourizer | large | AER Colourizer 2 | Acoustic Pre |
| aer_dualmix | large | AER Dual Mix 2 | AC Mix CH1, AC Mix CH2 |
| ac_dual | standard | Hotone original | AC MG, AC PZ |
| power_amp | rack | Hotone original | Power Amp |
