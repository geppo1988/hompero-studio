"""Hompero Studio (Ampero II Stage) amp heads: a copy of PocketMaster pedal_render/amps.py (PMR), adapted.
Uses pedal_lib + cab_mats from PMR (read-only), execs PMR/amp_models.py (28 amps) and then
ampero_amp_models.py (this folder: new models for the Ampero amp list). Default view: hero only.

    blender -b --factory-startup -t 3 -P amps_ampero.py -- <out_root> [samples] [keys|all] [views]

Keys are strings (see amps_todo.md); fx ids are [] for the new models. Rules as PMR: real look minus logos,
panel carries only the generic control names.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
PMR = os.path.join(HERE, "..", "..", "..", "PocketMaster", "RE", "cfw", "design", "img", "pedal_render")
PMR = os.path.normpath(PMR)
sys.dont_write_bytecode = True       # never write into the PMR folder
sys.path.insert(0, PMR)
import pedal_lib as L
from pedal_lib import M
import cab_mats as C


# ------------------------------------------------------------------ materials
def mats():
    C.levant("levant_black", (0.016, 0.016, 0.018))
    C.levant("bronco_black", (0.014, 0.014, 0.015), cell=0.5, strength=0.8, rough=0.6)
    C.levant("vinyl_black", (0.02, 0.02, 0.022), cell=0.12, strength=0.3, rough=0.45, sheen=0.4)
    C.levant("levant_cream", (0.62, 0.55, 0.42), cell=0.22, rough=0.5)
    C.levant("levant_orange", (0.80, 0.25, 0.02), cell=0.25, rough=0.5)
    C.levant("levant_red", (0.30, 0.02, 0.02), cell=0.22)
    C.levant("levant_blue", (0.02, 0.06, 0.20), cell=0.22)
    C.levant("levant_brown", (0.10, 0.05, 0.025), cell=0.22)
    C.levant("levant_wine", (0.22, 0.03, 0.05), cell=0.22)
    C.levant("vinyl_darkgrey", (0.05, 0.05, 0.055), cell=0.12, strength=0.3, rough=0.45)
    C.tweed("tweed")
    L.principled("piping_white", (0.80, 0.79, 0.74), rough=0.35, coat=0.4)
    L.principled("piping_gold", (0.62, 0.48, 0.22), rough=0.3, metal=0.6, coat=0.3)
    L.principled("piping_black", (0.02, 0.02, 0.02), rough=0.35, coat=0.4)
    L.principled("piping_silver", (0.85, 0.86, 0.88), rough=0.15, metal=1.0)
    L.principled("piping_red", (0.45, 0.02, 0.02), rough=0.35, coat=0.4)
    L.principled("corner_black", (0.03, 0.03, 0.032), rough=0.3, coat=0.5)
    L.principled("leather", (0.035, 0.026, 0.02), rough=0.5, bump_scale=8, bump_str=0.3)
    L.principled("leather_brown", (0.16, 0.08, 0.035), rough=0.45, bump_scale=8, bump_str=0.3, coat=0.3)
    L.principled("plastic_black", (0.025, 0.025, 0.027), rough=0.35, coat=0.3)
    L.principled("gold", (0.80, 0.58, 0.22), rough=0.18, metal=1.0)
    L.principled("ink_white", (0.88, 0.88, 0.85), rough=0.45)
    L.principled("ink_gold", (0.75, 0.56, 0.24), rough=0.3, metal=0.8)
    L.principled("ink_red", (0.55, 0.03, 0.02), rough=0.4)
    # control panels
    L.principled("panel_gold", (0.78, 0.58, 0.25), rough=0.28, metal=1.0, aniso=0.7)          # brushed gold
    L.principled("panel_plexi", (0.80, 0.60, 0.26), rough=0.32, metal=1.0, aniso=0.5, coat=0.6, coat_rough=0.03)
    L.principled("panel_chrome", (0.90, 0.90, 0.91), rough=0.2, metal=1.0, aniso=0.3)   # satin: a mirror reads black
    L.principled("panel_silver", (0.78, 0.79, 0.80), rough=0.3, metal=1.0, aniso=0.6)           # brushed alu
    L.principled("panel_alu_dark", (0.30, 0.30, 0.31), rough=0.3, metal=1.0, aniso=0.5)
    L.principled("panel_black", (0.014, 0.014, 0.016), rough=0.3, coat=0.5)
    L.principled("panel_black_matte", (0.02, 0.02, 0.022), rough=0.6)
    L.principled("panel_copper", (0.55, 0.30, 0.14), rough=0.3, metal=1.0, aniso=0.5)
    L.principled("panel_cream", (0.78, 0.72, 0.58), rough=0.45, coat=0.3)
    L.principled("panel_orange", (0.85, 0.28, 0.02), rough=0.4, coat=0.4)
    L.principled("panel_blue", (0.04, 0.10, 0.35), rough=0.3, metal=0.6, aniso=0.4)
    L.principled("panel_red", (0.50, 0.02, 0.02), rough=0.3, coat=0.6)
    L.principled("panel_grey", (0.28, 0.28, 0.29), rough=0.45, coat=0.2)
    L.principled("panel_white", (0.82, 0.82, 0.80), rough=0.4, coat=0.3)
    L.principled("diamond_plate", (0.78, 0.78, 0.80), rough=0.2, metal=1.0, bump_scale=3, bump_str=0.6)
    # knobs
    L.principled("knob_brown", (0.10, 0.045, 0.02), rough=0.25, coat=0.6)
    L.principled("knob_cream", (0.80, 0.74, 0.60), rough=0.3, coat=0.5)
    L.principled("knob_red", (0.45, 0.02, 0.02), rough=0.25, coat=0.6)
    L.principled("knob_white", (0.85, 0.85, 0.83), rough=0.3, coat=0.4)
    L.principled("knob_grey", (0.30, 0.30, 0.31), rough=0.3, coat=0.4)
    L.principled("knob_black", (0.012, 0.012, 0.013), rough=0.3)
    L.principled("knob_alu", (0.82, 0.82, 0.84), rough=0.22, metal=1.0, aniso=0.6)
    # jewels
    for col, rgb in (("red", (1.0, 0.05, 0.02)), ("amber", (1.0, 0.45, 0.02)), ("green", (0.1, 1.0, 0.15)),
                     ("blue", (0.1, 0.35, 1.0)), ("white", (1.0, 0.95, 0.85))):
        L.principled(f"jewel_{col}", rgb, rough=0.05, coat=1.0, emit=rgb, emit_str=3.0)
    for k, a in (("cloth_saltpepper", ((0.62, 0.58, 0.50), (0.06, 0.055, 0.05), 0.5)),
                 ("cloth_blackgrey", ((0.30, 0.30, 0.31), (0.02, 0.02, 0.02), 0.7)),
                 ("cloth_black", ((0.06, 0.06, 0.06), (0.015, 0.015, 0.015), 0.5)),
                 ("cloth_blackgold", ((0.62, 0.50, 0.28), (0.02, 0.02, 0.02), 0.78)),
                 ("cloth_beige", ((0.70, 0.62, 0.48), (0.45, 0.38, 0.27), 0.5)),
                 ("cloth_silver", ((0.80, 0.81, 0.84), (0.06, 0.06, 0.07), 0.12))):
        C.basketweave(k, *a[:2], pepper=a[2])
    C.basketweave("cloth_jute_black", (0.05, 0.05, 0.05), (0.01, 0.01, 0.01), pepper=0.5, cell=0.25, rough=0.95)
    C.diamond("cloth_vox", (0.30, 0.17, 0.09), (0.55, 0.42, 0.25), (0.12, 0.06, 0.03))
    C.striped("cloth_brown_gold", (0.22, 0.13, 0.07), (0.62, 0.50, 0.25), pitch=0.9, width=0.25)
    C.striped("cloth_ampeg", (0.03, 0.03, 0.035), (0.42, 0.43, 0.47), pitch=0.55, width=0.14)
    C.perforated("grille_steel_black", (0.17, 0.17, 0.18), pitch=0.8, hole=0.55, metal=0.6, rough=0.4)
    C.diamond("cloth_orange_beige", (0.66, 0.58, 0.44), (0.50, 0.42, 0.30), (0.58, 0.50, 0.37), size=2.5, line=0.06)
    L.principled("ink_blue", (0.05, 0.20, 0.70), rough=0.4)
    diamond_plate("diamond_plate")
    C.perforated("grille_steel_chrome", (0.85, 0.85, 0.87), pitch=0.6, hole=0.4, metal=1.0, rough=0.15)


def diamond_plate(name):
    """Aluminium diamond (tread) plate: raised slanted bars, alternately +45 / -45 degrees on a 2.6 cm grid."""
    m, nt, b = C._new(name)
    b.inputs["Base Color"].default_value = (0.80, 0.80, 0.82, 1)
    b.inputs["Metallic"].default_value = 1.0; b.inputs["Roughness"].default_value = 0.22
    hs = []
    for ang, off in ((0.785398, (0, 0, 0)), (-0.785398, (1.3, 0, 1.3))):
        tc = nt.nodes.new("ShaderNodeTexCoord")
        m1 = nt.nodes.new("ShaderNodeMapping"); m1.inputs["Location"].default_value = off
        nt.links.new(tc.outputs["Object"], m1.inputs["Vector"])
        m2 = nt.nodes.new("ShaderNodeMapping"); m2.inputs["Rotation"].default_value = (0, ang, 0)
        m2.inputs["Scale"].default_value = (1 / 1.84, 1, 1 / 1.84)
        nt.links.new(m1.outputs["Vector"], m2.inputs["Vector"])
        v = nt.nodes.new("ShaderNodeTexVoronoi"); v.inputs["Randomness"].default_value = 0.0
        v.inputs["Scale"].default_value = 1.0
        sc = nt.nodes.new("ShaderNodeMapping"); sc.inputs["Scale"].default_value = (1.0, 1.0, 3.2)
        nt.links.new(m2.outputs["Vector"], sc.inputs["Vector"])
        nt.links.new(sc.outputs["Vector"], v.inputs["Vector"])
        lt = nt.nodes.new("ShaderNodeMath"); lt.operation = "LESS_THAN"; lt.inputs[1].default_value = 0.2
        nt.links.new(v.outputs["Distance"], lt.inputs[0])
        hs.append(lt)
    mx = nt.nodes.new("ShaderNodeMath"); mx.operation = "MAXIMUM"
    nt.links.new(hs[0].outputs["Value"], mx.inputs[0]); nt.links.new(hs[1].outputs["Value"], mx.inputs[1])
    C._bump(nt, b, mx.outputs["Value"], 0.8, 0.15)
    M[name] = m
    return m


def mat(n):
    return M[n] if n in M else M["chrome"]


# ------------------------------------------------------------------- helpers
def tube(name, pts, r, m, closed=False):
    """A round strip (piping / trim) along a polyline of (x, y, z) points."""
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True
    sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    sp.use_cyclic_u = closed
    o = L.link(bpy.data.objects.new(name, cu)); o.data.materials.append(m)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o.select_set(False)
    return L.smooth(o)


def xz_quad(name, x0, x1, z0, z1, y, m):
    """A flat quad in the XZ plane facing -y (cloth textures read x / z)."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z)) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]
    bm.faces.new(vs[::-1])
    return L.mat_assign(L.mesh_obj(name, bm), m)


