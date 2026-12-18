"""Hompero Studio: 3D pictures of the Stage's effects from look specs (RE/render/specs/*.json, format in SPEC_FORMAT.md).

    blender -b --factory-startup -t 6 -P pedals_ampero.py -- <out_dir> [samples] [pic keys | all] [specs json ...]

Generic builders per enclosure (boss, mxr, compact, standard, large, round, wedge, wah, volume, graphic, rack, tape, rotary),
real look minus logos: the only text is our model name and the control labels. One 3/4 "hero" view per picture.
Components and lights come from the PocketMaster pipeline (pedal_lib.py), which is not modified.
Coordinates: cm, x right, y to the rear, z up.
"""
import bpy, json, math, os, sys, glob
from mathutils import Matrix, Vector

import os
# folder of the shared Blender pedal_lib (Pocket Master project, not part of this repository); PEDAL_LIB overrides it
PMR = os.environ.get("PEDAL_LIB") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "PocketMaster", "RE", "cfw", "design", "img", "pedal_render")
sys.path.insert(0, PMR)
import pedal_lib as L
from pedal_lib import M

HERE = os.path.dirname(os.path.abspath(__file__))


# ------------------------------------------------------------------ helpers
def rgb(h, default=(0.5, 0.5, 0.5)):
    try:
        h = h.lstrip("#")
        c = tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
        return tuple(x ** 2.2 for x in c)          # sRGB -> linear
    except Exception:
        return default


def finish_mat(name, col, finish):
    if finish == "metallic" or finish == "sparkle":
        return L.paint(name, col, metallic=True)
    if finish == "matte":
        return L.principled(name, col, rough=0.75, bump_scale=200, bump_str=0.05)
    if finish == "hammered":
        return L.principled(name, col, rough=0.45, metal=0.6, coat=0.4, bump_scale=90, bump_str=0.35)
    if finish == "wrinkle":
        return L.principled(name, col, rough=0.8, bump_scale=140, bump_str=0.5)
    if finish == "brushed":
        return L.principled(name, col, rough=0.38, metal=0.9, bump_scale=500, bump_str=0.04)
    return L.paint(name, col)


def ink_mat(col):
    return L.principled("ink_" + "".join(f"{int(c * 255):02x}" for c in col), col, rough=0.45)


def T(name, body, size, x, y, z, mat, font=None, align="CENTER", rot=0.0, maxw=None):
    o = L.text(name, body, size, font or L.FONT_BOLD, mat, (x, y, z), rot_z=rot, align=align)
    if maxw:
        bpy.context.view_layer.update()
        if o.dimensions.x > maxw:
            o.data.size = size * maxw / o.dimensions.x
    return o


def knob_mats(sp):
    style = sp.get("knob", "classic")
    kc = sp.get("knobColor")
    if style == "chrome":
        return "classic", M["chrome"], M["alu"], M["ink_black"]
    if style == "chicken":
        m = L.principled("kn_chick", rgb(kc or "#e8dcc0"), rough=0.35)
        return "classic", m, m, M["ink_black"]
    if style == "davies":
        return "big_skirt", M["knob"], M["knob_top"], M["white"]
    if kc:
        c = rgb(kc)
        m = L.principled("kn_col", c, rough=0.32)
        light = sum(c) / 3 > 0.35
        return ("boss" if style == "boss" else "big_skirt" if style == "big_skirt" else "classic"), m, m, M["ink_black"] if light else M["white"]
    return {"boss": "boss", "big_skirt": "big_skirt"}.get(style, "classic"), None, None, None


def place_knobs(sp, top, controls, area, r, ink, lbl=0.24, below=True, z_off=0.0):
    """controls in rows inside area (x0, x1, y0, y1): 1-3 one row, 4 a row (wide) or 2 x 2, 5-6 two rows."""
    style, km, kt, kp = knob_mats(sp)
    x0, x1, y0, y1 = area
    n = len(controls)
    wide = (x1 - x0) > 2.6 * r * 4
    if n <= 3 or (n == 4 and wide):
        rows = [controls]
    elif n == 4:
        rows = [controls[:2], controls[2:]]
    else:
        rows = [controls[:3], controls[3:]]
    ys = [(y0 + y1) / 2] if len(rows) == 1 else [y1 - (y1 - y0) * 0.22, y0 + (y1 - y0) * 0.30]
    k = 0
    for row, y in zip(rows, ys):
        m = len(row)
        for i, lab in enumerate(row):
            x = (x0 + x1) / 2 if m == 1 else x0 + (x1 - x0) * i / (m - 1)
            kn = L.knob(f"k{k}", r, style, mat=km, top_mat=kt, ptr_mat=kp)
            kn.location = (x, y, top + z_off)
            T(f"l{k}", lab, lbl, x, y + (-1 if below else 1) * (r * 1.3 + 0.32), top + 0.004, ink, maxw=2.2 * r + 0.9)
            k += 1


