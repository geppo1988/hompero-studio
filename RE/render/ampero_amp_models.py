# New amp models for the Ampero II Stage amp list (exec'd by amps_ampero.py AFTER PMR/amp_models.py, so amp(), row(),
# eq(), vh4_items(), PLEXI, MK … from PMR are available). Same format as PMR/amp_models.py:
# panel item = (kind, u, v, {opts}); u, v = fractions of the panel width / height (0,0 = bottom left).
# Real look minus logos: the panel carries only control names. "(?)" = look / layout from memory, not verified.
# Sizes W x D x H in cm; for a combo only the AMP part (short box, chassis panel to the camera), as in PMR.


def ampero_mats():
    """Extra materials (called after amps.py mats())."""
    C.basketweave("cloth_wheat", (0.66, 0.55, 0.38), (0.40, 0.30, 0.18), pepper=0.45)          # 60s Fender brownface
    C.basketweave("cloth_oxblood", (0.24, 0.05, 0.04), (0.10, 0.02, 0.02), pepper=0.4)
    C.basketweave("cloth_hiwatt", (0.58, 0.58, 0.56), (0.32, 0.32, 0.32), pepper=0.5, cell=0.22)
    C.basketweave("cloth_grey", (0.42, 0.42, 0.43), (0.10, 0.10, 0.11), pepper=0.55)
    C.basketweave("cloth_fawn", (0.62, 0.52, 0.40), (0.30, 0.24, 0.17), pepper=0.5)
    C.levant("levant_blonde", (0.52, 0.42, 0.27), cell=0.22, rough=0.5)
    C.levant("levant_bluecheck", (0.05, 0.09, 0.22), cell=0.5, strength=0.8, rough=0.5)
    C.levant("levant_green", (0.03, 0.09, 0.05), cell=0.22)
    L.principled("panel_brown", (0.13, 0.065, 0.035), rough=0.35, coat=0.4)
    L.principled("panel_silverface", (0.74, 0.75, 0.77), rough=0.3, metal=1.0, aniso=0.6)
    L.principled("knob_wheat", (0.72, 0.62, 0.45), rough=0.3, coat=0.4)


# ---------------------------------------------------------------- helpers
def fender_items(normal, vib, names=("NORMAL", "VIBRATO"), bright=(True, True), tail=None):
    """Fender front-panel layout (blackface / silverface / brownface): per channel 2 jacks (+ BRIGHT toggle) then
    the knobs; tail = items on the right (default jewel + STANDBY + POWER). One channel if vib is empty."""
    groups = [g for g in (normal, vib) if g]
    nk = sum(len(g) for g in groups)
    s = min(0.065, (0.785 - 0.135 * len(groups) - 0.03) / max(1, nk - len(groups)))
    it = []
    u = 0.035
    for gi, g in enumerate(groups):
        g0 = u
        it += [("jack", u, 0.62), ("jack", u, 0.25)]
        if bright[gi]:
            it.append(("toggle", u + 0.04, 0.42, dict(l="BRIGHT")))
        k0 = u + 0.085
        it += row(g, k0, k0 + s * (len(g) - 1), 0.4)
        g1 = k0 + s * (len(g) - 1) + 0.03
        if len(groups) > 1:
            it.append(("line", g0 - 0.02, 0.86, dict(x2=g1)))
            it.append(("text", (g0 + g1) / 2, 0.93, dict(l=names[gi], ls=0.42)))
        u = g1 + 0.02
    it += tail if tail is not None else [("jewel", 0.87, 0.45, dict(c="red", r=0.7)),
                                         ("toggle", 0.92, 0.42, dict(l="STANDBY")),
                                         ("toggle", 0.965, 0.42, dict(l="POWER"))]
    return it


def blackface(key, W, normal, vib, D=24.0, panel_h=8.5, bright=(True, True), cloth="cloth_silver", silver=False,
              cover="levant_black", tail=None):
    pmat, ink = ("panel_silverface", "ink_black") if silver else ("panel_black", "ink_white")
    amp(key, [], size=(W, D, 24.0), cover=cover, round=1.2, border=(2.0, 2.0, 2.0, 2.2), inset=0.6,
        handle=dict(w=20, m="plastic_black"),
        bands=[("cloth", None, dict(m=cloth)), ("tolex", 2.5, {}),
               ("panel", panel_h, dict(mat=pmat, ink=ink, style="fender", r=1.0, label="above", lsize=0.42,
                                       items=fender_items(normal, vib, bright=bright, tail=tail)))])