def cut_front(body, x0, x1, z0, z1, yf, depth):
    c = L.box(body.name + "_cut", x0, x1, yf - 3.0, yf + depth, z0, z1)
    mod = body.modifiers.new("cut" + c.name, "BOOLEAN"); mod.operation = "DIFFERENCE"; mod.object = c
    L.apply_mods(body)
    bpy.data.objects.remove(c)


def rect_xz(x0, x1, z0, z1, y):
    return [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]


def corners(W, D, H, yf, where, m, s=4.2):
    for x in (-W / 2, W / 2):
        for y in (yf, D / 2):
            for z in (0.0, H):
                front = y == yf
                if where == "front" and not front or where == "rear" and front:
                    continue
                if where == "top" and z == 0:
                    continue
                sx, sy, sz = (1 if x > 0 else -1), (1 if y > 0 else -1), (1 if z > 0 else -1)
                lo = lambda c, sg: c - s if sg > 0 else c - 0.3
                hi = lambda c, sg: c + 0.3 if sg > 0 else c + s
                L.box(f"corner_{sx}{sy}{sz}", lo(x, sx), hi(x, sx), lo(y, sy), hi(y, sy), lo(z, sz), hi(z, sz),
                      mat=m, bev=min(1.4, s * 0.3), segs=4)