def footswitch(top, x, y, ledcol, led_y):
    L.footswitch(f"fs{x:.1f}", top, x, y)
    if ledcol and ledcol != "none":
        L.led(f"led{x:.1f}", top, x, led_y, ledcol if ledcol in ("red", "green", "blue") else "red", r=0.17)


def jacks(Wd, y, z=1.6):
    L.jack("jack_in", Wd / 2, y, z, axis="x", sign=1)
    L.jack("jack_out", -Wd / 2, y, z, axis="x", sign=-1)


def body(Wd, Lg, H, mat, r=0.6, bev=0.3):
    L.rslab("body", -Wd / 2, Wd / 2, -Lg / 2, Lg / 2, 0, H, r=r, bev=bev, mat=mat)
    L.rslab("bottom", -Wd / 2 + 0.1, Wd / 2 - 0.1, -Lg / 2 + 0.1, Lg / 2 - 0.1, -0.2, 0.02, r=max(0.1, r - 0.1), bev=0.05, mat=M["inner"])
    return H


def accent(sp, top, x0, x1, y0, y1):
    a = sp.get("accent") or {}
    if a.get("kind") in (None, "none") or not a.get("color"):
        return None
    m = L.paint("accent", rgb(a["color"]))
    if a["kind"] == "stripe":
        L.rslab("accent", x0, x1, y0, y0 + (y1 - y0) * 0.22, top - 0.01, top + 0.02, r=0.15, bev=0.01, mat=m)
    else:                                   # band / panel / plate: a printed field where the knobs sit
        L.rslab("accent", x0, x1, y0, y1, top - 0.01, top + 0.02, r=0.3, bev=0.01, mat=m)
    return a["kind"]


def labels(sp):
    c = [str(x).upper()[:10] for x in (sp.get("controls") or [])]
    return c


# ------------------------------------------------------------------ enclosures
def stomp(sp, Wd, Lg, H, r=0.5, knob_r=0.7, nfs=None):
    col = rgb(sp.get("color", "#777777")); fin = sp.get("finish", "gloss")
    mat = finish_mat("paint", col, fin)
    top = body(Wd, Lg, H, mat, r=r)
    ink = ink_mat(rgb(sp.get("ink", "#111111")))
    ctl = labels(sp)[:6]
    n = len(ctl)
    nfs = nfs or max(1, min(2, int(sp.get("footswitches", 1) or 1)))
    kr = knob_r if n <= 3 else knob_r * 0.85
    yk1 = Lg / 2 - 0.9
    yk0 = Lg / 2 - (3.4 if n <= 3 or (n == 4 and Wd > 9) else 5.6)
    if accent(sp, top, -Wd / 2 + 0.45, Wd / 2 - 0.45, yk0 - 0.9, yk1 + 0.3) == "stripe":
        pass
    if n:
        place_knobs(sp, top, ctl, (-Wd / 2 + 0.6 + kr * 1.3, Wd / 2 - 0.6 - kr * 1.3, yk0, yk1 - kr), kr, ink,
                    lbl=0.27 if Wd < 8 else 0.34)
    ny = (yk0 - 1.3 + (-Lg / 2 + 3.2)) / 2
    T("name", sp.get("name", ""), 1.1 if Wd < 8 else 1.5, 0, ny, top + 0.004, ink, font=L.FONT_BLACK_IT, maxw=Wd - 1.2)
    fsy = -Lg / 2 + 2.0
    xs = [0.0] if nfs == 1 else [-Wd / 4, Wd / 4]
    for x in xs:
        footswitch(top, x, fsy, sp.get("led", "red"), fsy + 1.55)
    for sx in (-Wd / 2 + 0.5, Wd / 2 - 0.5):
        for sy in (-Lg / 2 + 0.5, Lg / 2 - 0.5):
            L.screw(f"scr{sx}{sy}", top, sx, sy, r=0.16)
    jacks(Wd, Lg / 2 - 2.6, H / 2)
    return top


