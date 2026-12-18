"""Hompero Studio (Ampero II Stage) cab pictures: a copy of the Pocket Master cab script (PMR = PocketMaster/RE/cfw/
design/img/pedal_render/cabs.py, NOT modified) with the 18 PMR cabs plus the cabs the Ampero CAB models are based on.
Same rules: each cab looks like the real model (shape, covering, cloth, piping / trim, corners, handles) minus logos,
cab only (combo control panels drawn as plain covering).

    blender -b --factory-startup -t 3 -P cabs_ampero.py -- <out_root> [samples] [keys|all] [views]
    (views default: hero; "front,hero" for both)

Per cab (<out_root>/<key>/): <key>_hero.png (3/4), [<key>_front.png], <key>.blend.  list.json = [[key, fxId], …].
Which effect uses which key: specs/cabs.json (pics.*.model) and cabs_todo.md.
Coordinates: cm, x right, y to the REAR (front face towards -y), z up. The front is "unfolded" along s (cm from the
bottom edge up the front profile), so a slanted 4x12 is one grille across both faces.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Vector

PMR = os.environ.get("PMR") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..",
    "PocketMaster", "RE", "cfw", "design", "img", "pedal_render"))
sys.dont_write_bytecode = True                         # never write into PMR (no __pycache__ there)
sys.path.insert(0, PMR)                                  # pedal_lib + cab_mats from the Pocket Master pipeline
import pedal_lib as L
from pedal_lib import M
import cab_mats as C


# ------------------------------------------------------------------ materials
def mats():
    C.levant("levant_black", (0.016, 0.016, 0.018))
    C.levant("bronco_black", (0.014, 0.014, 0.015), cell=0.5, strength=0.8, rough=0.6)
    C.levant("vinyl_black", (0.02, 0.02, 0.022), cell=0.12, strength=0.3, rough=0.45, sheen=0.4)
    C.tweed("tweed")
    L.principled("piping_white", (0.80, 0.79, 0.74), rough=0.35, coat=0.4)
    L.principled("piping_gold", (0.62, 0.48, 0.22), rough=0.3, metal=0.6, coat=0.3)
    L.principled("piping_black", (0.02, 0.02, 0.02), rough=0.35, coat=0.4)
    L.principled("piping_silver", (0.85, 0.86, 0.88), rough=0.15, metal=1.0)
    L.principled("corner_black", (0.03, 0.03, 0.032), rough=0.3, coat=0.5)
    L.principled("leather", (0.035, 0.026, 0.02), rough=0.5, bump_scale=8, bump_str=0.3)
    L.principled("leather_brown", (0.16, 0.08, 0.035), rough=0.45, bump_scale=8, bump_str=0.3, coat=0.3)
    L.principled("plastic_black", (0.025, 0.025, 0.027), rough=0.35, coat=0.3)
    L.principled("yellow_paint", (0.9, 0.62, 0.02), rough=0.35, coat=0.6)
    C.basketweave("cloth_saltpepper", (0.62, 0.58, 0.50), (0.06, 0.055, 0.05), pepper=0.5)
    C.basketweave("cloth_blackgrey", (0.30, 0.30, 0.31), (0.02, 0.02, 0.02), pepper=0.7)
    C.basketweave("cloth_black", (0.06, 0.06, 0.06), (0.015, 0.015, 0.015), pepper=0.5, cell=0.3)
    C.basketweave("cloth_bluecheck", (0.55, 0.60, 0.68), (0.05, 0.07, 0.12), pepper=0.55)
    C.basketweave("cloth_jute_black", (0.05, 0.05, 0.05), (0.01, 0.01, 0.01), pepper=0.5, cell=0.25, rough=0.95)
    # blackface silver (silver + black thread), silverface silver-blue
    C.basketweave("cloth_silver", (0.80, 0.81, 0.84), (0.06, 0.06, 0.07), cell=0.22, pepper=0.12, rough=0.5, metal=0.35)
    C.basketweave("cloth_silver_blue", (0.80, 0.82, 0.86), (0.10, 0.20, 0.45), cell=0.22, pepper=0.15, rough=0.5,
                  metal=0.35)
    C.basketweave("cloth_blackgold", (0.62, 0.50, 0.28), (0.02, 0.02, 0.02), pepper=0.78, metal=0.2)
    C.striped("cloth_ampeg", (0.03, 0.03, 0.035), (0.42, 0.43, 0.47), pitch=0.55, width=0.14)
    C.diamond("cloth_vox", (0.30, 0.17, 0.09), (0.55, 0.42, 0.25), (0.12, 0.06, 0.03))
    C.striped("cloth_oxblood", (0.24, 0.07, 0.05), (0.55, 0.42, 0.18))
    C.striped("cloth_brown_gold", (0.22, 0.13, 0.07), (0.62, 0.50, 0.25), pitch=0.9, width=0.25)
    C.perforated("grille_steel_black", (0.07, 0.07, 0.075), pitch=0.75, hole=0.5, metal=0.7)
    # --- Ampero additions
    C.levant("levant_orange", (0.80, 0.22, 0.012), cell=0.22, strength=0.5, rough=0.5, sheen=0.35)
    C.levant("gibson_brown", (0.13, 0.065, 0.03), cell=0.12, strength=0.35, rough=0.5, sheen=0.4)
    C.levant("gibson_tan", (0.55, 0.36, 0.18), cell=0.12, strength=0.35, rough=0.5, sheen=0.4)
    C.basketweave("cloth_orange_beige", (0.72, 0.64, 0.50), (0.38, 0.32, 0.24), cell=0.32, pepper=0.35)
    # 1960s Marshall "checkerboard" basketweave: bold light-grey / black weave, bigger cells than salt & pepper
    checker_cloth("cloth_checker", (0.66, 0.65, 0.61), (0.10, 0.10, 0.10), cell=0.55)
    C.striped("cloth_gibson", (0.20, 0.10, 0.05), (0.50, 0.36, 0.17), pitch=0.7, width=0.3)


def checker_cloth(name, light, dark, cell=0.55, rough=0.85):
    """1960s Marshall checkerboard cloth: a regular basketweave, light threads one way and dark threads the other, so
    the woven squares read as a small grey / black check (cab_mats.basketweave is random salt & pepper)."""
    if name in M:
        return M[name]
    m, nt, b = C._new(name)
    b.inputs["Roughness"].default_value = rough
    vec = C._coord(nt)
    ck = nt.nodes.new("ShaderNodeTexChecker"); ck.inputs["Scale"].default_value = 1.0 / cell
    nt.links.new(vec, ck.inputs["Vector"])
    th = []
    for d in ("X", "Z"):
        w = nt.nodes.new("ShaderNodeTexWave"); w.wave_type = "BANDS"; w.bands_direction = d
        w.wave_profile = "SIN"; w.inputs["Scale"].default_value = 3.0 / cell
        nt.links.new(vec, w.inputs["Vector"])
        th.append(w)
    col = C._mix(nt, light, dark, ck.outputs["Fac"])
    shade = C._mix(nt, th[0].outputs["Color"], th[1].outputs["Color"], ck.outputs["Fac"])
    col = C._mix(nt, col, shade, 0.3, "MULTIPLY")
    nt.links.new(col, b.inputs["Base Color"])
    h = nt.nodes.new("ShaderNodeMix"); h.data_type = "FLOAT"
    nt.links.new(ck.outputs["Fac"], h.inputs["Factor"])
    nt.links.new(th[0].outputs["Fac"], h.inputs[2]); nt.links.new(th[1].outputs["Fac"], h.inputs[3])
    C._bump(nt, b, h.outputs[0], 0.45, 0.03)
    M[name] = m
    return m


# ------------------------------------------------------------------- helpers
def tube(name, pts, r, mat, closed=False):
    """A round strip (piping / trim) along a polyline of (x, y, z) points."""
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True
    sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    sp.use_cyclic_u = closed
    o = L.link(bpy.data.objects.new(name, cu)); o.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o.select_set(False)
    return L.smooth(o)


def quad(name, w, h, mat, y=0.0):
    """A flat quad in the local XZ plane (centre at the origin, facing -y), at local depth y."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z)) for x, z in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
    bm.faces.new(vs[::-1])
    return L.mat_assign(L.mesh_obj(name, bm), mat)