def brownface(key, W, normal, vib, D=24.0, cover="levant_brown", bright=(False, False), knob="pointer:knob_wheat"):
    """6G brownface: brown tolex, wheat cloth, brown front panel, wheat / cream flat knobs, white labels."""
    amp(key, [], size=(W, D, 24.0), cover=cover, round=1.2, border=(2.0, 2.0, 2.0, 2.2), inset=0.6,
        handle=dict(w=20, m="leather_brown"),
        bands=[("cloth", None, dict(m="cloth_wheat")), ("tolex", 2.5, {}),
               ("panel", 8.5, dict(mat="panel_brown", ink="ink_white", style=knob, r=1.0, label="above",
                                   lsize=0.42, items=fender_items(normal, vib, names=("NORMAL", "VIBRATO"),
                                                                  bright=bright)))])


def tweed_top(key, W, H, knobs, jacks=2, D=21.0, handle_w=14):
    """5F tweed: lacquered tweed, brown/gold cloth, chrome top-mounted panel (drawn facing the camera),
    brown pointer knobs with printed numbers."""
    js = [("jack", 0.08 + 0.08 * i, 0.62, dict(l=f"INPUT {i + 1}")) for i in range(jacks)]
    k0 = 0.08 + 0.08 * jacks + 0.08
    k1 = k0 + 0.12 * (len(knobs) - 1)
    amp(key, [], size=(W, D, H), cover="tweed", round=1.6, border=(2.2, 2.2, 2.5, 2.5), inset=0.7,
        handle=dict(w=handle_w, m="leather_brown"), feet=False,
        bands=[("cloth", None, dict(m="cloth_brown_gold")), ("tolex", 2.5, {}),
               ("panel", 8.0, dict(mat="panel_chrome", ink="ink_black", style="chicken:knob_brown", r=1.25,
                                   label="below", lsize=0.55, marks="num", screws=(1,),
                                   items=js + row(knobs, k0, k1, 0.62)
                                   + [("toggle", 0.84, 0.62, dict(l="POWER")), ("jewel", 0.93, 0.62, dict(c="red", r=0.75))]))])


def head_cloth_panel(key, size, cover, cloth, pn, panel_h=8.0, piping=None, handle=None, corners=None, top_panel=True,
                     **kw):
    """Generic head: panel strip on top (or at the bottom if top_panel=False) + cloth."""
    bands = [("cloth", None, dict(m=cloth)), ("panel", panel_h, pn)]
    if not top_panel:
        bands = bands[::-1]
    spec = dict(size=size, cover=cover, border=(2.0, 2.0, 2.0, 2.0), handle=handle or dict(w=22), bands=bands, **kw)
    if piping:
        spec.update(piping=piping, piping_r=0.25)
    if corners:
        spec.update(corners=(corners, "all"), corner_size=3.5)
    amp(key, [], **spec)


# ---------------------------------------------------------------- Fender tweed
# Tweed Chap = 5F1 Champ: one VOLUME knob, 2 inputs, tiny box. (Champ has no tone control.)
tweed_top("tweed_champ", 41.0, 20.0, ["VOLUME"], jacks=2, D=19.0, handle_w=12)
# Tweed Prince = 5F2-A Princeton: VOLUME + TONE, 2 inputs.
tweed_top("tweed_princeton", 46.0, 21.0, ["VOLUME", "TONE"], jacks=2, D=20.0)

# ---------------------------------------------------------------- Fender blackface (AB763 / AA763 / AA964)
# Black Deluxe / Black Deluxe+ = Deluxe Reverb (Normal / Vibrato channel)
blackface("deluxe_reverb_bf", 62.0, ["VOLUME", "TREBLE", "BASS"],
          ["VOLUME", "TREBLE", "BASS", "REVERB", "SPEED", "INTENSITY"], bright=(False, False))