def top_handle(H, w=24.0, m=None, caps="chrome", y=0.0, kind="strap"):
    if kind == "strap":
        L.box("handle_top", -w / 2, w / 2, y - 1.9, y + 1.9, H + 0.4, H + 2.4, mat=m or M["leather"], bev=0.9, segs=4)
        for sg in (-1, 1):
            L.box(f"handle_cap{sg}", sg * (w / 2 + 1.2) - 1.7, sg * (w / 2 + 1.2) + 1.7, y - 1.8, y + 1.8, H,
                  H + 1.0, mat=mat(caps), bev=0.4)
    elif kind == "dog":            # VOX / Orange style: a moulded strap on two chrome brackets
        L.box("handle_top", -w / 2, w / 2, y - 1.4, y + 1.4, H + 1.6, H + 3.4, mat=m or M["leather"], bev=0.8, segs=4)
        for sg in (-1, 1):
            L.box(f"handle_br{sg}", sg * (w / 2 - 1) - 1.2, sg * (w / 2 - 1) + 1.2, y - 1.0, y + 1.0, H, H + 2.2,
                  mat=mat(caps), bev=0.3)
    elif kind == "bar":            # metal bar handle (ENGL / Diezel / Bogner etc.)
        tube("handle_bar", [(-w / 2, y, H), (-w / 2, y, H + 3.5), (w / 2, y, H + 3.5), (w / 2, y, H)], 0.6,
             mat(caps))


def side_handles(W, z, w=16.0, h=5.0, m=None):
    for sg in (-1, 1):
        x = sg * W / 2
        L.box(f"handle{sg}", x - 0.4 if sg > 0 else x - 1.6, x + 1.6 if sg > 0 else x + 0.4, -w / 2, w / 2,
              z - h / 2, z + h / 2, mat=m or M["plastic_black"], bev=1.2, segs=4)