def build_boss(sp):
    col = rgb(sp.get("color", "#777777")); met = sp.get("finish") in ("metallic", "sparkle")
    bodym = L.paint("boss_paint", col, metallic=met)
    ink = ink_mat(rgb(sp.get("ink", "#111111")))
    L.rslab("body", -3.62, 3.62, -6.45, 2.6, 0, 2.2, r=0.5, bev=0.25, mat=bodym)
    L.rslab("deck", -3.65, 3.65, 2.3, 6.45, 0, 5.3, r=0.5, bev=0.3, mat=bodym)
    L.rslab("bottom", -3.55, 3.55, -6.35, 6.35, -0.2, 0.02, r=0.45, bev=0.05, mat=M["inner"])
    top = 5.3
    lid_mx = Matrix.Translation((0, 2.15, 3.0)) @ Matrix.Rotation(math.radians(-3.0), 4, "X")
    with L.Frame(lid_mx):
        L.rslab("lid", -3.6, 3.6, -8.5, 0, -1.1, 1.3, r=0.45, bev=0.35, mat=bodym, segs=5)
        L.rslab("lid_rubber", -2.85, 2.85, -8.0, -3.35, 1.25, 1.42, r=0.3, bev=0.08, mat=M["rubber"])
        T("name", sp.get("name", ""), 0.88, 0, -2.45, 1.303, ink, font=L.FONT_BLACK_IT, maxw=6.3)
        ts = L.cyl("thumbscrew", 0.42, 0.45, 0, 32, mat=M["alu"], bev=0.05)
        ts.rotation_euler = (math.radians(90), 0, 0); ts.location = (0, -8.45, 0.65)
    ctl = labels(sp)[:5]
    n = len(ctl)
    if n:
        xs = {1: (0.0,), 2: (-0.83, 0.83), 3: (-1.67, 0.0, 1.67), 4: (-2.5, -0.83, 0.83, 2.5), 5: (-2.72, -1.36, 0.0, 1.36, 2.72)}[n]
        r = 0.55 if n <= 4 else 0.47
        style, km, kt, kp = knob_mats(dict(sp, knob="boss"))
        for i, (lab, x) in enumerate(zip(ctl, xs)):
            k = L.knob(f"k{i}", r, "boss", mat=km, top_mat=kt, ptr_mat=kp); k.location = (x, 4.2, top)
            T(f"l{i}", lab, 0.19 if n <= 4 else 0.16, x, 5.45, top + 0.003, ink, maxw=1.5)
    if sp.get("led", "red") != "none":
        L.led("LED_on", top, 0, 5.85 if n else 4.6, "red", r=0.14)
    L.jack("jack_in", 3.62, -1.5, 1.1, axis="x", sign=1)
    L.jack("jack_out", -3.62, -1.5, 1.1, axis="x", sign=-1)


def build_round(sp):
    col = rgb(sp.get("color", "#b01010")); mat = finish_mat("paint", col, sp.get("finish", "gloss"))
    ink = ink_mat(rgb(sp.get("ink", "#ffffff")))
    R, H = 7.4, 4.6
    L.cyl("body", R, H, 0, 128, mat=mat, bev=0.6)
    L.cyl("bottom", R - 0.1, 0.22, -0.2, 128, mat=M["inner"])
    ctl = labels(sp)[:3]
    style, km, kt, kp = knob_mats(sp)
    xs = {1: [0.0], 2: [-2.7, 2.7], 3: [-3.2, 0.0, 3.2]}.get(len(ctl), [])
    for i, (lab, x) in enumerate(zip(ctl, xs)):
        k = L.knob(f"k{i}", 0.85, style, mat=km, top_mat=kt, ptr_mat=kp); k.location = (x, 3.2, H)
        T(f"l{i}", lab, 0.3, x, 1.75, H + 0.004, ink, maxw=2.4)
    T("name", sp.get("name", ""), 0.95, 0, -0.6, H + 0.004, ink, font=L.FONT_BLACK_IT, maxw=8.5)
    L.footswitch("fs", H, 0, -3.6)
    L.jack("jack_in", R - 0.05, 2.0, 2.2, axis="x", sign=1)