# Black Prince = Princeton AA964 (non-reverb): one channel, VOLUME TREBLE BASS SPEED INTENSITY
blackface("princeton_bf", 51.0, ["VOLUME", "TREBLE", "BASS", "SPEED", "INTENSITY"], [], bright=(False,), D=22.0)
# Black Super = Super Reverb AB763 (4x10)
blackface("super_reverb_bf", 62.0, ["VOLUME", "TREBLE", "MIDDLE", "BASS"],
          ["VOLUME", "TREBLE", "MIDDLE", "BASS", "REVERB", "SPEED", "INTENSITY"])
# Black Vibra = Vibroverb AA763 (1x15): normal no middle, vibrato with reverb (?)
blackface("vibroverb_bf", 62.0, ["VOLUME", "TREBLE", "BASS"],
          ["VOLUME", "TREBLE", "BASS", "REVERB", "SPEED", "INTENSITY"])

# ---------------------------------------------------------------- Fender silverface
# Silver Twin = 70s Twin Reverb (master volume): silver panel, black labels, silver/turquoise sparkle cloth
blackface("twin_silver", 66.0, ["VOLUME", "TREBLE", "MIDDLE", "BASS"],
          ["VOLUME", "TREBLE", "MIDDLE", "BASS", "REVERB", "SPEED", "INTENSITY", "MASTER"], D=26.5, silver=True)
# Silver Master = Bandmaster head (silverface AB763, piggyback head, no reverb)
blackface("bandmaster_silver", 61.0, ["VOLUME", "TREBLE", "BASS"],
          ["VOLUME", "TREBLE", "MIDDLE", "BASS", "SPEED", "INTENSITY"], D=22.0, silver=True)

# ---------------------------------------------------------------- Fender brownface (6G, 1960-63) + Vibro-King
# Brown Vibra = Vibrolux 6G11: one row VOLUME TREBLE BASS SPEED INTENSITY (?)
brownface("vibrolux_brown", 56.0, ["VOLUME", "TREBLE", "BASS", "SPEED", "INTENSITY"], [])
# Brown Concert = Concert 6G12 (4x10): Normal + Vibrato, PRESENCE on the vibrato side (?)
brownface("concert_brown", 66.0, ["VOLUME", "TREBLE", "BASS"],
          ["VOLUME", "TREBLE", "BASS", "SPEED", "INTENSITY", "PRESENCE"])
# Brown Super = Super 6G4 (2x10): Normal + Vibrato, PRESENCE (?)
brownface("super_brown", 60.0, ["VOLUME", "TREBLE", "BASS"],
          ["VOLUME", "TREBLE", "BASS", "SPEED", "INTENSITY", "PRESENCE"])
# Brown King = Vibro-King (Custom Shop 1993): blonde tolex, wheat cloth, brown panel (?), FAT switch
amp("vibroking", [], size=(66.0, 26.0, 24.0), cover="levant_blonde", round=1.2, border=(2.0, 2.0, 2.0, 2.2), inset=0.6,
    handle=dict(w=20, m="leather_brown"),
    bands=[("cloth", None, dict(m="cloth_wheat")), ("tolex", 2.5, {}),
           ("panel", 8.5, dict(mat="panel_brown", ink="ink_white", style="pointer:knob_wheat", r=1.0, label="above",
                               lsize=0.42, items=[("jack", 0.035, 0.62), ("jack", 0.035, 0.25),
                                                  ("toggle", 0.075, 0.42, dict(l="BRIGHT")),
                                                  ("knob", 0.12, 0.4, dict(l="VOLUME")),
                                                  ("toggle", 0.165, 0.42, dict(l="FAT"))]
                               + row(["TREBLE", "BASS", "MID"], 0.215, 0.335, 0.4)
                               + row(["DWELL", "MIX", "TONE"], 0.42, 0.54, 0.4)
                               + row(["SPEED", "INTENSITY"], 0.62, 0.70, 0.4)
                               + [("line", 0.40, 0.86, dict(x2=0.56)), ("text", 0.48, 0.93, dict(l="REVERB", ls=0.42)),
                                  ("line", 0.60, 0.86, dict(x2=0.72)), ("text", 0.66, 0.93, dict(l="VIBRATO", ls=0.42)),
                                  ("jewel", 0.80, 0.45, dict(c="red", r=0.7)), ("toggle", 0.87, 0.42, dict(l="STANDBY")),
                                  ("toggle", 0.94, 0.42, dict(l="POWER"))]))])