def cut(body, w, h, mx, depth):
    """Sink a w × h rectangle of the front [depth] cm into the body (local frame mx: XZ = the face, +y = inwards)."""
    c = L.box(body.name + "_cut", -w / 2, w / 2, -2.0, depth, -h / 2, h / 2)
    c.matrix_world = mx
    bpy.context.view_layer.update()
    mod = body.modifiers.new("cut" + c.name, "BOOLEAN"); mod.operation = "DIFFERENCE"; mod.object = c
    L.apply_mods(body)
    bpy.data.objects.remove(c)


class Front:
    """The front profile: faces stacked along s (cm from the bottom edge up the front)."""
    def __init__(self, yf, H, slant=None):
        self.faces = []
        if slant:
            zb, yt = slant
            self.faces.append((Vector((0, yf, 0)), Vector((0, 0, 1)), 0.0, zb))
            sl = Vector((0, yt - yf, H - zb)); ln = sl.length
            self.faces.append((Vector((0, yf, zb)), sl / ln, zb, zb + ln))
        else:
            self.faces.append((Vector((0, yf, 0)), Vector((0, 0, 1)), 0.0, H))
        self.S = self.faces[-1][3]

    @staticmethod
    def _n(u):
        return Vector((0, -u.z, u.y))              # outward normal (the faces are in the YZ profile)

    def face_of(self, s):
        for f in self.faces:
            if s <= f[3] + 1e-6:
                return f
        return self.faces[-1]

    def at(self, x, s, off=0.0):
        p0, u, s0, _ = self.face_of(s)
        return p0 + u * (s - s0) + self._n(u) * off + Vector((x, 0, 0))

    def matrix(self, x, s):
        """Local frame at (x, s): local x = x, local z = up the face, local +y = into the cab."""
        p0, u, s0, _ = self.face_of(s)
        n = self._n(u)
        m = Matrix(((1, 0, 0), (0, 0, 0), (0, 0, 0))).to_4x4()
        m.col[0] = (1, 0, 0, 0); m.col[1] = (*(-n), 0); m.col[2] = (*u, 0)
        m.col[3] = (*self.at(x, s), 1)
        return m

    def spans(self, s_lo, s_hi):
        """(face, s0, s1) pieces of the range [s_lo, s_hi] on each face."""
        out = []
        for f in self.faces:
            a, b = max(s_lo, f[2]), min(s_hi, f[3])
            if b > a + 1e-3:
                out.append((f, a, b))
        return out

    def outline(self, x0, x1, s_lo, s_hi, off):
        """A closed path round the rectangle x0..x1 × s_lo..s_hi, bending with the faces."""
        bends = [f[3] for f in self.faces[:-1] if s_lo < f[3] < s_hi]
        right = [self.at(x1, s, off) for s in [s_lo] + bends + [s_hi]]
        left = [self.at(x0, s, off) for s in [s_hi] + bends[::-1] + [s_lo]]
        return [tuple(p) for p in right + left]