def build_wedge(sp):
    col = rgb(sp.get("color", "#888888")); mat = finish_mat("paint", col, sp.get("finish", "hammered"))
    ink = ink_mat(rgb(sp.get("ink", "#111111")))
    Wd, Lg, h0, h1 = 13.0, 16.0, 3.0, 6.5
    L.prism_x("body", [(-Lg / 2, 0), (-Lg / 2, h0), (Lg / 2 - 5.0, h1), (Lg / 2, h1), (Lg / 2, 0)], -Wd / 2, Wd / 2, mat=mat, bev=0.4)
    L.rslab("bottom", -Wd / 2 + 0.1, Wd / 2 - 0.1, -Lg / 2 + 0.1, Lg / 2 - 0.1, -0.2, 0.02, r=0.3, bev=0.05, mat=M["inner"])
    ctl = labels(sp)[:4]
    place_knobs(sp, h1, ctl, (-Wd / 2 + 1.8, Wd / 2 - 1.8, Lg / 2 - 3.6, Lg / 2 - 1.0), 0.7, ink, lbl=0.24, below=True)
    slope = math.atan2(h1 - h0, Lg - 5.0)
    mid_y = (-Lg / 2 + Lg / 2 - 5.0) / 2
    mx = Matrix.Translation((0, mid_y, (h0 + h1) / 2)) @ Matrix.Rotation(slope, 4, "X")
    with L.Frame(mx):
        T("name", sp.get("name", ""), 1.05, 0, 1.2, 0.02, ink, font=L.FONT_BLACK_IT, maxw=Wd - 2)
        L.footswitch("fs", 0.0, 0, -2.4)
    jacks(Wd, Lg / 2 - 2.5, 2.4)


def build_treadle(sp, volume=False):
    col = rgb(sp.get("color", "#111111")); mat = finish_mat("paint", col, sp.get("finish", "gloss"))
    ink = ink_mat(rgb(sp.get("ink", "#dddddd")))
    Wd, Lg = 10.2, 25.4
    L.rslab("base", -Wd / 2, Wd / 2, -Lg / 2, Lg / 2, 0, 3.2, r=1.2, bev=0.5, mat=mat)
    L.rslab("bottom", -Wd / 2 + 0.1, Wd / 2 - 0.1, -Lg / 2 + 0.1, Lg / 2 - 0.1, -0.25, 0.02, r=1.0, bev=0.05, mat=M["inner"])
    py, pz = -Lg / 2 + 4.0, 3.2 + 1.6
    piv = L.link(bpy.data.objects.new("treadle_pivot", None))
    piv.location = (0, py, pz); piv.rotation_euler = (math.radians(9), 0, 0)
    t0, t1 = -Lg / 2 + 0.3 - py, Lg / 2 - 0.3 - py
    parts = [L.rslab("tr_shell", -Wd / 2 + 0.2, Wd / 2 - 0.2, t0, t1, 0, 1.3, r=1.0, bev=0.45, mat=mat),
             L.rslab("tr_rubber", -Wd / 2 + 0.8, Wd / 2 - 0.8, t0 + 1.0, t1 - 1.0, 1.2, 1.5, r=0.6, bev=0.1, mat=M["rubber"])]
    for i in range(14):
        y = t0 + 2.0 + i * 1.35
        if abs(y - (t0 + t1) / 2) < 3.2:
            continue
        parts.append(L.box(f"rib{i}", -Wd / 2 + 1.3, Wd / 2 - 1.3, y - 0.12, y + 0.12, 1.48, 1.62, mat=M["rubber"], bev=0.05, segs=2))
    acc = sp.get("accent") or {}
    plate = L.paint("plate", rgb(acc["color"])) if acc.get("color") else M["chrome"]
    parts.append(L.rslab("tr_plate", -2.6, 2.6, (t0 + t1) / 2 - 2.8, (t0 + t1) / 2 + 2.8, 1.45, 1.6, r=0.4, bev=0.06, mat=plate))
    parts.append(T("tr_name", sp.get("name", ""), 1.0, 0, (t0 + t1) / 2, 1.61, ink if acc.get("color") else M["ink_black"],
                   font=L.FONT_BLACK_IT, rot=math.radians(90), maxw=5.0))
    for p in parts:
        p.parent = piv
    L.prism_x("mech", [(py + 1.0, 3.0), (py + 1.0, pz - 0.4), (Lg / 2 - 1.0, pz + 1.6), (Lg / 2 - 1.0, 3.0)], -Wd / 2 + 0.8, Wd / 2 - 0.8, mat=M["inner"], bev=0)
    jacks(Wd, 6.0, 1.6)