# ---------------------------------------------------------------- VOX AC15 (vintage-style, Top Boost)
amp("ac15", [], size=(61.0, 25.0, 23.0), cover="vinyl_black", round=1.2, border=(2.2, 2.2, 2.2, 2.2),
    piping="white", piping_r=0.28, handle=dict(w=18, kind="dog"),
    bands=[("cloth", None, dict(m="cloth_vox", sep="piping_white")),
           ("panel", 7.5, dict(mat="panel_copper", ink="ink_black", style="chicken:knob_cream", r=1.15, label="above",
                               lsize=0.5, items=[("jack", 0.04, 0.4, dict(l="HI")), ("jack", 0.09, 0.4, dict(l="LO"))]
                               + row(["VOLUME", "VOLUME", "TREBLE", "BASS", "REVERB", "SPEED", "DEPTH", "TONE CUT",
                                      "MASTER"], 0.16, 0.80, 0.38)
                               + [("toggle", 0.87, 0.4, dict(l="STANDBY")), ("toggle", 0.93, 0.4, dict(l="POWER")),
                                  ("jewel", 0.975, 0.42, dict(c="red", r=0.6))]))])

# ---------------------------------------------------------------- Hiwatt DR103: panel at the BOTTOM, light grey cloth above
amp("dr103", [], size=(76.0, 26.0, 28.0), cover="vinyl_black", border=(2.0, 2.0, 2.0, 2.0), handle=dict(w=22),
    bands=[("panel", 7.0, dict(mat="panel_black", ink="ink_white", style="skirt:knob_black", r=1.1, label="above",
                               lsize=0.42, trim="chrome",
                               items=[("jack", 0.04, 0.6, dict(l="NORMAL")), ("jack", 0.04, 0.22),
                                      ("jack", 0.09, 0.6, dict(l="BRILLIANT")), ("jack", 0.09, 0.22)]
                               + row(["NORMAL", "BRILLIANT", "BASS", "TREBLE", "MIDDLE", "PRESENCE", "MASTER"],
                                     0.18, 0.74, 0.38)
                               + [("toggle", 0.83, 0.42, dict(l="STANDBY")), ("toggle", 0.89, 0.42, dict(l="MAINS")),
                                  ("jewel", 0.95, 0.45, dict(c="red", r=0.6))])),
           ("cloth", None, dict(m="cloth_hiwatt"))])

# ---------------------------------------------------------------- Gibson Scout (mid-60s combo) (?)
# Look from memory: dark tolex, silver cloth, brushed metal front panel, black numbered knobs (?)
amp("scout", [], size=(50.0, 22.0, 22.0), cover="vinyl_darkgrey", round=1.4, border=(2.0, 2.0, 2.0, 2.2), inset=0.6,
    handle=dict(w=16, m="plastic_black"),
    bands=[("cloth", None, dict(m="cloth_silver")), ("tolex", 2.0, {}),
           ("panel", 7.5, dict(mat="panel_silver", ink="ink_black", style="fender", r=1.0, label="above", lsize=0.45,
                               items=[("jack", 0.05, 0.6, dict(l="1")), ("jack", 0.05, 0.22, dict(l="2"))]
                               + row(["VOLUME", "TREBLE", "BASS", "REVERB", "DEPTH", "FREQ"], 0.15, 0.75, 0.38)
                               + [("toggle", 0.86, 0.42, dict(l="POWER")), ("jewel", 0.93, 0.45, dict(c="red", r=0.6))]))])

# ---------------------------------------------------------------- Matchless DC-30 (black, white piping, grey/black cloth)
amp("dc30", [], size=(68.0, 26.0, 22.0), cover="levant_black", border=(2.0, 2.0, 2.0, 2.0), piping="white",
    piping_r=0.25, handle=dict(w=20),
    bands=[("cloth", None, dict(m="cloth_blackgrey")),
           ("panel", 7.0, dict(mat="panel_black", ink="ink_white", style="chicken:knob_black", r=1.1, label="above",
                               lsize=0.45, items=[("jack", 0.04, 0.42, dict(l="CH 1")), ("jack", 0.09, 0.42, dict(l="CH 2"))]
                               + row(["VOLUME", "BASS", "TREBLE"], 0.16, 0.30, 0.36)
                               + [("knob", 0.37, 0.36, dict(l="VOLUME")), ("knob", 0.43, 0.36, dict(l="TONE", s="pointer"))]
                               + row(["CUT", "MASTER"], 0.52, 0.59, 0.36)
                               + [("jewel", 0.70, 0.45, dict(c="amber", r=0.6)), ("toggle", 0.80, 0.42, dict(l="STANDBY")),
                                  ("toggle", 0.88, 0.42, dict(l="POWER"))]))])