def corners(W, D, H, yf, where, mat, s=4.2, top_front=True):
    """Corner protectors: where = 'all' | 'front' | 'rear' | 'top' (the 4 top) | 'bottom'."""
    for x in (-W / 2, W / 2):
        for y in (yf, D / 2):
            for z in (0.0, H):
                front = y == yf
                if where == "front" and not front or where == "rear" and front:
                    continue
                if where == "top" and z == 0 or where == "bottom" and z == H:
                    continue
                if front and z == H and not top_front:
                    continue
                sx, sy, sz = (1 if x > 0 else -1), (1 if y > 0 else -1), (1 if z > 0 else -1)
                lo = lambda c, sg: c - s if sg > 0 else c - 0.3
                hi = lambda c, sg: c + 0.3 if sg > 0 else c + s
                L.box(f"corner_{sx}{sy}{sz}", lo(x, sx), hi(x, sx), lo(y, sy), hi(y, sy), lo(z, sz), hi(z, sz),
                      mat=mat, bev=min(1.4, s * 0.3), segs=4)


def side_handles(W, z, w=17.0, h=6.0, mat=None):
    for sg in (-1, 1):
        x = sg * W / 2
        L.box(f"handle{sg}", x - 0.5 if sg > 0 else x - 1.8, x + 1.8 if sg > 0 else x + 0.5, -w / 2, w / 2,
              z - h / 2, z + h / 2, mat=mat or M["plastic_black"], bev=1.4, segs=4)


def top_handle(H, w=24.0, mat=None, caps="chrome"):
    L.box("handle_top", -w / 2, w / 2, -1.9, 1.9, H + 0.4, H + 2.4, mat=mat or M["leather"], bev=0.9, segs=4)
    for sg in (-1, 1):
        L.box(f"handle_cap{sg}", sg * (w / 2 + 1.2) - 1.7, sg * (w / 2 + 1.2) + 1.7, -1.8, 1.8, H, H + 1.0,
              mat=M[caps] if caps in M else M["chrome"], bev=0.4)