def build_graphic(sp):
    col = rgb(sp.get("color", "#dddddd")); mat = finish_mat("paint", col, sp.get("finish", "gloss"))
    ink = ink_mat(rgb(sp.get("ink", "#111111")))
    ctl = [str(c)[:5] for c in (sp.get("controls") or ["100", "200", "400", "800", "1.6K", "3.2K", "6.4K"])][:10]
    n = len(ctl)
    Wd, Lg, H = max(7.3, 1.05 * n + 1.6), 12.9, 3.6
    top = body(Wd, Lg, H, mat, r=0.5)
    accent(sp, top, -Wd / 2 + 0.4, Wd / 2 - 0.4, 0.2, Lg / 2 - 0.4)
    for i, lab in enumerate(ctl):
        x = -Wd / 2 + 0.8 + (Wd - 1.6) * (i + 0.5) / n
        L.slider(f"s{i}", top, x, 1.2, Lg / 2 - 1.4, value=0.5, ticks=True)
        T(f"l{i}", lab, 0.2, x, 0.55, top + 0.004, ink, maxw=1.0)
    T("name", sp.get("name", ""), 0.85, 0, -1.6, top + 0.004, ink, font=L.FONT_BLACK_IT, maxw=Wd - 1.2)
    footswitch(top, 0, -Lg / 2 + 2.0, sp.get("led", "red"), -Lg / 2 + 3.5)
    jacks(Wd, Lg / 2 - 2.6, H / 2)


def front_panel_knobs(sp, ctl, x0, x1, zc, y, r, ink, lab_size):
    """Knobs on a vertical front panel (plane y), facing -y."""
    style, km, kt, kp = knob_mats(sp)
    n = len(ctl)
    for i, lab in enumerate(ctl):
        x = (x0 + x1) / 2 if n == 1 else x0 + (x1 - x0) * i / (n - 1)
        k = L.knob(f"k{i}", r, style, mat=km, top_mat=kt, ptr_mat=kp)
        k.rotation_euler = (math.radians(90), 0, 0); k.location = (x, y, zc)
        t = T(f"l{i}", lab, lab_size, x, 0, 0, ink, maxw=2 * r + 1.0)
        t.rotation_euler = (math.radians(90), 0, 0); t.location = (x, y - 0.01, zc + r * 1.45 + 0.25)