def feet(W, D, yf, h=1.0, r=1.6, m=None):
    for x in (-W / 2 + 5, W / 2 - 5):
        for y in (yf + 4, D / 2 - 4):
            L.cyl(f"foot{x}{y}", r, h, -h, 32, mat=m or M["rubber"], bev=0.3, loc=(x, y))


def vents(W, D, H, n, x0=None, w=None, y=None, m=None):
    """Slots on the top (rear half): n slots across."""
    w = w or W * 0.6
    x0 = -w / 2 if x0 is None else x0
    y = D / 2 - 5 if y is None else y
    for i in range(n):
        x = x0 + (i + 0.5) * w / n
        L.box(f"vent{i}", x - w / n * 0.3, x + w / n * 0.3, y - 3, y + 3, H - 0.25, H + 0.01, mat=m or M["inner"])


# ----------------------------------------------------------- panel components
def T(name, body, size, x, y, ink, font=None, align="CENTER", z=0.012):
    if not body:
        return None
    return L.text(name, body, size, font or L.FONT_BOLD, ink, (x, y, z), align=align, extrude=0.004)


_ang = [0]


def pointer_angle(i):
    """A plausible, varied setting for each knob (degrees, + = clockwise from noon)."""
    return (-40, 25, -10, 55, 0, -60, 35, -25, 10, 70, -45, 20)[i % 12]


def amp_knob(kid, r, style, i=0):
    """Knob at the origin standing on z=0 (panel surface), pointer towards +y (noon) then turned."""
    parts = []
    st = style.split(":")
    s = st[0]
    col = st[1] if len(st) > 1 else None
    if s == "fender":          # blackface / silverface: black skirted, numbers on the skirt, flat top
        k = L.knob(kid, r, "big_skirt", h=r * 0.9, mat=M["knob_black"], top_mat=M["knob_black"])
        parts.append(k)
        for n in range(11):
            a = math.radians(-150 + 30 * n)
            d = L.cyl(f"{kid}_num{n}", r * 0.05, r * 0.02, r * 0.2, 8, mat=M["ink_white"])
            d.location = (r * 1.08 * math.sin(a), r * 1.08 * math.cos(a), 0)
            parts.append(d)
    elif s == "skirt":         # skirted knob in a colour (Mesa / Bogner / Diezel black, white …)
        k = L.knob(kid, r, "big_skirt", mat=mat(col or "knob_black"), top_mat=mat(col or "knob_black"))
        parts.append(k)
    elif s == "marshall":      # black body, gold top cap
        k = L.knob(kid, r, "classic", h=r * 1.0, mat=M["knob_black"], top_mat=M["gold"], ptr_mat=M["knob_black"])
        parts.append(k)
        cap = L.cyl(f"{kid}_gcap", r * 0.92, r * 0.06, r * 1.17, 64, mat=M["gold"], bev=r * 0.02)
        parts.append(cap)
        ptr = L.box(f"{kid}_gptr", -r * 0.05, r * 0.05, r * 0.2, r * 0.9, r * 1.22, r * 1.25, mat=M["knob_black"])
        parts.append(ptr)
    elif s == "chicken":       # chicken-head pointer knob (tweed / VOX / Orange / Supro)
        m = mat(col or "knob_black")
        base = L.cyl(f"{kid}_base", r * 0.75, r * 0.35, 0, 48, r_top=r * 0.7, mat=m, bev=r * 0.05)
        bm = bmesh.new()
        prof = [(-r * 0.32, -r * 0.55), (r * 0.32, -r * 0.55), (r * 0.14, r * 1.15), (-r * 0.14, r * 1.15)]
        vs = [bm.verts.new((x, y, r * 0.3)) for x, y in prof]
        f = bm.faces.new(vs)
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)],
                            vec=(0, 0, r * 0.55))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bar = L.mesh_obj(f"{kid}_bar", bm); L.bevel(bar, r * 0.1, 3, 30); L.smooth(bar); L.mat_assign(bar, m)
        parts += [base, bar]
        line = L.box(f"{kid}_line", -r * 0.035, r * 0.035, r * 0.1, r * 1.05, r * 0.85, r * 0.87,
                     mat=M["ink_white"] if col != "knob_cream" else M["knob_black"])
        parts.append(line)
        k = L.join(parts, f"KNOB_{kid}"); parts = [k]
    elif s == "chrome":        # knurled chrome / alu cylinder (Diezel, ENGL, SVT, Soldano …)
        m = mat(col or "chrome")
        k = L.knob(kid, r, "classic", h=r * 1.1, mat=m, top_mat=m, ptr_mat=M["knob_black"])
        parts.append(k)
    elif s == "pointer":       # black round knob with a white line, no skirt (JC-120 / Peavey / Supro)
        k = L.knob(kid, r, "classic", h=r * 0.9, mat=mat(col or "knob_black"), top_mat=mat(col or "knob_black"))
        parts.append(k)
    elif s == "vox":           # VOX AC30: cream chicken heads with a black? skirt -> cream chicken on black base
        return amp_knob(kid, r, "chicken:knob_cream", i)
    elif s == "boss":
        k = L.knob(kid, r, "boss"); parts.append(k)
    else:
        k = L.knob(kid, r, "classic"); parts.append(k)
    k = L.join(parts, f"KNOB_{kid}") if len(parts) > 1 else parts[0]
    k.rotation_euler = (0, 0, -math.radians(pointer_angle(i)))
    return k