def casters(W, D, yf, r=3.5):
    """Four casters under the cab (the cab sits on them)."""
    for x in (-W / 2 + 6, W / 2 - 6):
        for y in (yf + 6, D / 2 - 6):
            L.box(f"cplate{x}{y}", x - 3, x + 3, y - 3, y + 3, -0.6, 0, mat=M["chrome"], bev=0.2)
            w = L.cyl(f"wheel{x}{y}", r, 2.4, -1.2, 32, mat=M["rubber"], bev=0.4)
            w.matrix_world = Matrix.Translation((x, y, -0.6 - r)) @ Matrix.Rotation(math.radians(90), 4, "Y") @ \
                Matrix.Translation((0, 0, 0))


# -------------------------------------------------------------------- builder
def build(sp):
    W, D, H = sp["size"]
    yf = -D / 2
    cover = M[sp.get("cover", "levant_black")]
    rnd = sp.get("round", 1.2)
    z0 = 0.0
    if sp.get("slant"):
        zb, top_d = sp["slant"]
        yt = D / 2 - top_d
        prof = [(yf, 0), (D / 2, 0), (D / 2, H), (yt, H), (yf, zb)]
        body = L.prism_x("body", prof, -W / 2, W / 2, mat=cover, bev=rnd, segs=5)
        fr = Front(yf, H, (zb, yt))
    else:
        body = L.box("body", -W / 2, W / 2, yf, D / 2, 0, H, mat=cover, bev=rnd, segs=5)
        fr = Front(yf, H)
    bl, br, bb, bt = sp["border"]                     # tolex visible round the grille: left, right, bottom, top
    x0, x1 = -W / 2 + bl, W / 2 - br
    s_lo, s_hi = bb, fr.S - bt
    gw = x1 - x0
    sink = sp.get("sink", 0.35)                        # the cloth sits this far into the front
    for i, (f, a, b) in enumerate(fr.spans(s_lo, s_hi)):
        mx = fr.matrix((x0 + x1) / 2, (a + b) / 2)
        cut(body, gw, b - a + (0.02 if i else 0), mx, sink)
        g = quad(f"grille{i}", gw, b - a + 0.02, M[sp["grille"]], y=sink - 0.02)
        g.matrix_world = mx
    # extra cloth / panel bands drawn ON the grille (e.g. a tweed narrow panel strip) : (s_from, s_to, mat)
    for i, (a, b, mat) in enumerate(sp.get("bands", ())):
        for j, (f, aa, bb2) in enumerate(fr.spans(a, b)):
            q = quad(f"band{i}{j}", gw, bb2 - aa, M[mat], y=sink - 0.05)
            q.matrix_world = fr.matrix((x0 + x1) / 2, (aa + bb2) / 2)
    pip = sp.get("piping")
    if pip:
        tube("piping", fr.outline(x0, x1, s_lo, s_hi, 0.05), sp.get("piping_r", 0.4), M[f"piping_{pip}"], True)
    if sp.get("trim"):                                  # metal trim strip round the grille
        tube("trim", fr.outline(x0 - 0.2, x1 + 0.2, s_lo - 0.2, s_hi + 0.2, 0.1), 0.45, M[sp["trim"]], True)
    for i, (a, b, mat) in enumerate(sp.get("strips", ())):   # thin lines across the front (s, piping material)
        tube(f"strip{i}", [tuple(fr.at(-W / 2 + a, b, 0.1)), tuple(fr.at(W / 2 - a, b, 0.1))], 0.35, M[mat])
    c = sp.get("corners")
    if c:
        corners(W, D, H, yf, c[1], M[c[0]], sp.get("corner_size", 4.2), top_front=not sp.get("slant"))
    h = sp.get("handles", ())
    if "side" in h:
        side_handles(W, H * sp.get("handle_z", 0.6))
    if "top" in h:
        top_handle(H, sp.get("top_handle_w", 22.0), M[sp.get("top_handle_mat", "leather")])
    if sp.get("casters"):
        casters(W, D, yf)
    for i, (x, s, w, hh, mat) in enumerate(sp.get("plates", ())):   # flat front plates (e.g. a coloured band)
        q = quad(f"plate{i}", w, hh, M[mat], y=-0.08)
        q.matrix_world = fr.matrix(x, s)
    return body