# ---------------------------------------------------------------- Orange AD30 / AD200B (orange, picture frame, white panel)
def orange(key, size, items):
    amp(key, [], size=size, cover="levant_orange", border=(3.2, 3.2, 3.2, 3.2), frame=("levant_orange", 0.8),
        piping="white", piping_r=0.3, handle=dict(w=18, kind="dog"), corners=("corner_black", "all"), corner_size=3.2,
        bands=[("cloth", None, dict(m="cloth_orange_beige")),
               ("panel", 7.0, dict(mat="panel_white", ink="ink_black", style="pointer", r=1.0, label="above",
                                   lsize=0.4, items=items))])


orange("ad30", (53.0, 26.0, 27.0), [("toggle", 0.05, 0.42, dict(l="MAINS")), ("toggle", 0.11, 0.42, dict(l="STANDBY"))]
       + row(["VOLUME", "BASS", "TREBLE", "GAIN"], 0.20, 0.42, 0.38) + row(["VOLUME", "BASS", "TREBLE", "GAIN"], 0.53, 0.75, 0.38)
       + [("text", 0.31, 0.88, dict(l="CH 1", ls=0.4)), ("text", 0.64, 0.88, dict(l="CH 2", ls=0.4)),
          ("jack", 0.86, 0.42, dict(l="CH 1")), ("jack", 0.94, 0.42, dict(l="CH 2"))])
orange("ad200b", (60.0, 28.0, 28.0), [("toggle", 0.05, 0.42, dict(l="MAINS")), ("toggle", 0.11, 0.42, dict(l="STANDBY"))]
       + row(["VOLUME", "TREBLE", "MIDDLE", "BASS", "GAIN"], 0.24, 0.78, 0.38)
       + [("jack", 0.90, 0.42, dict(l="INPUT"))])

# ---------------------------------------------------------------- Grindrod Pendragon PG20C (?) — look not verified
amp("pendragon", [], size=(56.0, 24.0, 22.0), cover="levant_wine", border=(2.0, 2.0, 2.0, 2.0), piping="gold",
    piping_r=0.22, handle=dict(w=18, m="leather_brown"),
    bands=[("cloth", None, dict(m="cloth_fawn")),
           ("panel", 7.0, dict(mat="panel_cream", ink="ink_black", style="chicken:knob_black", r=1.05, label="above",
                               lsize=0.45, items=[("jack", 0.05, 0.42, dict(l="INPUT")), ("toggle", 0.11, 0.42, dict(l="BRIGHT"))]
                               + row(["VOLUME", "GAIN", "TREBLE", "MIDDLE", "BASS"], 0.20, 0.66, 0.36)
                               + [("toggle", 0.74, 0.42, dict(l="BOOST")), ("toggle", 0.82, 0.42, dict(l="STANDBY")),
                                  ("toggle", 0.89, 0.42, dict(l="POWER")), ("jewel", 0.95, 0.45, dict(c="red", r=0.6))]))])

# ---------------------------------------------------------------- Trainwreck Express / Liverpool (hand-built heads) (?)
TW = [("jack", 0.05, 0.42, dict(l="INPUT")), ("toggle", 0.11, 0.42, dict(l="BRIGHT"))] \
    + row(["VOLUME", "TREBLE", "MIDDLE", "BASS", "PRESENCE"], 0.20, 0.62, 0.36) \
    + [("toggle", 0.74, 0.42, dict(l="STANDBY")), ("toggle", 0.82, 0.42, dict(l="POWER")),
       ("jewel", 0.90, 0.45, dict(c="red", r=0.6))]
head_cloth_panel("tw_express", (60.0, 24.0, 25.0), "levant_black", "cloth_saltpepper",
                 dict(mat="panel_black", ink="ink_white", style="chicken:knob_black", r=1.15, label="above", lsize=0.45,
                      items=TW), piping="white")