def build_rack(sp):
    col = rgb(sp.get("color", "#1a1a1a")); mat = finish_mat("paint", col, sp.get("finish", "brushed"))
    ink = ink_mat(rgb(sp.get("ink", "#e8e8e8")))
    ctl = labels(sp)[:8]
    U = 2 if len(ctl) > 5 else 1
    Wd, H, D = 48.3, 4.45 * U, 22.0
    L.box("chassis", -21.5, 21.5, 0.3, D, 0.1, H - 0.1, mat=M["inner"], bev=0.1)
    L.box("front", -Wd / 2, Wd / 2, 0, 0.4, 0, H, mat=mat, bev=0.08)
    for sx in (-Wd / 2 + 1.0, Wd / 2 - 1.0):
        for sz in ((H / 2,) if U == 1 else (1.2, H - 1.2)):
            s = L.cyl(f"rscr{sx}{sz}", 0.32, 0.12, 0, 24, mat=M["chrome"]); s.rotation_euler = (math.radians(90), 0, 0); s.location = (sx, -0.02, sz)
    for sx in (-Wd / 2 + 2.2, Wd / 2 - 2.2):
        for sz in (0.6, H - 0.6):
            L.box(f"handle{sx}{sz}", sx - 0.35, sx + 0.35, -2.4, 0, sz - 0.35, sz + 0.35, mat=M["chrome"], bev=0.15)
        L.box(f"handlebar{sx}", sx - 0.35, sx + 0.35, -2.4, -1.7, 0.3, H - 0.3, mat=M["chrome"], bev=0.15)
    # name block left, a display, knobs right
    t = T("name", sp.get("name", ""), 1.0 if U == 1 else 1.4, -18.0, 0, 0, ink, font=L.FONT_BLACK_IT, align="LEFT", maxw=9.0)
    t.rotation_euler = (math.radians(90), 0, 0); t.location = (-18.6, -0.01, H / 2 - 0.4)
    disp = L.box("display", -8.2, -3.2, -0.05, 0.05, H / 2 - 1.0, H / 2 + 1.0, mat=M["glass_dark"], bev=0.05)
    led = L.principled("seg_red", (1.0, 0.1, 0.05), rough=0.1, emit=(1.0, 0.1, 0.05), emit_str=8.0)
    d = T("digits", "88.8", 1.2, 0, 0, 0, led, font=L.FONT_BOLD)
    d.rotation_euler = (math.radians(90), 0, 0); d.location = (-5.7, -0.07, H / 2 - 0.55)
    if ctl:
        front_panel_knobs(sp, ctl, -0.5, 16.5, H / 2 - (0.35 if U == 1 else 0.6), -0.2, 0.75 if U == 1 else 0.95, ink, 0.32)
    pw = L.box("power", 18.6, 20.2, -0.25, 0.05, H / 2 - 0.7, H / 2 + 0.7, mat=M["knob"], bev=0.1)


def build_tape(sp):
    """Tape echo: low box, control panel on the front (knobs facing the player), tape window with two reels on the top."""
    col = rgb(sp.get("color", "#2a2a2a")); mat = finish_mat("paint", col, sp.get("finish", "matte"))
    acc = sp.get("accent") or {}
    pm = L.paint("tape_panel", rgb(acc.get("color", "#a8a8a8")), metallic=True) if acc.get("color") else M["alu"]
    ink = ink_mat(rgb(sp.get("ink", "#111111")))
    Wd, D, H = 40.0, 24.0, 13.0
    L.box("case", -Wd / 2, Wd / 2, 0, D, 0, H, mat=mat, bev=0.8)
    L.box("panel", -Wd / 2 + 1.0, Wd / 2 - 1.0, -0.12, 0.2, 1.0, H - 1.0, mat=pm, bev=0.1)
    ctl = labels(sp)[:8]
    if ctl:
        front_panel_knobs(sp, ctl, -11.0, 16.5, H * 0.38, -0.15, 0.95, ink, 0.42)
    t = T("name", sp.get("name", ""), 1.5, 0, 0, 0, ink, font=L.FONT_BLACK_IT, align="LEFT", maxw=14)
    t.rotation_euler = (math.radians(90), 0, 0); t.location = (-17.5, -0.14, H - 3.4)
    vu = L.cyl("vu", 1.7, 0.12, 0, 64, mat=L.principled("vu_face", (0.9, 0.8, 0.5), rough=0.3, emit=(1, 0.8, 0.4), emit_str=0.6))
    vu.rotation_euler = (math.radians(90), 0, 0); vu.location = (14.5, -0.1, H - 3.0)
    L.box("tape_win", -12.0, 12.0, 3.0, D - 3.0, H - 0.05, H + 0.06, mat=M["glass_dark"], bev=0.1)
    for x in (-6.0, 6.0):
        r = L.cyl(f"reel{x}", 4.2, 0.15, H - 0.4, 64, mat=M["alu"]); r.location = (x, D / 2, 0)
        h = L.cyl(f"hub{x}", 0.9, 0.3, H - 0.3, 32, mat=M["knob"]); h.location = (x, D / 2, 0)