# ---------------------------------------------------------------------- cabs
# key: (IR fxId, spec). Sizes W × D × H in cm. border = tolex visible left, right, bottom, top (cm, along the front).
CABS = {}


def cab(key, fx, **spec):
    CABS[key] = (fx, spec)


# --- tweed era (narrow panel: tweed strips top / bottom / sides round a striped linen cloth; controls on top)
cab("champ1x8", 401, size=(34.3, 19.3, 31.8), cover="tweed", round=2.0, border=(2.0, 2.0, 4.0, 4.0),
    grille="cloth_brown_gold", handles=("top",), top_handle_w=13, top_handle_mat="leather_brown")
cab("princeton1x10", 402, size=(41, 21, 34), cover="tweed", round=2.0, border=(2.5, 2.5, 4.5, 4.5),
    grille="cloth_brown_gold", handles=("top",), top_handle_w=16, top_handle_mat="leather_brown")
cab("tweed2x12", 405, size=(67.3, 26.7, 48.3), cover="tweed", round=2.2, border=(2.5, 2.5, 5.0, 5.0),
    grille="cloth_brown_gold", handles=("top",), top_handle_w=22, top_handle_mat="leather_brown")
# --- Fender black / silver (the front control-panel strip as plain tolex: the cab only, no controls)
cab("vibrolux1x12", 403, size=(56, 24, 42), cover="vinyl_black", border=(2.0, 2.0, 2.2, 10.5),
    grille="cloth_silver_blue", trim="chrome", handles=("top",), top_handle_mat="plastic_black")
cab("twin2x12", 406, size=(67.3, 26.7, 50.5), cover="levant_black", border=(2.0, 2.0, 2.5, 11.5),
    grille="cloth_silver", piping="white", piping_r=0.3, handles=("top",), top_handle_mat="plastic_black")
# --- VOX: diamond cloth, thin white piping, controls on top at the rear
cab("ac15", 404, size=(60.2, 26.5, 45.6), cover="vinyl_black", border=(2.2, 2.2, 2.2, 5.5),
    grille="cloth_vox", piping="white", piping_r=0.3, handles=("top",), top_handle_w=20)
# --- Mesa / Roland combos (cab only)
cab("lonestar2x12", 407, size=(68, 29.8, 51.4), cover="bronco_black", border=(2.5, 2.5, 2.5, 11.0),
    grille="cloth_jute_black", corners=("corner_black", "all"), handles=("top",), top_handle_mat="plastic_black")
cab("jc2x12", 408, size=(76, 28, 56), cover="vinyl_black", border=(2.0, 2.0, 2.0, 12.0),
    grille="cloth_blackgrey", corners=("chrome", "all"), corner_size=5.0, handles=("side",), casters=True)
# --- British closed cabs
cab("brit2x12", 409, size=(74, 30.5, 60), border=(2.0, 2.0, 2.0, 2.0), grille="cloth_blackgold", piping="white",
    corners=("corner_black", "all"), handles=("side",), handle_z=0.55)
cab("brit4x12", 410, size=(77, 36.5, 75.5), slant=(37.0, 26.0), border=(2.0, 2.0, 2.0, 2.0),
    grille="cloth_saltpepper", piping="white", corners=("corner_black", "all"), handles=("side",), handle_z=0.62,
    casters=True)
# --- high gain 4x12
cab("bogner4x12", 411, size=(75.6, 35.6, 76.8), cover="bronco_black", border=(2.5, 2.5, 2.5, 2.5),
    grille="cloth_black", piping="silver", piping_r=0.3, corners=("chrome", "all"), handles=("side",), casters=True)
cab("diezel4x12", 412, size=(73.7, 36.2, 75.6), cover="vinyl_black", border=(3.0, 3.0, 3.0, 3.0),
    grille="cloth_black", corners=("corner_black", "all"), corner_size=5.0, handles=("side",), casters=True)
cab("6505_4x12", 413, size=(76.2, 35.9, 77), slant=(40.0, 24.0), cover="vinyl_black", border=(3.0, 3.0, 3.0, 3.0),
    grille="cloth_black", corners=("chrome", "all"), handles=("side",), casters=True)
cab("soldano4x12", 414, size=(71.1, 35.6, 73), slant=(36.0, 25.0), cover="vinyl_black",
    border=(2.5, 2.5, 2.5, 2.5), grille="cloth_black", piping="white", piping_r=0.3,
    corners=("corner_black", "all"), handles=("side",), casters=True)