head_cloth_panel("tw_liverpool", (56.0, 24.0, 24.0), "levant_brown", "cloth_wheat",
                 dict(mat="panel_black", ink="ink_white", style="chicken:knob_cream", r=1.1, label="above", lsize=0.45,
                      items=TW), piping="gold")

# ---------------------------------------------------------------- Bad Cat Hot Cat 30 (?) — black, chrome panel, chicken heads
amp("hotcat30", [], size=(66.0, 26.0, 23.0), cover="levant_black", border=(2.0, 2.0, 2.0, 2.0), piping="white",
    piping_r=0.25, handle=dict(w=20),
    bands=[("cloth", None, dict(m="cloth_blackgrey")),
           ("panel", 7.0, dict(mat="panel_chrome", ink="ink_black", style="chicken:knob_black", r=1.05, label="above",
                               lsize=0.42, items=[("jack", 0.04, 0.42, dict(l="INPUT"))]
                               + row(["VOLUME", "BRIGHT"], 0.11, 0.18, 0.36)
                               + row(["GAIN", "BASS", "EDGE", "TREBLE", "VOLUME"], 0.27, 0.53, 0.36)
                               + row(["REVERB", "CUT", "MASTER"], 0.62, 0.74, 0.36)
                               + [("text", 0.145, 0.9, dict(l="CH 1", ls=0.4)), ("text", 0.40, 0.9, dict(l="CH 2", ls=0.4)),
                                  ("toggle", 0.83, 0.42, dict(l="STANDBY")), ("toggle", 0.89, 0.42, dict(l="POWER")),
                                  ("jewel", 0.95, 0.45, dict(c="amber", r=0.6))]))])

# ---------------------------------------------------------------- Dumble Overdrive Special head (?)
amp("ods", [], size=(66.0, 25.0, 24.0), cover="levant_black", border=(2.0, 2.0, 2.0, 2.0), handle=dict(w=22),
    bands=[("cloth", None, dict(m="cloth_grey")),
           ("panel", 9.0, dict(mat="panel_black", ink="ink_white", style="skirt:knob_black", r=0.95, label="above",
                               lsize=0.4, items=[("jack", 0.035, 0.42, dict(l="INPUT"))]
                               + [("toggle", 0.08 + i * 0.04, 0.42, dict(l=l))
                                  for i, l in enumerate(["BRIGHT", "MID", "DEEP", "ROCK/JAZZ", "PAB"])]
                               + row(["VOLUME", "TREBLE", "MIDDLE", "BASS", "OD", "LEVEL", "RATIO", "MASTER", "PRESENCE"],
                                     0.32, 0.82, 0.36)
                               + [("toggle", 0.88, 0.42, dict(l="STANDBY")), ("toggle", 0.93, 0.42, dict(l="POWER")),
                                  ("jewel", 0.97, 0.45, dict(c="red", r=0.55))]))])

# ---------------------------------------------------------------- Dr. Z Route 66 head (?) — black tolex, salt & pepper
head_cloth_panel("route66", (56.0, 24.0, 23.0), "levant_black", "cloth_saltpepper",
                 dict(mat="panel_black", ink="ink_white", style="chicken:knob_black", r=1.1, label="above", lsize=0.45,
                      items=[("jack", 0.05, 0.42, dict(l="HI")), ("jack", 0.11, 0.42, dict(l="LO"))]
                      + row(["VOLUME", "BASS", "TREBLE", "CUT"], 0.22, 0.58, 0.36)
                      + [("jewel", 0.70, 0.45, dict(c="amber", r=0.6)), ("toggle", 0.80, 0.42, dict(l="STANDBY")),
                         ("toggle", 0.88, 0.42, dict(l="POWER"))]), piping="black")

# ---------------------------------------------------------------- Ampeg B-15 Portaflex (blue check vinyl, chassis panel)
amp("b15", [], size=(50.0, 26.0, 22.0), cover="levant_bluecheck", round=1.6, border=(2.0, 2.0, 2.0, 2.0),
    handle=dict(w=16, m="plastic_black"), corners=("chrome", "all"), corner_size=3.0,
    bands=[("cloth", None, dict(m="cloth_grey")),
           ("panel", 7.5, dict(mat="panel_silver", ink="ink_black", style="skirt:knob_black", r=1.1, label="above",
                               lsize=0.45, items=[("jack", 0.05, 0.6, dict(l="1")), ("jack", 0.05, 0.22, dict(l="2"))]
                               + row(["VOLUME", "BASS", "TREBLE"], 0.15, 0.37, 0.38)
                               + row(["VOLUME", "BASS", "TREBLE"], 0.46, 0.68, 0.38)
                               + [("toggle", 0.80, 0.42, dict(l="STANDBY")), ("toggle", 0.87, 0.42, dict(l="POWER")),
                                  ("jewel", 0.94, 0.45, dict(c="red", r=0.6)),
                                  ("box", 0.01, 0.05, dict(x2=0.99, y2=0.07, ink="ink_blue"))]))])