def jewel(name, x, y, col="red", r=0.9):
    bz = L.cyl(name + "_bezel", r * 1.25, 0.35, 0, 48, mat=M["chrome"], bev=0.08); bz.location = (x, y, 0)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts:
        v.co.z = max(v.co.z, 0) * 0.8
    o = L.mesh_obj(name, bm); o.location = (x, y, 0.3)
    L.mat_assign(o, M[f"jewel_{col}"])
    return o


def input_jack(name, x, y, r=0.6):
    n = L.cyl(name + "_nut", r * 1.2, 0.25, 0, 6, mat=M["chrome"], bev=0.05); n.location = (x, y, 0)
    w = L.cyl(name + "_wsh", r * 1.35, 0.06, 0, 48, mat=M["chrome"]); w.location = (x, y, 0)
    h = L.cyl(name + "_hole", r * 0.5, 0.27, 0.0, 32, mat=M["inner"]); h.location = (x, y, 0.01)


def bat_toggle(name, x, y, up=True, big=False):
    s = 1.4 if big else 1.0
    nut = L.cyl(name + "_nut", 0.55 * s, 0.25, 0, 6, mat=M["chrome"], bev=0.04); nut.location = (x, y, 0)
    col = L.cyl(name + "_col", 0.36 * s, 0.4, 0.2, 32, mat=M["chrome"]); col.location = (x, y, 0)
    bat = L.cyl(name + "_bat", 0.12 * s, 1.4 * s, 0, 24, r_top=0.18 * s, mat=M["chrome"], bev=0.03)
    bat.rotation_euler = (math.radians(-28 if up else 28), 0, 0); bat.location = (x, y, 0.5)


def rocker(name, x, y, col="black", w=1.4, h=2.2):
    L.box(name + "_bz", x - w / 2 - 0.2, x + w / 2 + 0.2, y - h / 2 - 0.2, y + h / 2 + 0.2, 0, 0.3, mat=M["plastic_black"],
          bev=0.08)
    r = L.box(name, x - w / 2, x + w / 2, y - h / 2, y + h / 2, 0.2, 0.9, mat=mat(f"knob_{col}"), bev=0.15)
    r.rotation_euler = (math.radians(8), 0, 0)


def push(name, x, y, r=0.55, col="black"):
    L.push_button(name, 0, x, y, r=r, mat=mat(f"knob_{col}"))


def mini_led(name, x, y, col="red"):
    L.led(name, 0, x, y, col=col, bezel=True, r=0.28)


def slider_eq(name, x, y0, y1, v):
    L.slider(name, 0, x, y0, y1, value=v, ticks=False, cap_mat=M["knob_black"], cap_w=0.9)