cab("recto4x12", 415, size=(76.5, 36.2, 78.5), slant=(41.0, 24.0), cover="bronco_black",
    border=(3.0, 3.0, 3.0, 3.0), grille="cloth_jute_black", corners=("corner_black", "all"), corner_size=5.0,
    handles=("side",), casters=True)
# --- bass
cab("svt410hlf", 421, size=(61, 48, 72), cover="vinyl_black", border=(2.5, 2.5, 2.5, 2.5), grille="cloth_ampeg",
    corners=("chrome", "all"), handles=("side",), casters=True)
cab("mark210", 427, size=(59, 48, 50), cover="vinyl_black", border=(1.6, 1.6, 1.6, 1.6),
    grille="grille_steel_black", sink=0.2, handles=("side",))
cab("svt410he", 428, size=(61, 40.6, 63.5), cover="vinyl_black", border=(2.5, 2.5, 2.5, 2.5), grille="cloth_ampeg",
    corners=("chrome", "all"), handles=("side",))


# ------------------------------------------------------------ Ampero cabs
# Keys used by RE/render/specs/cabs.json. fx id 0 = no PM IR id. Sizes are approximate real sizes (W × D × H, cm).
# --- 1x10 / 1x12 combos (cab only: the control strip, when on the front, is plain covering)
cab("ac4_1x10", 0, size=(45, 22, 38), cover="vinyl_black", border=(2.0, 2.0, 2.0, 4.5),
    grille="cloth_vox", piping="white", piping_r=0.28, handles=("top",), top_handle_w=15)
cab("gibson1x10", 0, size=(45, 22, 38), cover="gibson_brown", round=2.0, border=(3.0, 3.0, 4.0, 5.0),
    grille="cloth_gibson", piping="gold", piping_r=0.3, handles=("top",), top_handle_w=14,
    top_handle_mat="leather_brown")
cab("gibson1x12", 0, size=(56, 24, 44), cover="gibson_brown", round=2.0, border=(3.0, 3.0, 4.5, 5.5),
    grille="cloth_gibson", piping="gold", piping_r=0.3, handles=("top",), top_handle_w=17,
    top_handle_mat="leather_brown")
cab("tweed1x12", 0, size=(51, 23, 42), cover="tweed", round=2.0, border=(2.5, 2.5, 4.5, 4.5),
    grille="cloth_brown_gold", handles=("top",), top_handle_w=18, top_handle_mat="leather_brown")
cab("deluxe1x12", 0, size=(62, 24, 43), cover="levant_black", border=(2.0, 2.0, 2.2, 10.5),
    grille="cloth_silver", piping="white", piping_r=0.3, handles=("top",), top_handle_mat="plastic_black")
cab("brit1x12", 0, size=(50, 26, 51), border=(2.0, 2.0, 2.0, 2.0), grille="cloth_blackgold", piping="white",
    corners=("corner_black", "all"), handles=("top",), top_handle_w=18)
# --- 2x12
cab("ac30", 0, size=(70, 26.5, 55.5), cover="vinyl_black", border=(2.2, 2.2, 2.2, 6.0),
    grille="cloth_vox", piping="white", piping_r=0.3, handles=("top",), top_handle_w=24)
cab("bogner2x12", 0, size=(76, 30, 52), cover="bronco_black", border=(2.5, 2.5, 2.5, 2.5),
    grille="cloth_black", piping="silver", piping_r=0.3, corners=("chrome", "all"), handles=("side",))
cab("shiva2x12", 0, size=(70, 27, 53), cover="bronco_black", border=(2.5, 2.5, 2.5, 11.0),
    grille="cloth_black", piping="silver", piping_r=0.3, corners=("chrome", "all"), handles=("top",),
    top_handle_mat="plastic_black")
cab("orange2x12", 0, size=(72, 34, 54), cover="levant_orange", border=(3.0, 3.0, 3.0, 3.0),
    grille="cloth_orange_beige", corners=("corner_black", "all"), corner_size=4.6, handles=("side",))
cab("recto2x12", 0, size=(75.5, 33, 49.5), cover="bronco_black", border=(3.0, 3.0, 3.0, 3.0),
    grille="cloth_jute_black", corners=("corner_black", "all"), corner_size=5.0, handles=("side",))