def build_rotary(sp):
    col = rgb(sp.get("color", "#4a2410"))
    wood = L.principled("rot_wood", col, rough=0.35, coat=1.0, coat_rough=0.1, bump_scale=8, bump_str=0.15)
    cloth = L.principled("rot_cloth", (0.16, 0.13, 0.10), rough=0.9, bump_scale=400, bump_str=0.4)
    W, D, H = 54.0, 54.0, 100.0
    L.box("cab", -W / 2, W / 2, 0, D, 0, H, mat=wood, bev=1.0)
    L.box("top", -W / 2 - 1.0, W / 2 + 1.0, -1.0, D + 1.0, H, H + 2.5, mat=wood, bev=0.8)
    for z0, z1 in ((8.0, 38.0), (52.0, 90.0)):          # bass drum grille + horn louvres
        L.box(f"win{z0}", -W / 2 + 6.0, W / 2 - 6.0, -0.1, 0.2, z0, z1, mat=cloth, bev=0.1)
    for i in range(10):
        z = 54.0 + i * 3.6
        L.box(f"lv{i}", -W / 2 + 6.0, W / 2 - 6.0, -0.9, 0.0, z, z + 1.4, mat=wood, bev=0.3)
    ink = ink_mat(rgb(sp.get("ink", "#d8c8a0")))
    t = T("name", sp.get("name", ""), 3.0, 0, 0, 0, ink, font=L.FONT_BLACK_IT, maxw=30)
    t.rotation_euler = (math.radians(90), 0, 0); t.location = (0, -0.95, 44.0)


BUILD = {
    "boss": build_boss,
    "mxr": lambda sp: stomp(sp, 6.4, 11.2, 3.0, r=0.45, knob_r=0.72),
    "compact": lambda sp: stomp(sp, 6.0, 11.2, 3.2, r=0.4, knob_r=0.75),
    "standard": lambda sp: stomp(sp, 6.6, 12.1, 3.9, r=0.5, knob_r=0.78),
    "large": lambda sp: stomp(sp, 14.5, 11.9, 4.4, r=0.6, knob_r=0.95),
    "round": build_round,
    "wedge": build_wedge,
    "wah": build_treadle,
    "volume": lambda sp: build_treadle(sp, volume=True),
    "graphic": build_graphic,
    "rack": build_rack,
    "tape": build_tape,
    "rotary": build_rotary,
}


# ------------------------------------------------------------------ render
def render_hero(path, samples, res=(800, 667), hero_dir=(-0.50, -0.68, 0.53), lens=85):
    s = bpy.context.scene
    lo, hi = L.bounds()
    ctr = (lo + hi) / 2; size = hi - lo
    radius = (Vector((size.x, size.y, size.z)) / 2).length
    L.lighting((ctr.x, ctr.y, lo.z + size.z * 0.3), radius / 16.0)
    L.ground_plane(lo.z)
    L.setup_render(res, samples)
    fov = 2 * math.atan(18 / lens)
    d = radius / math.tan(fov / 2) * 1.02
    dirv = Vector(hero_dir).normalized()
    tall = size.z > max(size.x, size.y)
    if tall:
        d *= 1.3
    tgt = Vector((ctr.x, ctr.y, lo.z + size.z * (0.5 if tall else 0.35)))
    s.camera = L.camera("cam_hero", tuple(tgt + dirv * d), tuple(tgt), lens=lens)
    L._render(path)


def load_pics(files):
    pics = {}
    for f in files:
        d = json.load(open(f, encoding="utf-8"))
        for k, v in d.get("pics", {}).items():
            if isinstance(v, dict) and v.get("enclosure") in BUILD:
                pics[k] = v
    return pics


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.abspath(argv[0] if argv else os.path.join(HERE, "out_fx"))
    samples = int(argv[1]) if len(argv) > 1 else 24
    files = argv[3:] or sorted(glob.glob(os.path.join(HERE, "specs", "*.json")))
    pics = load_pics(files)
    keys = list(pics) if len(argv) < 3 or argv[2] == "all" else argv[2].split(",")
    os.makedirs(out, exist_ok=True)
    for k in keys:
        path = os.path.join(out, f"{k}.png")
        if os.path.exists(path) and os.environ.get("REDO") != "1":
            continue
        sp = pics[k]
        L.reset(); L.common()
        try:
            BUILD[sp["enclosure"]](sp)
            bpy.context.view_layer.update()
            cam = {"rack": (-0.35, -0.9, 0.30), "tape": (-0.45, -0.8, 0.45), "rotary": (-0.5, -0.82, 0.25)}.get(sp["enclosure"], (-0.42, -0.62, 0.78))
            render_hero(path, samples, hero_dir=cam)
            print("WROTE", path, flush=True)
        except Exception as e:
            import traceback; traceback.print_exc()
            print("FAILED", k, e, flush=True)


main()