def build_panel(pn, w, h):
    """Panel flat at the origin: x in [-w/2, w/2], y in [0, h], surface z = 0, out = +z.
    pn: dict(mat, ink, items=[...], label='above'|'below', lsize, trim, screws)."""
    pm = mat(pn.get("mat", "panel_black"))
    L.box("panel", -w / 2, w / 2, 0, h, -0.3, 0.0, mat=pm, bev=0.06, segs=2)
    ink = mat(pn.get("ink", "ink_white"))
    lsize = pn.get("lsize", 0.55) * 1.4         # printed labels: big enough to read at app size
    lab = pn.get("label", "above")
    if pn.get("trim"):
        tube("panel_trim", [(-w / 2 + 0.25, 0.25, 0.05), (w / 2 - 0.25, 0.25, 0.05), (w / 2 - 0.25, h - 0.25, 0.05),
                            (-w / 2 + 0.25, h - 0.25, 0.05)], 0.12, mat(pn["trim"]), True)
    for sx in pn.get("screws", ()):
        for sy in (0.9, h - 0.9):
            L.screw(f"pscrew{sx}{sy}", 0, sx * (w / 2 - 1.0), sy, r=0.28)
    ki = 0
    for it_n, it in enumerate(pn.get("items", ())):
        t = it[0]; x = it[1] * w - w / 2; y = it[2] * h
        a = it[3] if len(it) > 3 else {}
        nm = f"it{it_n}"
        r = a.get("r", pn.get("r", 1.4))
        label = a.get("l")
        if t == "knob":
            k = amp_knob(nm, r, a.get("s", pn.get("style", "classic")), ki); k.location = (x, y, 0); ki += 1
            ly = y + r * 1.55 if lab == "above" else y - r * 1.55 - lsize * 0.2
            ly = a.get("ly", ly)
            T(nm + "_l", label, a.get("ls", lsize), x, ly, ink)
            if pn.get("marks"):               # printed numbers / dots round the knob (tweed, Marshall)
                for n in range(11 if pn["marks"] == "num" else 0):
                    an = math.radians(-150 + 30 * n)
                    T(f"{nm}_n{n}", str(n + (0 if pn.get("from0") else 1) if n < 10 or not pn.get("from0") else n),
                      r * 0.3, x + r * 1.45 * math.sin(an), y + r * 1.45 * math.cos(an), ink)
                if pn["marks"] == "dots":
                    for n in range(11):
                        an = math.radians(-150 + 30 * n)
                        d = L.cyl(f"{nm}_d{n}", 0.06, 0.01, 0.005, 12, mat=ink)
                        d.location = (x + r * 1.4 * math.sin(an), y + r * 1.4 * math.cos(an), 0)
        elif t == "jewel":
            jewel(nm, x, y, a.get("c", "red"), a.get("r", 0.9))
            T(nm + "_l", label, lsize, x, y + 2.0, ink)
        elif t == "jack":
            input_jack(nm, x, y, a.get("r", 0.6))
            T(nm + "_l", label, lsize * 0.85, x, y + 1.6 if lab == "above" else y - 1.7, ink)
        elif t == "toggle":
            bat_toggle(nm, x, y, a.get("up", True), a.get("big", False))
            T(nm + "_l", label, lsize * 0.85, x, y + 1.9 if lab == "above" else y - 1.9, ink)
        elif t == "rocker":
            rocker(nm, x, y, a.get("c", "black"))
            T(nm + "_l", label, lsize * 0.85, x, y + 2.1 if lab == "above" else y - 2.1, ink)
        elif t == "push":
            push(nm, x, y, a.get("r", 0.55), a.get("c", "black"))
            T(nm + "_l", label, lsize * 0.8, x, y + 1.4 if lab == "above" else y - 1.4, ink)
        elif t == "led":
            mini_led(nm, x, y, a.get("c", "red"))
            T(nm + "_l", label, lsize * 0.75, x, y + 0.8, ink)
        elif t == "slider":
            ln = a.get("len", h * 0.4)
            slider_eq(nm, x, y - ln / 2, y + ln / 2, a.get("v", 0.5))
            T(nm + "_l", label, lsize * 0.75, x, y + ln / 2 + 0.8, ink)
        elif t == "text":
            T(nm, label, a.get("ls", lsize), x, y, mat(a["ink"]) if "ink" in a else ink,
              font=a.get("font"), align=a.get("al", "CENTER"))
        elif t == "line":                # printed line (channel brackets etc.): x..x2 at y
            x2 = a["x2"] * w - w / 2
            L.box(nm, x, x2, y - 0.04, y + 0.04, 0.0, 0.01, mat=mat(a["ink"]) if "ink" in a else ink)
        elif t == "box":                 # printed frame round a group: x..x2, y..y2
            x2 = a["x2"] * w - w / 2; y2 = a["y2"] * h
            for j, (p0, p1) in enumerate((((x, y), (x2, y + 0.08)), ((x, y2 - 0.08), (x2, y2)),
                                          ((x, y), (x + 0.08, y2)), ((x2 - 0.08, y), (x2, y2)))):
                L.box(f"{nm}_{j}", p0[0], p1[0], p0[1], p1[1], 0.0, 0.01, mat=mat(a["ink"]) if "ink" in a else ink)
        elif t == "plate":               # an inset coloured plate (e.g. a logo plate, left EMPTY)
            x2 = a["x2"] * w - w / 2; y2 = a["y2"] * h
            L.box(nm, x, x2, y, y2, 0.0, a.get("t", 0.15), mat=mat(a["m"]), bev=0.05)


def panel_at(pn, x0, x1, z0, z1, yface):
    """Build the panel and place it on the front: its surface at world y = yface, spanning x0..x1, z0..z1."""
    w, h = x1 - x0, z1 - z0
    mx = Matrix.Translation(((x0 + x1) / 2, yface, z0)) @ Matrix.Rotation(math.radians(90), 4, "X")
    with L.Frame(mx):
        build_panel(pn, w, h)