# ---------------------------------------------------------------- Marshall 1958 "18 Watt" combo (gold plexi panel on top)
amp("m1958", [], size=(60.0, 22.0, 24.0), border=(2.0, 2.0, 2.0, 2.0), piping="white", handle=dict(w=20),
    bands=[("cloth", None, dict(m="cloth_saltpepper")),
           ("panel", 7.5, dict(MK, mat="panel_plexi",
                               items=[("toggle", 0.06, 0.42, dict(l="MAINS")), ("jewel", 0.12, 0.45, dict(c="red", r=0.7)),
                                      ("toggle", 0.18, 0.42, dict(l="STANDBY"))]
                               + row(["SPEED", "INTENSITY", "TONE", "VOLUME 1", "VOLUME 2"], 0.29, 0.73, 0.38)
                               + [("jack", 0.84, 0.66, dict(l="TREMOLO", ly=None)), ("jack", 0.92, 0.66, dict(l="NORMAL")),
                                  ("jack", 0.84, 0.22), ("jack", 0.92, 0.22)]))])

# ---------------------------------------------------------------- Marshall 1959 Super Lead 100 W (same recipe as PMR jtm50)
amp("slp1959", [], size=(74.0, 21.5, 31.0), border=(2.2, 2.2, 2.2, 2.2), piping="white", handle=dict(w=24),
    bands=[("cloth", None, dict(m="cloth_saltpepper")),
           ("panel", 8.0, dict(MK, mat="panel_plexi", items=PLEXI))])

# ---------------------------------------------------------------- Mesa/Boogie JP-2C (3 ch + 2 graphic EQs)
JP = [("jack", 0.025, 0.42, dict(l="INPUT"))]
JP += row(["GAIN", "TREBLE", "MID", "BASS", "PRES", "MASTER"], 0.07, 0.30, 0.68) \
    + row(["GAIN", "TREBLE", "MID", "BASS", "PRES", "MASTER"], 0.36, 0.59, 0.68) \
    + row(["GAIN", "TREBLE", "MID", "BASS", "PRES", "MASTER"], 0.07, 0.30, 0.2) \
    + [("text", 0.185, 0.93, dict(l="CH 1", ls=0.36)), ("text", 0.475, 0.93, dict(l="CH 2", ls=0.36)),
       ("text", 0.185, 0.45, dict(l="CH 3", ls=0.36)),
       ("toggle", 0.38, 0.2, dict(l="MODE")), ("toggle", 0.44, 0.2, dict(l="SHRED")), ("toggle", 0.50, 0.2, dict(l="PULL"))] \
    + eq(0.64, 0.77, 0.42, V5, F5) + eq(0.81, 0.94, 0.42, (0.5, 0.6, 0.35, 0.6, 0.5), F5)
amp("jp2c", [], size=(56.0, 27.0, 27.0), cover="bronco_black", border=(1.8, 1.8, 1.8, 1.8), handle=dict(w=18),
    bands=[("cloth", None, dict(m="cloth_jute_black")),
           ("panel", 10.0, dict(mat="panel_black", ink="ink_white", style="skirt:knob_black", r=0.7, label="above",
                                lsize=0.3, items=JP))])

# ---------------------------------------------------------------- Diezel VH4 silver-panel version (PMR vh4 = blue)
amp("vh4_silver", [], size=(73.5, 28.0, 30.5), border=(1.6, 1.6, 1.6, 1.6), inset=0.5, handle=dict(w=22),
    corners=("corner_black", "all"), corner_size=3.5,
    bands=[("panel", None, dict(mat="panel_silver", ink="ink_black", style="chrome", r=1.0, label="above", lsize=0.42,
                                screws=(1,), items=vh4_items()))])