# --- 4x10
cab("super4x10", 0, size=(63.5, 26, 66), cover="levant_black", border=(2.0, 2.0, 2.5, 11.5),
    grille="cloth_silver", piping="white", piping_r=0.3, handles=("top",), top_handle_mat="plastic_black")
cab("bogner4x10", 0, size=(61, 33, 66), cover="bronco_black", border=(2.5, 2.5, 2.5, 2.5),
    grille="cloth_black", piping="silver", piping_r=0.3, corners=("chrome", "all"), handles=("side",))
# --- 4x12
cab("evh4x12", 0, size=(76, 36, 77), slant=(40.0, 24.0), cover="vinyl_black", border=(3.0, 3.0, 3.0, 3.0),
    grille="cloth_black", corners=("corner_black", "all"), corner_size=5.0, handles=("side",), casters=True)
cab("engl4x12", 0, size=(76, 35.5, 76), slant=(40.0, 24.0), cover="bronco_black", border=(3.0, 3.0, 3.0, 3.0),
    grille="cloth_black", piping="silver", piping_r=0.3, corners=("corner_black", "all"), corner_size=5.0,
    handles=("side",), casters=True)
cab("friedman4x12", 0, size=(76, 35.5, 76), slant=(38.0, 25.0), border=(2.0, 2.0, 2.0, 2.0),
    grille="cloth_blackgold", piping="white", corners=("corner_black", "all"), handles=("side",), handle_z=0.62,
    casters=True)
cab("brit4x12_modern", 0, size=(77, 36.5, 75.5), slant=(37.0, 26.0), border=(2.0, 2.0, 2.0, 2.0),
    grille="cloth_blackgold", piping="white", corners=("corner_black", "all"), handles=("side",), handle_z=0.62,
    casters=True)
cab("brit4x12_check", 0, size=(77, 36.5, 75.5), slant=(37.0, 26.0), border=(2.0, 2.0, 2.0, 2.0),
    grille="cloth_checker", piping="white", corners=("corner_black", "all"), handles=("side",), handle_z=0.62)
cab("brit1982b", 0, size=(80, 36.5, 82), border=(2.0, 2.0, 2.0, 2.0), grille="cloth_blackgold", piping="white",
    corners=("corner_black", "all"), handles=("side",), handle_z=0.62, casters=True)
cab("orange4x12", 0, size=(76, 36, 76), cover="levant_orange", border=(3.0, 3.0, 3.0, 3.0),
    grille="cloth_orange_beige", corners=("corner_black", "all"), corner_size=4.6, handles=("side",))
cab("mesa4x12", 0, size=(76, 36, 74), cover="bronco_black", border=(3.0, 3.0, 3.0, 3.0),
    grille="cloth_jute_black", corners=("corner_black", "all"), corner_size=5.0, handles=("side",), casters=True)
# --- bass
cab("svt210av", 0, size=(61, 38, 41), cover="vinyl_black", border=(2.5, 2.5, 2.5, 2.5), grille="cloth_ampeg",
    piping="white", piping_r=0.3, corners=("chrome", "all"), handles=("side",))


# -------------------------------------------------------------------- render
THREADS = int(os.environ.get("CAB_THREADS", "3"))


def render_views(pid, out_dir, samples, views):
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
    for v in views:
        L.setup_render((1000, 1000), samples)
        s.render.threads = THREADS                     # CPU rule: setup_render fixes 6 threads
        dirv = Vector(dirs[v]).normalized()
        d = radius / math.tan(fov / 2) * 1.05
        s.camera = L.camera(f"cam_{v}", tuple(tgt + dirv * d), tuple(tgt), lens=lens)
        L._render(os.path.join(out_dir, f"{pid}_{v}.png"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, f"{pid}.blend"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out_root = os.path.abspath(argv[0] if argv else "out_cab")
    samples = int(argv[1]) if len(argv) > 1 else 32
    ids = argv[2].split(",") if len(argv) > 2 and argv[2] != "all" else list(CABS)
    views = tuple(argv[3].split(",")) if len(argv) > 3 else ("hero",)
    os.makedirs(out_root, exist_ok=True)
    with open(os.path.join(out_root, "list.json"), "w", encoding="utf-8") as f:
        json.dump([[k, fx] for k, (fx, _) in CABS.items()], f)
    for pid in ids:
        L.reset(); L.common(); mats()
        build(CABS[pid][1])
        bpy.context.view_layer.update()
        render_views(pid, os.path.join(out_root, pid), samples, views)


main()