# -------------------------------------------------------------------- builder
def build(sp):
    W, D, H = sp["size"]
    yf = -D / 2
    cover = mat(sp.get("cover", "levant_black"))
    rnd = sp.get("round", 1.0)
    body = L.box("body", -W / 2, W / 2, yf, D / 2, 0, H, mat=cover, bev=rnd, segs=5)
    bl, br, bb, bt = sp.get("border", (2.0, 2.0, 2.0, 2.0))
    x0, x1 = -W / 2 + bl, W / 2 - br
    z0, z1 = bb, H - bt
    inset = sp.get("inset", 0.8)
    cut_front(body, x0, x1, z0, z1, yf, inset)
    yb = yf + inset                               # back wall of the front recess
    # front bands, bottom -> top. Each: (kind, height or None = the rest, spec)
    bands = sp["bands"]
    fixed = sum(b[1] for b in bands if b[1])
    rest = (z1 - z0) - fixed
    z = z0
    for i, (kind, bh, bs) in enumerate(bands):
        bh = bh or rest
        za, zb = z, z + bh
        if kind == "panel":
            face = yb - 0.02 if not bs.get("proud") else yf - 0.05
            panel_at(bs, x0 + bs.get("mx", 0.0), x1 - bs.get("mx", 0.0), za + bs.get("mz", 0.0),
                     zb - bs.get("mz", 0.0), face)
        elif kind == "cloth":
            xz_quad(f"cloth{i}", x0, x1, za, zb, yb - 0.05, mat(bs["m"]))
            if bs.get("plate"):                     # an empty logo plate on the cloth: (w, h, mat)
                pw, ph, pmn = bs["plate"]
                xc, zc = bs.get("plate_at", (0.0, (za + zb) / 2))
                L.box(f"logo_plate{i}", xc - pw / 2, xc + pw / 2, yb - 0.4, yb - 0.05, zc - ph / 2, zc + ph / 2,
                      mat=mat(pmn), bev=0.15)
        elif kind == "tolex":                       # the covering filling the band (flush with the front)
            L.box(f"tolexband{i}", x0 - 0.01, x1 + 0.01, yf + 0.02, yb + 0.1, za, zb, mat=cover)
        elif kind == "plate":                       # a metal / coloured plate filling the band
            L.box(f"plate{i}", x0, x1, yb - bs.get("t", 0.3), yb, za, zb, mat=mat(bs["m"]), bev=0.08)
        elif kind == "grille":                      # perforated metal grille
            xz_quad(f"grille{i}", x0, x1, za, zb, yb - 0.1, mat(bs["m"]))
        if bs.get("sep"):                           # a strip / piping line along the band's top edge
            tube(f"sep{i}", [(x0, yf + inset * 0.3, zb), (x1, yf + inset * 0.3, zb)], bs.get("sep_r", 0.3),
                 mat(bs["sep"]))
        z = zb
    pip = sp.get("piping")
    if pip:
        tube("piping", rect_xz(x0, x1, z0, z1, yf - 0.02), sp.get("piping_r", 0.35), mat(f"piping_{pip}"), True)
    if sp.get("frame"):                             # a raised frame round the front (Orange picture frame)
        fm, fw = sp["frame"]
        for nm, (a0, a1, c0, c1) in (("fl", (-W / 2, x0, 0, H)), ("fr", (x1, W / 2, 0, H)),
                                     ("fb", (x0, x1, 0, z0)), ("ft", (x0, x1, z1, H))):
            L.box("frame_" + nm, a0 - 0.01, a1 + 0.01, yf - fw, yf + 1.0, c0, c1, mat=mat(fm), bev=0.4)
    c = sp.get("corners")
    if c:
        corners(W, D, H, yf, c[1], mat(c[0]), sp.get("corner_size", 4.0))
    hd = sp.get("handle")
    if hd:
        top_handle(H, hd.get("w", 22.0), mat(hd.get("m", "leather")), hd.get("caps", "chrome"), hd.get("y", 0.0),
                   hd.get("kind", "strap"))
    if sp.get("side_handles"):
        side_handles(W, H * 0.55)
    if sp.get("feet", True):
        feet(W, D, yf)
    if sp.get("vents"):
        vents(W, D, H, sp["vents"])
    if sp.get("strips"):                            # thin lines across the front tolex: (z, mat)
        for i, (zz, mn) in enumerate(sp["strips"]):
            tube(f"strip{i}", [(-W / 2 + 0.5, yf - 0.05, zz), (W / 2 - 0.5, yf - 0.05, zz)], 0.3, mat(mn))
    return body


# ------------------------------------------------------------- Boss compact
def build_boss(sp):
    """A Boss-style compact pedal (SD-2 in the amp list): body + lid + deck with the knobs."""
    col = sp["color"]
    body = L.paint("boss_body", col, metallic=sp.get("metallic", False))
    L.rslab("body", -3.62, 3.62, -6.45, 2.6, 0, 2.2, r=0.5, bev=0.25, mat=body)
    L.rslab("deck", -3.65, 3.65, 2.3, 6.45, 0, 5.3, r=0.5, bev=0.3, mat=body)
    L.rslab("bottom", -3.55, 3.55, -6.35, 6.35, -0.2, 0.02, r=0.45, bev=0.05, mat=M["inner"])
    top = 5.3
    L.rslab("deck_panel", -3.35, 3.35, 2.55, 6.2, top - 0.02, top + 0.03, r=0.25, bev=0.02, mat=M["panel_black"])
    top += 0.03
    lid_mx = Matrix.Translation((0, 2.15, 3.0)) @ Matrix.Rotation(math.radians(-3.0), 4, "X")
    with L.Frame(lid_mx):
        L.rslab("lid", -3.6, 3.6, -8.5, 0, -1.1, 1.3, r=0.45, bev=0.35, mat=body, segs=5)
        L.rslab("lid_rubber", -2.85, 2.85, -8.0, -3.35, 1.25, 1.42, r=0.3, bev=0.08, mat=M["rubber"])
        ts = L.cyl("thumbscrew", 0.42, 0.45, 0, 32, mat=M["alu"], bev=0.05)
        ts.rotation_euler = (math.radians(90), 0, 0); ts.location = (0, -8.45, 0.65)
    L.jack("jack_in", 3.62, -1.5, 1.1, axis="x", sign=1)
    L.jack("jack_out", -3.62, -1.5, 1.1, axis="x", sign=-1)
    L.led("led", top, 0.0, 3.0, col="red")
    for i, (x, y, lab) in enumerate(sp["knobs"]):
        k = L.knob(f"bk{i}", sp.get("r", 0.55), "boss"); k.location = (x, y, top)
        k.rotation_euler = (0, 0, -math.radians(pointer_angle(i)))
        if sp.get("dual"):              # concentric: a small inner knob on top of the outer ring
            ki = L.knob(f"bki{i}", sp.get("r", 0.55) * 0.55, "classic", h=0.45); ki.location = (x, y, top + 0.62)
            ki.rotation_euler = (0, 0, -math.radians(pointer_angle(i + 5)))
        L.text(f"bkl{i}", lab, 0.28, L.FONT_BOLD, M["white"], (x, y - 0.95, top + 0.005), extrude=0.003)
    for i, (t, x, y, s) in enumerate(sp.get("texts", ())):
        L.text(f"bt{i}", t, s, L.FONT_BOLD, M["white"], (x, y, top + 0.005), extrude=0.003)


# ---------------------------------------------------------------------- amps
# key: (fxIds, spec). size = W × D × H in cm (D = depth). border = covering visible round the front recess
# (left, right, bottom, top). bands = front recess content from the bottom up: (kind, height | None, spec).
AMPS = {}


def amp(key, fx, **spec):
    AMPS[key] = (fx, spec)


def row(labels, u0, u1, v, **kw):
    """Knobs evenly spaced from u0 to u1 (fractions of the panel width) at height v (fraction)."""
    n = len(labels)
    out = []
    for i, lab in enumerate(labels):
        u = u0 + (u1 - u0) * (i / (n - 1) if n > 1 else 0.5)
        if lab:
            out.append(("knob", u, v, dict(l=lab, **kw)))
    return out


exec(open(os.path.join(PMR, "amp_models.py"), encoding="utf-8").read())
exec(open(os.path.join(HERE, "ampero_amp_models.py"), encoding="utf-8").read())


# -------------------------------------------------------------------- render
def render_views(pid, out_dir, samples, views, sp):
    os.makedirs(out_dir, exist_ok=True)
    s = bpy.context.scene
    lo, hi = L.bounds()
    ctr = (lo + hi) / 2; size = hi - lo
    radius = (Vector((size.x, size.y, size.z)) / 2).length
    L.lighting((ctr.x, ctr.y, lo.z + size.z * 0.45), radius / 16.0)
    L.ground_plane(lo.z)
    lens = 85
    fov = 2 * math.atan(18 / lens)
    tgt = Vector((ctr.x, ctr.y, lo.z + size.z * 0.48))
    dirs = {"front": (0.0, -1.0, 0.10), "hero": (-0.55, -0.78, 0.30)}
    dirs.update(sp.get("cams", {}))
    for v in views:
        L.setup_render((1000, 1000), samples)
        dirv = Vector(dirs[v]).normalized()
        d = radius / math.tan(fov / 2) * 1.05
        s.camera = L.camera(f"cam_{v}", tuple(tgt + dirv * d), tuple(tgt), lens=lens)
        L._render(os.path.join(out_dir, f"{pid}_{v}.png"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, f"{pid}.blend"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out_root = os.path.abspath(argv[0] if argv else os.path.join(HERE, "preview_amp"))
    samples = int(argv[1]) if len(argv) > 1 else 32
    ids = argv[2].split(",") if len(argv) > 2 and argv[2] != "all" else list(AMPS)
    views = tuple(argv[3].split(",")) if len(argv) > 3 else ("hero",)
    os.makedirs(out_root, exist_ok=True)
    with open(os.path.join(out_root, "list.json"), "w", encoding="utf-8") as f:
        json.dump(sorted(AMPS), f)
    for pid in ids:
        L.reset(); L.common(); mats()
        if "ampero_mats" in globals():
            ampero_mats()
        sp = AMPS[pid][1]
        if sp.get("boss"):
            build_boss(sp)
        else:
            build(sp)
        bpy.context.view_layer.update()
        render_views(pid, os.path.join(out_root, pid), samples, views, sp)


main()
