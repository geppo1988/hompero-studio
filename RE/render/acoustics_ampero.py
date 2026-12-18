"""Hompero Studio (Ampero II Stage): acoustic-simulator body pictures (specs/cabs.json pics with kind "acoustic", one
picture per "body"), in the same studio look as the cab renders (pedal_lib lighting / ground / camera from the Pocket
Master pipeline PMR, imported, never modified). Real look, no logos, no brand names, plain headstocks.

    blender -b --factory-startup -t 3 -P acoustics_ampero.py -- <out_root> [samples] [keys|all]

Per body (<out_root>/<key>/): <key>_hero.png (3/4), <key>.blend.
Coordinates in cm, built flat: x across the top (+x = bass side), y = depth (top face at y = 0, facing -y, back at +y),
z = v = along the instrument (tail end at 0, neck up). The instrument is then leaned back a little, like on a stand.
"""
import bpy, bmesh, math, os, sys
from mathutils import Matrix, Vector

PMR = os.environ.get("PMR") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..",
    "PocketMaster", "RE", "cfw", "design", "img", "pedal_render"))
sys.dont_write_bytecode = True                         # never write into PMR (no __pycache__ there)
sys.path.insert(0, PMR)
import pedal_lib as L
from pedal_lib import M
import cab_mats as C

THREADS = int(os.environ.get("CAB_THREADS", "3"))


# ------------------------------------------------------------------ materials
def _node(nt, kind, **inp):
    n = nt.nodes.new(kind)
    for k, v in inp.items():
        n.inputs[k].default_value = v
    return n


def wood(name, base, dark, scale=2.0, distort=3.0, contrast=0.5, rough=0.35, coat=1.0, axes=(1.0, 0.0, 0.04),
         figure=0.0, burst=None):
    """Lacquered wood: grain bands (along v), optional flame figure (bands across), optional sunburst from the 'edge'
    vertex attribute (cm from the body edge): burst = (mid_rgb, edge_rgb, d_mid, d_clear)."""
    if name in M:
        return M[name]
    m, nt, b = C._new(name)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.06
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = axes
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = "DIAGONAL"
    wv.wave_profile = "SIN"
    for k, v in (("Scale", scale), ("Distortion", distort), ("Detail", 3.0), ("Detail Scale", 1.2)):
        wv.inputs[k].default_value = v
    nt.links.new(mp.outputs["Vector"], wv.inputs["Vector"])
    pw = _node(nt, "ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 3.0
    nt.links.new(wv.outputs["Fac"], pw.inputs[0])
    mul = _node(nt, "ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = contrast
    nt.links.new(pw.outputs[0], mul.inputs[0])
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 0.35; nz.inputs["Detail"].default_value = 4
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    col = C._mix(nt, base, dark, mul.outputs[0])
    col = C._mix(nt, col, tuple(c * 0.8 for c in base), nz.outputs["Fac"])
    height = wv.outputs["Fac"]
    if figure:                                          # flame: soft bands across the grain
        mp2 = nt.nodes.new("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (0.08, 0.3, 1.0)
        nt.links.new(tc.outputs["Object"], mp2.inputs["Vector"])
        fw = nt.nodes.new("ShaderNodeTexWave"); fw.wave_type = "BANDS"; fw.bands_direction = "Z"
        fw.inputs["Scale"].default_value = 1.4; fw.inputs["Distortion"].default_value = 6.0
        nt.links.new(mp2.outputs["Vector"], fw.inputs["Vector"])
        fm = _node(nt, "ShaderNodeMath"); fm.operation = "MULTIPLY"; fm.inputs[1].default_value = figure
        nt.links.new(fw.outputs["Fac"], fm.inputs[0])
        col = C._mix(nt, col, tuple(c * 0.55 for c in base), fm.outputs[0])
    if burst:
        mid, edge, d_mid, d_clear = burst
        at = nt.nodes.new("ShaderNodeAttribute"); at.attribute_name = "edge"
        r1 = nt.nodes.new("ShaderNodeMapRange"); r1.interpolation_type = "SMOOTHSTEP"
        r1.inputs["From Min"].default_value = d_clear; r1.inputs["From Max"].default_value = d_mid
        nt.links.new(at.outputs["Fac"], r1.inputs["Value"])
        r2 = nt.nodes.new("ShaderNodeMapRange"); r2.interpolation_type = "SMOOTHSTEP"
        r2.inputs["From Min"].default_value = d_mid; r2.inputs["From Max"].default_value = 0.0
        nt.links.new(at.outputs["Fac"], r2.inputs["Value"])
        col = C._mix(nt, col, mid, r1.outputs["Result"], "MULTIPLY")
        col = C._mix(nt, col, edge, r2.outputs["Result"])
    nt.links.new(col, b.inputs["Base Color"])
    C._bump(nt, b, height, 0.04, 0.01)
    M[name] = m
    return m


def tortoise(name="tortoise"):
    if name in M:
        return M[name]
    m, nt, b = C._new(name)
    b.inputs["Roughness"].default_value = 0.18; b.inputs["Coat Weight"].default_value = 1.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 1.3
    nz.inputs["Detail"].default_value = 6; nz.inputs["Distortion"].default_value = 1.5
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    r = nt.nodes.new("ShaderNodeMapRange"); r.inputs["From Min"].default_value = 0.45; r.inputs["From Max"].default_value = 0.62
    nt.links.new(nz.outputs["Fac"], r.inputs["Value"])
    col = C._mix(nt, (0.015, 0.006, 0.002), (0.24, 0.08, 0.015), r.outputs["Result"])
    nt.links.new(col, b.inputs["Base Color"])
    M[name] = m
    return m


def mosaic(name="mosaic"):
    """Classical rosette: small coloured wood tiles."""
    if name in M:
        return M[name]
    m, nt, b = C._new(name)
    b.inputs["Roughness"].default_value = 0.3; b.inputs["Coat Weight"].default_value = 1.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    br = nt.nodes.new("ShaderNodeTexBrick")
    br.inputs["Color1"].default_value = (0.32, 0.20, 0.08, 1); br.inputs["Color2"].default_value = (0.05, 0.12, 0.06, 1)
    br.inputs["Mortar"].default_value = (0.55, 0.42, 0.22, 1)
    br.inputs["Scale"].default_value = 3.2; br.inputs["Mortar Size"].default_value = 0.03
    br.inputs["Brick Width"].default_value = 0.5; br.inputs["Row Height"].default_value = 0.25
    nt.links.new(tc.outputs["Object"], br.inputs["Vector"])
    ck = nt.nodes.new("ShaderNodeTexChecker"); ck.inputs["Scale"].default_value = 2.3
    ck.inputs["Color1"].default_value = (0.42, 0.10, 0.05, 1); ck.inputs["Color2"].default_value = (0.7, 0.55, 0.3, 1)
    nt.links.new(tc.outputs["Object"], ck.inputs["Vector"])
    col = C._mix(nt, br.outputs["Color"], ck.outputs["Color"], 0.35)
    nt.links.new(col, b.inputs["Base Color"])
    M[name] = m
    return m


def mats():
    L.principled("bind_cream", (0.72, 0.62, 0.42), rough=0.25, coat=1.0)
    L.principled("bind_white", (0.80, 0.78, 0.72), rough=0.25, coat=1.0)
    L.principled("bind_black", (0.012, 0.012, 0.012), rough=0.25, coat=1.0)
    L.principled("purfl", (0.01, 0.009, 0.008), rough=0.3, coat=1.0)
    L.principled("hole", (0.028, 0.014, 0.006), rough=0.9)
    L.principled("ebony", (0.014, 0.011, 0.009), rough=0.32, coat=0.4)
    wood("rosewood_fb", (0.075, 0.035, 0.018), (0.02, 0.01, 0.006), scale=1.2, distort=6, contrast=0.7, rough=0.5,
         coat=0.1, axes=(1, 0, 0.05))
    L.principled("bone", (0.80, 0.75, 0.62), rough=0.35, coat=0.3)
    L.principled("pearl", (0.82, 0.80, 0.74), rough=0.15, coat=1.0)
    L.principled("fret", (0.78, 0.78, 0.76), rough=0.18, metal=1.0)
    L.principled("str_steel", (0.85, 0.85, 0.86), rough=0.2, metal=1.0)
    L.principled("str_bronze", (0.78, 0.52, 0.26), rough=0.25, metal=1.0)
    L.principled("str_nylon", (0.86, 0.85, 0.80), rough=0.2, coat=0.6)
    L.principled("str_silver", (0.80, 0.80, 0.82), rough=0.3, metal=1.0)
    L.principled("brass", (0.75, 0.55, 0.25), rough=0.3, metal=1.0)
    L.principled("nickel", (0.55, 0.55, 0.53), rough=0.28, metal=1.0)
    L.principled("pg_black", (0.012, 0.012, 0.013), rough=0.12, coat=1.0)
    L.principled("pin_black", (0.015, 0.015, 0.015), rough=0.2, coat=1.0)
    tortoise(); mosaic()
    wood("mahogany", (0.20, 0.075, 0.03), (0.08, 0.025, 0.01), scale=0.9, distort=4, contrast=0.6, axes=(1, 1, 0.05))
    wood("rosewood", (0.10, 0.04, 0.018), (0.025, 0.01, 0.005), scale=0.6, distort=9, contrast=0.85, axes=(1, 1, 0.05))
    wood("ebony_dark", (0.05, 0.025, 0.014), (0.012, 0.008, 0.006), scale=0.6, distort=8, contrast=0.8,
         axes=(1, 1, 0.05))
    wood("maple_amber", (0.42, 0.20, 0.06), (0.22, 0.09, 0.025), scale=0.9, distort=3, contrast=0.4, axes=(1, 1, 0.05),
         figure=0.5)
    wood("maple_light", (0.55, 0.38, 0.17), (0.35, 0.21, 0.08), scale=0.9, distort=3, contrast=0.35, axes=(1, 0, 0.05))
    wood("cherry_sides", (0.17, 0.03, 0.012), (0.06, 0.01, 0.005), scale=0.9, distort=4, contrast=0.6, axes=(1, 1, 0.05))
    wood("mando_sides", (0.16, 0.06, 0.02), (0.05, 0.02, 0.008), scale=0.8, distort=3, contrast=0.5,
         axes=(1, 1, 0.05), figure=0.6)
    wood("bass_sides", (0.17, 0.06, 0.018), (0.06, 0.02, 0.006), scale=0.7, distort=3, contrast=0.5,
         axes=(1, 1, 0.05), figure=0.7)
    # tops (spruce: fine straight grain; cedar: warmer, redder)
    wood("spruce", (0.62, 0.42, 0.20), (0.36, 0.21, 0.08), scale=2.2, distort=1.2, contrast=0.55, axes=(1, 0, 0.03))
    wood("cedar", (0.42, 0.20, 0.08), (0.24, 0.10, 0.035), scale=2.0, distort=1.2, contrast=0.5, axes=(1, 0, 0.03))
    wood("spruce_tobacco", (0.62, 0.40, 0.17), (0.36, 0.21, 0.08), scale=2.2, distort=1.2, contrast=0.55,
         axes=(1, 0, 0.03), burst=((0.55, 0.25, 0.08), (0.025, 0.012, 0.006), 4.0, 11.0))
    wood("spruce_cherry", (0.62, 0.36, 0.14), (0.36, 0.18, 0.06), scale=2.2, distort=1.2, contrast=0.55,
         axes=(1, 0, 0.03), burst=((0.65, 0.12, 0.05), (0.10, 0.012, 0.006), 4.0, 12.0))
    wood("mando_top", (0.60, 0.36, 0.12), (0.35, 0.18, 0.06), scale=2.4, distort=1.2, contrast=0.5,
         axes=(1, 0, 0.03), burst=((0.50, 0.22, 0.07), (0.03, 0.012, 0.006), 2.2, 6.0))
    wood("bass_top", (0.22, 0.075, 0.02), (0.11, 0.035, 0.01), scale=1.6, distort=1.5, contrast=0.55,
         axes=(1, 0, 0.03), burst=((0.7, 0.5, 0.4), (0.05, 0.016, 0.006), 6.0, 22.0))


# ------------------------------------------------------------------- helpers
def obj(name, bm, mat=None, sm=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = L.mesh_obj(name, bm)
    if mat:
        L.mat_assign(o, mat)
    if sm:
        L.smooth(o)
    return o


def hexa(name, P, mat, bev=0.0, segs=2):
    """Six-sided block from 8 points: P[0:4] one end loop, P[4:8] the other end loop (same order)."""
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in P]
    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([vs[i] for i in f])
    o = obj(name, bm, mat)
    if bev:
        L.bevel(o, bev, segs, 35); L.smooth(o)
    return o


def board(name, v0, v1, hw0, hw1, yf0, yf1, yb0, yb1, mat, bev=0.0, segs=2, x=0.0):
    """Tapered board along v: half width hw0 -> hw1, front y yf0 -> yf1, back y yb0 -> yb1."""
    P = [(x - hw0, yf0, v0), (x + hw0, yf0, v0), (x + hw0, yb0, v0), (x - hw0, yb0, v0),
         (x - hw1, yf1, v1), (x + hw1, yf1, v1), (x + hw1, yb1, v1), (x - hw1, yb1, v1)]
    return hexa(name, P, mat, bev, segs)


def slab(name, pts, y0, y1, mat, bev=0.0, segs=2):
    """Outline (x, v) extruded along y from y0 (front) to y1."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y0, v)) for x, v in pts]
    b = [bm.verts.new((x, y1, v)) for x, v in pts]
    bm.faces.new(a); bm.faces.new(b[::-1])
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], b[i], b[j], a[j]))
    o = obj(name, bm, mat)
    if bev:
        L.bevel(o, bev, segs, 35); L.smooth(o)
    return o


def cyl_ax(name, r, p0, p1, mat, segs=24, r1=None, bev=0.0):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    o = L.cyl(name, r, d.length, 0.0, segs, r_top=r1, mat=mat, bev=bev)
    o.matrix_world = Matrix.Translation(p0) @ d.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    return o


def tube(name, pts, r, mat):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = r; cu.bevel_resolution = 2; cu.use_fill_caps = True
    sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    o = L.link(bpy.data.objects.new(name, cu)); o.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o.select_set(False)
    return L.smooth(o)


def annulus(name, cx, cv, r0, r1, mat, y, n=96, ell=1.0, rows=2):
    """Flat ring (or disc if r0 == 0) in the top plane at depth y; ell stretches it along v (oval)."""
    bm = bmesh.new()
    rings = []
    for k in range(rows + 1):
        r = r0 + (r1 - r0) * k / rows
        if r <= 1e-6:
            rings.append(None); continue
        rings.append([bm.verts.new((cx + r * math.cos(2 * math.pi * i / n), y,
                                    cv + r * ell * math.sin(2 * math.pi * i / n))) for i in range(n)])
    for k in range(rows):
        A, B = rings[k], rings[k + 1]
        if A is None:
            c = bm.verts.new((cx, y, cv))
            for i in range(n):
                bm.faces.new((c, B[i], B[(i + 1) % n]))
        else:
            for i in range(n):
                bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    return obj(name, bm, mat)


def ribbon(name, pts, widths, mat, y):
    """A strip along a polyline (x, v) with per-point width."""
    bm = bmesh.new(); L_, R_ = [], []
    n = len(pts)
    for i, (p, w) in enumerate(zip(pts, widths)):
        a = Vector(pts[max(0, i - 1)]); b = Vector(pts[min(n - 1, i + 1)])
        t = (b - a).normalized(); nn = Vector((-t.y, t.x))
        L_.append(bm.verts.new((p[0] + nn.x * w / 2, y, p[1] + nn.y * w / 2)))
        R_.append(bm.verts.new((p[0] - nn.x * w / 2, y, p[1] - nn.y * w / 2)))
    for i in range(n - 1):
        bm.faces.new((L_[i], L_[i + 1], R_[i + 1], R_[i]))
    return obj(name, bm, mat)


def wrap(o, target, off=0.012):
    """Lay a flat decal onto the (arched) top: project along y."""
    s = o.modifiers.new("wrap", "SHRINKWRAP"); s.target = target; s.wrap_method = "PROJECT"
    s.use_project_y = True; s.use_negative_direction = True; s.use_positive_direction = True
    s.offset = off; s.wrap_mode = "ON_SURFACE"
    return o


# ------------------------------------------------------------------ outlines
def catmull(pts, n=6):
    """Closed centripetal Catmull-Rom (no loops / overshoot with uneven point spacing)."""
    P = []
    for p in pts:
        p = Vector(p)
        if not P or (p - P[-1]).length > 1e-4:
            P.append(p)
    if (P[0] - P[-1]).length < 1e-4:
        P.pop()
    out = []; N = len(P)
    for i in range(N):
        p0, p1, p2, p3 = (P[(i + k) % N] for k in (-1, 0, 1, 2))
        t0 = 0.0; t1 = t0 + (p1 - p0).length ** 0.5; t2 = t1 + (p2 - p1).length ** 0.5; t3 = t2 + (p3 - p2).length ** 0.5
        for s in range(n):
            t = t1 + (t2 - t1) * s / n
            a1 = p0 * ((t1 - t) / (t1 - t0)) + p1 * ((t - t0) / (t1 - t0))
            a2 = p1 * ((t2 - t) / (t2 - t1)) + p2 * ((t - t1) / (t2 - t1))
            a3 = p2 * ((t3 - t) / (t3 - t2)) + p3 * ((t - t2) / (t3 - t2))
            b1 = a1 * ((t2 - t) / (t2 - t0)) + a2 * ((t - t0) / (t2 - t0))
            b2 = a2 * ((t3 - t) / (t3 - t1)) + a3 * ((t - t1) / (t3 - t1))
            out.append(b1 * ((t2 - t) / (t2 - t1)) + b2 * ((t - t1) / (t2 - t1)))
    return out


def resample(pts, count):
    pts = [Vector(p) for p in pts]
    seg = [(pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts))]
    lens = [(b - a).length for a, b in seg]; tot = sum(lens)
    out, i, acc = [], 0, 0.0
    for k in range(count):
        d = tot * k / count
        while acc + lens[i] < d:
            acc += lens[i]; i += 1
        a, b = seg[i]; t = (d - acc) / lens[i] if lens[i] else 0
        out.append(a.lerp(b, t))
    return out


def ccw(pts):
    a = sum(pts[i].x * pts[(i + 1) % len(pts)].y - pts[(i + 1) % len(pts)].x * pts[i].y for i in range(len(pts)))
    return pts if a > 0 else pts[::-1]


def inset(pts, d, smooth=0):
    """Offset a CCW closed outline inwards by d (then a few smoothing passes, so sharp corners do not fold)."""
    n = len(pts); out = []
    for i in range(n):
        t = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        out.append(pts[i] + Vector((-t.y, t.x)) * d)
    for _ in range(smooth if d > 0 else 0):
        out = [(out[i - 1] + out[i] * 2 + out[(i + 1) % n]) / 4 for i in range(n)]
    return out


def sel(c, s, a_lo, a_hi, n):
    sg = lambda q: (q > 0) - (q < 0)
    x = abs(c) ** (2 / n)
    y = sg(s) * abs(s) ** (2 / n) * (a_hi if s > 0 else a_lo)
    return x, y


def guitar_outline(Lb, hl, vl, hw, vw, hu, vu, nl=2.0, nu=2.0, cut=False):
    cl, cu_, vW = vl * Lb, vu * Lb, vw * Lb
    right = []
    for k in range(0, 61):
        a = math.radians(-90 + 170 * k / 60)
        x, y = sel(math.cos(a), math.sin(a), cl, vW - cl, nl)
        if a > 0 and x * hl < hw * 1.08:
            break
        right.append((x * hl, cl + y))
    right.append((hw, vW))
    up = []
    for k in range(0, 61):
        a = math.radians(-80 + 170 * k / 60)
        x, y = sel(math.cos(a), math.sin(a), cu_ - vW, Lb - cu_, nu)
        if a < 0 and x * hu < hw * 1.08:
            continue
        up.append((x * hu, cu_ + y))
    right += up
    if right[-1][0] > 1e-3:
        right.append((0.0, Lb))
    left = [(-x, v) for x, v in reversed(right[1:-1])]
    if cut:                                             # venetian cutaway on the treble side (-x)
        keep = [p for p in left if p[1] < 0.74 * Lb]
        horn = [(-0.20 * hu, 0.985 * Lb), (-0.23 * hu, 0.92 * Lb), (-0.33 * hu, 0.865 * Lb), (-0.52 * hu, 0.84 * Lb),
                (-0.70 * hu, 0.855 * Lb), (-0.84 * hu, 0.89 * Lb), (-0.93 * hu, 0.885 * Lb), (-0.99 * hu, 0.84 * Lb),
                (-1.0 * hu, 0.78 * Lb)]
        right = [p for p in right if not (p[0] == 0 and p[1] == Lb)] + [(0.0, Lb)]
        left = horn + keep
    pts = right + left
    return ccw(resample(catmull(pts, 8), 320))


def mando_outline(Lb, hl, vl):
    cl = vl * Lb
    right = []
    for k in range(0, 41):
        a = math.radians(-90 + 110 * k / 40)
        x, y = sel(math.cos(a), math.sin(a), cl, 0.42 * Lb, 2.1)
        right.append((x * hl, cl + y))
    right += [(0.80 * hl, 0.68 * Lb), (0.55 * hl, 0.83 * Lb), (0.30 * hl, 0.94 * Lb), (0.15 * hl, 0.99 * Lb), (0.0, Lb)]
    left = [(-x, v) for x, v in reversed(right[1:-1])]
    return ccw(resample(catmull(right + left, 8), 280))


def violin_outline(Lb, hl, hw, hu):
    cl = 0.255 * Lb
    right = []
    for k in range(0, 41):
        a = math.radians(-90 + 140 * k / 40)
        x, y = sel(math.cos(a), math.sin(a), cl, 0.17 * Lb, 2.0)
        if a > 0 and x * hl < 0.86 * hl:
            break
        right.append((x * hl, cl + y))
    right += [(0.80 * hl, 0.405 * Lb), (0.78 * hl, 0.41 * Lb), (hw + 3.0, 0.43 * Lb), (hw + 0.6, 0.465 * Lb),
              (hw, 0.50 * Lb), (hw + 0.6, 0.535 * Lb), (hw + 3.0, 0.575 * Lb), (0.97 * hu, 0.595 * Lb),
              (0.99 * hu, 0.60 * Lb)]
    cu_ = 0.675 * Lb
    for k in range(1, 41):
        a = math.radians(-10 + 80 * k / 40)
        x, y = sel(math.cos(a), math.sin(a), 0.075 * Lb, Lb - cu_, 1.2)
        right.append((x * hu, cu_ + y))
    right.append((0.0, Lb))
    left = [(-x, v) for x, v in reversed(right[1:-1])]
    return ccw(resample(catmull(right + left, 8), 360))


# ---------------------------------------------------------------------- body
SMOOTH = 0


def build_body(name, out, depth, tmats, top_offs, back_offs, side_bind, arch=0.0, back_arch=0.0, K=9):
    """Closed body: top (rings from the edge inwards, 'edge' attribute = cm from the edge), ribs, back.
    top_offs / back_offs: [(offset cm, material name), ...] bands from the edge; side_bind: rib band at each edge (cm)
    tmats: dict top / side / back material names."""
    names = []
    def mi(nm):
        if nm not in names:
            names.append(nm)
        return names.index(nm)
    bm = bmesh.new(); edge = bm.verts.layers.float.new("edge")
    n = len(out)

    def plate(offs, sgn, ar, top):
        """Returns (rings of verts, list of (ringA, ringB, mat)), centre vertex."""
        rings, bands = [], []
        rs = [inset(out, d, SMOOTH) for d, _ in offs]
        ctr = sum(rs[-1], Vector((0, 0))) / n
        def yat(p, h):
            return depth(p.y) + h if not top else -h
        for (d, m), pts in zip(offs, rs):
            ring = []
            for p in pts:
                v = bm.verts.new((p.x, yat(p, 0.0), p.y)); v[edge] = d; ring.append(v)
            rings.append((ring, m))
        inner = rs[-1]
        for j in range(1, K):
            s = 1 - j / K
            h = ar * (1 - s * s) ** 1.5
            ring = []
            for p in inner:
                q = ctr + (p - ctr) * s
                v = bm.verts.new((q.x, yat(q, h), q.y)); v[edge] = offs[-1][0] + (1 - s) * (p - ctr).length
                ring.append(v)
            rings.append((ring, offs[-1][1]))
        c = bm.verts.new((ctr.x, yat(ctr, ar), ctr.y)); c[edge] = offs[-1][0] + max((p - ctr).length for p in inner)
        for k in range(len(rings) - 1):
            A, m = rings[k]; B = rings[k + 1][0]
            for i in range(n):
                f = bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i])); f.material_index = mi(m)
        R, m = rings[-1]
        for i in range(n):
            f = bm.faces.new((R[i], R[(i + 1) % n], c)); f.material_index = mi(m)
        return rings[0][0]

    t0 = plate(top_offs, -1, arch, True)
    ntop = len(bm.faces)
    b0 = plate(back_offs, 1, back_arch, False)
    rows = [t0]
    bands = []
    if side_bind:
        rows.append([bm.verts.new((p.x, side_bind[0], p.y)) for p in out]); bands.append(side_bind[1])
        rows.append([bm.verts.new((p.x, depth(p.y) - side_bind[0], p.y)) for p in out]); bands.append(tmats["side"])
        bands.append(side_bind[2] if len(side_bind) > 2 else side_bind[1])
    else:
        bands.append(tmats["side"])
    rows.append(b0)
    for k in range(len(rows) - 1):
        A, B = rows[k], rows[k + 1]
        for i in range(n):
            f = bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i])); f.material_index = mi(bands[k])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    print("BODY", name, "top faces facing back:", sum(bm.faces[i].normal.y > 0 for i in range(ntop)), flush=True)
    o = L.mesh_obj(name, bm)
    for nm in names:
        o.data.materials.append(M[nm])
    for p in o.data.polygons:
        p.use_smooth = True
    try:
        o.data.set_sharp_from_angle(angle=math.radians(32))
    except Exception:
        pass
    L.bevel(o, 0.12, 2, 40)
    return o


def top_y(body, x, v):
    ok, loc, nrm, idx = body.ray_cast(Vector((x, -60.0, v)), Vector((0, 1, 0)))
    return loc.y if ok else 0.0


# -------------------------------------------------------------- pickguards
def pickguard(name, cx, cv, Rg, shape, mat, scale=1.0):
    a0, a1, ctl = {
        "tear": (118, 286, [(0.15, -1.45), (-0.35, -1.85), (-1.0, -1.88), (-1.55, -1.5), (-1.82, -0.8), (-1.78, -0.05),
                            (-1.5, 0.55), (-1.0, 0.92)]),
        "big": (100, 300, [(0.35, -1.55), (-0.1, -2.25), (-1.0, -2.55), (-1.9, -2.2), (-2.35, -1.3), (-2.4, -0.2),
                           (-2.2, 0.75), (-1.6, 1.35), (-0.8, 1.45), (-0.4, 1.25)]),
    }[shape]
    arc = [(math.cos(math.radians(a)), math.sin(math.radians(a))) for a in
           [a0 + (a1 - a0) * k / 40 for k in range(41)]]
    # outer edge: spline from the arc end through the control points back to the arc start
    o_pts = [arc[-1]] + [(x * scale, y * scale) for x, y in ctl] + [arc[0]]
    sm = []
    P = [Vector(p) for p in o_pts]
    P = [P[0]] + P + [P[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for s in range(8):
            t = s / 8; t2 = t * t; t3 = t2 * t
            sm.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                             (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    pts = [(cx + x * Rg, cv + y * Rg) for x, y in arc] + [(cx + p.x * Rg, cv + p.y * Rg) for p in sm[1:]]
    return slab(name, pts, -0.075, -0.004, mat, bev=0.03)


# --------------------------------------------------------------- headstocks
def mirror_outline(right):
    left = [(-x, w) for x, w in reversed(right)]
    pts = [Vector(p) for p in right + left[1:-1]] if right[-1][0] == 0 else [Vector(p) for p in right + left]
    return pts


def headstock(kind, v_nut, y_face, mats_, angle=14.0):
    """Builds the headstock; returns {string index: string end point (instrument coords)}."""
    Hm = Matrix.Translation((0, y_face, v_nut + 0.45)) @ Matrix.Rotation(math.radians(-angle), 4, "X")
    ends = {}
    wood_m, face_m, hw_m, btn_m = (M[m] for m in mats_)
    with L.Frame(Hm):
        if kind == "steel6":
            right = [(2.75, 0), (3.5, 1.3), (4.15, 4.2), (4.3, 16.8), (4.05, 18.6), (3.0, 19.1), (0, 19.1)]
            posts, px, pr, bx, bw = [5.0, 9.2, 13.4], 2.9, 0.3, 6.3, 1.7
            amap = {0: (1, 0), 1: (1, 1), 2: (1, 2), 5: (-1, 0), 4: (-1, 1), 3: (-1, 2)}
        elif kind == "mando8":
            right = [(1.55, 0), (2.25, 1.5), (2.6, 4.0), (2.6, 12.6), (2.3, 14.6), (1.2, 15.2), (0, 15.0)]
            posts, px, pr, bx, bw = [3.0, 5.6, 8.2, 10.8], 1.85, 0.2, 3.9, 0.8
            amap = {0: (1, 0), 1: (1, 1), 2: (1, 2), 3: (1, 3), 7: (-1, 0), 6: (-1, 1), 5: (-1, 2), 4: (-1, 3)}
        elif kind == "bass4":
            right = [(2.35, 0), (3.6, 2.5), (4.15, 6.0), (4.15, 15.2), (3.6, 17.3), (0, 17.5)]
            posts, px, pr, bx, bw = [5.5, 11.5], 2.9, 0.45, 7.4, 2.6
            amap = {0: (1, 0), 1: (1, 1), 3: (-1, 0), 2: (-1, 1)}
        else:   # classical slotted
            right = [(2.65, 0), (3.7, 1.6), (3.9, 4.0), (3.9, 17.6), (3.5, 18.9), (2.2, 19.5), (1.0, 19.1), (0, 18.6)]
        pts = ccw(mirror_outline(right))
        head = slab("head", [(p.x, p.y) for p in pts], 0.0, 1.5, wood_m, bev=0.15)
        slab("head_face", [(p.x, p.y) for p in inset(pts, 0.1)], -0.07, 0.01, face_m, bev=0.04)
        if kind == "classical":
            for sg in (-1, 1):
                c = L.box("slotcut", min(sg * 0.55, sg * 2.35), max(sg * 0.55, sg * 2.35), -1.0, 3.0, 3.6, 16.2)
                mod = head.modifiers.new("slot", "BOOLEAN"); mod.operation = "DIFFERENCE"; mod.object = c
                head.modifiers.move(len(head.modifiers) - 1, 0)
                L.apply_mods(head); bpy.data.objects.remove(c)
                L.bevel(head, 0.12, 2, 35)
            face = bpy.data.objects["head_face"]
            for sg in (-1, 1):
                c = L.box("slotcut2", min(sg * 0.55, sg * 2.35), max(sg * 0.55, sg * 2.35), -1.0, 3.0, 3.6, 16.2)
                mod = face.modifiers.new("slot", "BOOLEAN"); mod.operation = "DIFFERENCE"; mod.object = c
                face.modifiers.move(len(face.modifiers) - 1, 0)
                L.apply_mods(face); bpy.data.objects.remove(c)
            rollers = [5.4, 9.4, 13.4]
            for w in rollers:
                cyl_ax(f"roller{w}", 0.42, (-3.95, 0.75, w), (3.95, 0.75, w), M["bone"], 20)
            for sg in (-1, 1):
                board(f"plate{sg}", 3.2, 16.4, 0.08, 0.08, 0.15, 0.15, 1.35, 1.35, M["brass"], x=sg * 3.98)
                for w in rollers:
                    cyl_ax(f"bshaft{sg}{w}", 0.14, (sg * 4.35, 1.3, w + 1.2), (sg * 4.35, 2.9, w + 1.2), M["brass"])
                    board(f"button{sg}{w}", w + 0.4, w + 2.0, 0.28, 0.28, 2.8, 2.8, 4.5, 4.5, btn_m, bev=0.2,
                          x=sg * 4.35)
            xs = {0: 2.0, 1: 1.45, 2: 0.9, 5: -2.0, 4: -1.45, 3: -0.9}
            ri = {0: 0, 1: 1, 2: 2, 5: 0, 4: 1, 3: 2}
            for i in range(6):
                ends[i] = Hm @ Vector((xs[i], 0.33, rollers[ri[i]]))
        else:
            for sg in (-1, 1):
                for w in posts:
                    x = sg * px
                    cyl_ax(f"bush{sg}{w}", pr + 0.22, (x, 0.0, w), (x, -0.18, w), M["chrome"], 20)
                    cyl_ax(f"post{sg}{w}", pr, (x, 0.0, w), (x, -1.25, w), M["chrome"], 16)
                    hx0, hx1 = sorted((sg * (px - 0.5), sg * (px + 1.3)))
                    L.box(f"house{sg}{w}", hx0, hx1, 1.5, 2.6, w - bw * 0.42, w + bw * 0.42, mat=M[hw_m.name],
                          bev=0.15)
                    cyl_ax(f"shaft{sg}{w}", 0.15, (sg * (px + 1.2), 2.05, w), (sg * (bx - 1.3), 2.05, w), M[hw_m.name])
                    bx0, bx1 = sorted((sg * (bx - 1.4), sg * bx))
                    L.box(f"btn{sg}{w}", bx0, bx1, 1.78, 2.32, w - bw / 2, w + bw / 2, mat=btn_m, bev=0.22, segs=3)
            for i, (sg, k) in amap.items():
                ends[i] = Hm @ Vector((sg * (px - pr), -0.75, posts[k]))
    return ends


# ---------------------------------------------------------------- guitars
def fret_v(v_nut, S, n):
    return v_nut - S * (1 - 2 ** (-n / 12))


GUITARS = {
    "dreadnought": dict(Lb=51.0, hl=19.85, vl=0.29, hw=13.9, vw=0.585, hu=14.6, vu=0.815, depth=(12.4, 10.0),
                        S=64.5, J=14, top="spruce", side="rosewood", guard=("tear", "pg_black", 1.0), R=5.0,
                        fb="ebony", bridge="ebony", pins="bone", bind="bind_white", head="steel6",
                        neck="mahogany", face="ebony", tuner_btn="chrome"),
    "orchestra": dict(Lb=49.2, hl=19.05, vl=0.285, hw=12.05, vw=0.57, hu=14.3, vu=0.80, nu=2.1, depth=(10.5, 8.6),
                      S=64.5, J=14, top="spruce", side="rosewood", guard=("tear", "tortoise", 0.9), R=4.9,
                      fb="ebony", bridge="ebony", pins="bone", bind="bind_white", head="steel6",
                      neck="mahogany", face="ebony", tuner_btn="pearl"),
    "jumbo": dict(Lb=53.3, hl=21.6, vl=0.30, hw=12.6, vw=0.585, hu=15.6, vu=0.81, depth=(12.1, 10.5),
                  S=64.8, J=14, top="spruce_tobacco", side="maple_amber", guard=("big", "tortoise", 1.0), R=5.1,
                  fb="rosewood_fb", bridge="rosewood_fb", pins="bone", bind="bind_cream", head="steel6",
                  neck="maple_amber", face="ebony", tuner_btn="brass"),
    "square_shoulder_dreadnought": dict(Lb=50.5, hl=20.3, vl=0.29, hw=13.6, vw=0.585, hu=15.2, vu=0.80, nu=3.4,
                  depth=(12.4, 10.2), S=62.9, J=14, top="spruce_cherry", side="cherry_sides",
                  guard=("big", "tortoise", 1.05), R=5.0, fb="rosewood_fb", bridge="rosewood_fb", pins="bone",
                  bind="bind_cream", head="steel6", neck="mahogany", face="ebony", tuner_btn="pearl"),
    "auditorium": dict(Lb=50.2, hl=20.3, vl=0.29, hw=12.1, vw=0.575, hu=14.6, vu=0.80, cut=True, depth=(11.7, 9.5),
                       S=64.8, J=14, top="spruce", side="ebony_dark", guard=("tear", "tortoise", 0.9), R=4.9,
                       fb="ebony", bridge="ebony", pins="pin_black", bind="bind_black", head="steel6",
                       neck="mahogany", face="ebony", tuner_btn="chrome"),
    "classical": dict(Lb=48.5, hl=18.6, vl=0.29, hw=12.0, vw=0.58, hu=14.0, vu=0.80, depth=(10.0, 9.4),
                      S=65.0, J=12, top="cedar", side="rosewood", guard=None, R=4.3, fb="ebony", bridge="rosewood",
                      bind="maple_light", head="classical", neck="mahogany", face="rosewood", tuner_btn="pearl",
                      classical=True),
    "acoustic_bass": dict(Lb=53.0, hl=21.0, vl=0.30, hw=13.5, vw=0.585, hu=15.2, vu=0.81, depth=(12.5, 10.5),
                          S=86.4, J=15, top="spruce", side="mahogany", guard=None, R=5.3, fb="ebony",
                          bridge="ebony", pins="pin_black", bind="bind_black", head="bass4", neck="mahogany",
                          face="ebony", tuner_btn="chrome", bass=True),
}


def build_guitar(sp):
    Lb, S, J = sp["Lb"], sp["S"], sp["J"]
    out = guitar_outline(Lb, sp["hl"], sp["vl"], sp["hw"], sp["vw"], sp["hu"], sp["vu"], sp.get("nl", 2.0),
                         sp.get("nu", 2.0), sp.get("cut", False))
    d0, d1 = sp["depth"]
    depth = lambda v: d0 + (d1 - d0) * max(0.0, min(1.0, v / Lb))
    bind = sp["bind"]
    classical, bass = sp.get("classical"), sp.get("bass")
    top_offs = [(0.0, bind), (0.32, "purfl" if not classical else "rosewood"), (0.42, sp["top"])]
    if not classical:
        top_offs = [(0.0, bind), (0.30, "purfl"), (0.38, "bind_white" if bind != "bind_white" else "purfl"),
                    (0.46, "purfl"), (0.54, sp["top"])]
    body = build_body("body", out, depth, {"side": sp["side"]}, top_offs, [(0.0, bind), (0.3, sp["side"])],
                      (0.32, bind))
    v_nut = Lb + S * (1 - 2 ** (-J / 12))
    v_s = v_nut - S
    nfr = 0 if bass else (19 if classical else 20)
    v_end = fret_v(v_nut, S, 19 if classical else 20)
    R = sp["R"]
    ring_out = R + (2.1 if classical else 1.25)
    hole_v = v_end - ring_out - (-0.5 if classical else 0.7)
    # soundhole + rosette
    annulus("hole", 0, hole_v, 0.0, R, M["hole"], -0.006, rows=2)
    if classical:
        for r0, r1, m in ((R + 0.15, R + 0.3, "purfl"), (R + 0.3, R + 0.4, "bind_white"), (R + 0.5, R + 1.8, "mosaic"),
                          (R + 1.9, R + 2.0, "bind_white"), (R + 2.0, R + 2.1, "purfl")):
            annulus(f"ros{r0}", 0, hole_v, r0, r1, M[m], -0.004, rows=1)
    else:
        for r0, r1, m in ((R + 0.35, R + 0.45, "purfl"), (R + 0.45, R + 0.55, "bind_white"), (R + 0.55, R + 0.65, "purfl"),
                          (R + 0.95, R + 1.05, "purfl"), (R + 1.05, R + 1.15, "bind_white"),
                          (R + 1.15, R + 1.25, "purfl")):
            annulus(f"ros{r0}", 0, hole_v, r0, r1, M[m], -0.004, rows=1)
    if sp.get("guard"):
        shp, gm, sc = sp["guard"]
        pickguard("guard", 0, hole_v, ring_out + 0.25, shp, M[gm], sc)
    # neck, heel, fretboard, frets, nut
    fb_t = 0.6
    nut_hw = 2.6 if classical else (2.2 if not bass else 2.25)
    end_hw = 3.0 if classical else (2.8 if not bass else 3.1)
    hwv = lambda v: nut_hw + (end_hw - nut_hw) * (v_nut - v) / (v_nut - v_end)
    board("neck", Lb - 1.0, v_nut + 0.6, hwv(Lb) + 0.05, nut_hw + 0.05, 0.0, 0.0, 2.4, 2.1, M[sp["neck"]],
          bev=0.75, segs=4)
    board("heel", Lb - 1.5, Lb + 4.5, hwv(Lb) + 0.05, hwv(Lb + 4.5) + 0.05, 0.0, 0.0, d1 * 0.92, 2.5,
          M[sp["neck"]], bev=0.6, segs=3)
    board("fretboard", v_end, v_nut, end_hw, nut_hw, -fb_t, -fb_t, 0.0, 0.0, M[sp["fb"]], bev=0.06)
    for k in range(1, nfr + 1):
        v = fret_v(v_nut, S, k)
        board(f"fret{k}", v - 0.1, v + 0.1, hwv(v) - 0.03, hwv(v) - 0.03, -fb_t - 0.1, -fb_t - 0.1, -fb_t, -fb_t,
              M["fret"], bev=0.04)
    if not classical and not bass:
        for k in (3, 5, 7, 9, 12, 15, 17):
            v = (fret_v(v_nut, S, k - 1) + fret_v(v_nut, S, k)) / 2
            for x in ((-0.75, 0.75) if k == 12 else (0.0,)):
                annulus(f"dot{k}{x}", x, v, 0.0, 0.3, M["pearl"], -fb_t - 0.004, n=32, rows=1)
    board("nut", v_nut, v_nut + 0.5, nut_hw, nut_hw, -fb_t - 0.35, -fb_t - 0.35, 0.0, 0.0, M["bone"], bev=0.05)
    # bridge, saddle, pins / tie block
    nst = 4 if bass else 6
    sad_sp = 1.15 if classical else (1.75 if bass else 1.05)
    nut_sp = (2 * nut_hw - 0.6) / (nst - 1)
    xs_s = [((nst - 1) / 2 - i) * sad_sp for i in range(nst)]
    xs_n = [((nst - 1) / 2 - i) * nut_sp for i in range(nst)]
    comp = 0.0 if classical else 0.04
    sad_y = -1.3
    if classical:
        slab("bridge_wings", L.rrect_pts(-9.0, 9.0, v_s - 1.6, v_s + 1.1, 0.7), -0.55, 0.0, M[sp["bridge"]], bev=0.2)
        board("bridge_mid", v_s - 1.6, v_s + 0.9, 4.3, 4.3, -0.9, -0.9, -0.3, -0.3, M[sp["bridge"]], bev=0.15)
        board("tieblock", v_s - 1.6, v_s - 0.7, 4.3, 4.3, -1.12, -1.12, -0.8, -0.8, M[sp["bridge"]], bev=0.12)
        board("tie_inlay", v_s - 1.5, v_s - 0.8, 4.0, 4.0, -1.125, -1.125, -1.1, -1.1, M["mosaic"])
        board("saddle", v_s - 0.15, v_s + 0.15, 3.9, 3.9, sad_y, sad_y, -0.8, -0.8, M["bone"], bev=0.06)
        starts = [(x, -1.15, v_s - 1.15) for x in xs_s]
    else:
        bh = 7.6 if not bass else 8.4
        slab("bridge", L.rrect_pts(-bh, bh, v_s - 2.3, v_s + 0.95, 0.9), -0.9, 0.0, M[sp["bridge"]], bev=0.25, segs=3)
        sx = xs_s[0] + 0.9
        P = [(-sx, -0.85, v_s + comp * sx - 0.16), (sx, -0.85, v_s - comp * sx - 0.16),
             (sx, -0.85, v_s - comp * sx + 0.16), (-sx, -0.85, v_s + comp * sx + 0.16),
             (-sx, sad_y, v_s + comp * sx - 0.16), (sx, sad_y, v_s - comp * sx - 0.16),
             (sx, sad_y, v_s - comp * sx + 0.16), (-sx, sad_y, v_s + comp * sx + 0.16)]
        hexa("saddle", P, M["bone"], bev=0.06)
        pr = 0.3 if bass else 0.26
        for i, x in enumerate(xs_s):
            p = L.cyl(f"pin{i}", pr, 0.32, 0.0, 20, r_top=pr * 0.75, mat=M[sp["pins"]], bev=0.08)
            p.matrix_world = Matrix.Translation((x, -0.88, v_s - 1.3)) @ Matrix.Rotation(math.radians(90), 4, "X")
            if sp["pins"] == "pin_black":
                annulus(f"pindot{i}", x, v_s - 1.3, 0.0, 0.09, M["pearl"], -1.205, n=16, rows=1)
        starts = [(x, -1.15, v_s - 1.3) for x in xs_s]
    # headstock + strings
    ends = headstock(sp["head"], v_nut, -0.42, (sp["neck"], sp["face"], "chrome", sp["tuner_btn"]),
                     angle=12.0 if not classical else 13.0)
    if bass:
        radii, smat = [0.085, 0.07, 0.055, 0.045], ["str_steel"] * 4
    elif classical:
        radii = [0.062, 0.052, 0.045, 0.05, 0.043, 0.038]
        smat = ["str_silver"] * 3 + ["str_nylon"] * 3
    else:
        radii = [0.06, 0.05, 0.042, 0.036, 0.03, 0.028]
        smat = ["str_bronze"] * 4 + ["str_steel"] * 2
    for i in range(nst):
        x = xs_s[i]
        pts = [starts[i], (x, sad_y - radii[i], v_s - comp * x), (xs_n[i], -fb_t - 0.35 - radii[i], v_nut + 0.25),
               tuple(ends[i])]
        tube(f"string{i}", pts, radii[i], M[smat[i]])
    return body


# ---------------------------------------------------------------- mandolin
def build_mandolin():
    Lb, hl, S, J = 33.5, 12.7, 35.3, 12
    out = mando_outline(Lb, hl, 0.36)
    depth = lambda v: 4.6
    body = build_body("body", out, depth, {"side": "mando_sides"},
                      [(0.0, "bind_cream"), (0.28, "purfl"), (0.36, "mando_top")],
                      [(0.0, "bind_cream"), (0.28, "mando_sides")], (0.3, "bind_cream"), arch=1.6, back_arch=0.9, K=10)
    bpy.context.view_layer.update()
    v_nut = Lb + S * (1 - 2 ** (-J / 12)); v_s = v_nut - S
    v_end = fret_v(v_nut, S, 20)
    hole_v = v_end - 4.0 * 1.0 - 0.9
    ny = -1.45                                              # neck front plane (the top is arched)
    fb_t = 0.5
    rx = 2.9
    h = wrap(annulus("hole", 0, hole_v, 0.0, rx, M["hole"], -8, ell=1.38, rows=3), body, 0.01)
    for r0, r1, m in ((rx + 0.1, rx + 0.25, "bind_cream"), (rx + 0.25, rx + 0.32, "purfl"),
                      (rx + 0.45, rx + 0.52, "bind_cream")):
        wrap(annulus(f"ros{r0}", 0, hole_v, r0, r1, M[m], -8, ell=1.38, rows=1), body,
             0.012)
    nut_hw, end_hw = 1.5, 2.0
    hwv = lambda v: nut_hw + (end_hw - nut_hw) * (v_nut - v) / (v_nut - v_end)
    board("neck", Lb - 1.5, v_nut + 0.5, hwv(Lb) + 0.05, nut_hw + 0.05, ny, ny, ny + 2.0, ny + 1.8, M["mando_sides"],
          bev=0.6, segs=4)
    board("heel", Lb - 2.5, Lb + 3.0, hwv(Lb), hwv(Lb + 3), ny, ny, 4.2, 1.0, M["mando_sides"], bev=0.5, segs=3)
    board("fretboard", v_end, v_nut, end_hw, nut_hw, ny - fb_t, ny - fb_t, ny, ny, M["rosewood_fb"], bev=0.05)
    for k in range(1, 21):
        v = fret_v(v_nut, S, k)
        board(f"fret{k}", v - 0.07, v + 0.07, hwv(v) - 0.02, hwv(v) - 0.02, ny - fb_t - 0.08, ny - fb_t - 0.08,
              ny - fb_t, ny - fb_t, M["fret"], bev=0.03)
    for k in (5, 7, 10, 12, 15):
        v = (fret_v(v_nut, S, k - 1) + fret_v(v_nut, S, k)) / 2
        annulus(f"dot{k}", 0, v, 0.0, 0.2, M["pearl"], ny - fb_t - 0.004, n=24, rows=1)
    board("nut", v_nut, v_nut + 0.4, nut_hw, nut_hw, ny - fb_t - 0.3, ny - fb_t - 0.3, ny, ny, M["bone"], bev=0.04)
    # floating bridge
    ty = top_y(body, 0, v_s)
    sy = ny - fb_t - 0.65
    board("bridge_base", v_s - 0.9, v_s + 0.9, 3.4, 3.4, ty - 0.4, ty - 0.4, ty + 0.1, ty + 0.1, M["ebony"], bev=0.12)
    board("bridge_top", v_s - 0.3, v_s + 0.3, 2.8, 2.8, sy, sy, ty - 0.4, ty - 0.4, M["ebony"], bev=0.1)
    for sg in (-1, 1):
        cyl_ax(f"wheel{sg}", 0.45, (sg * 2.0, ty - 0.4, v_s), (sg * 2.0, ty - 0.75, v_s), M["bone"], 20, bev=0.05)
    # tailpiece
    t0, t1 = top_y(body, 0, 0.6), top_y(body, 0, 7.5)
    board("tailpiece", 0.2, 7.0, 1.15, 1.6, t0 - 0.55, t1 - 0.75, t0 + 0.05, t1 - 0.5, M["nickel"], bev=0.12)
    ends = headstock("mando8", v_nut, ny - 0.25, ("mando_sides", "ebony", "chrome", "bone"), angle=14.0)
    xs_b, xs_n = [], []
    for p in range(4):
        for o in (-1, 1):
            xs_b.append((1.5 - p) * 1.0 + o * 0.17)
            xs_n.append((1.5 - p) * 0.72 + o * 0.13)
    order = sorted(range(8), key=lambda i: -xs_b[i])
    rad = [0.04, 0.04, 0.034, 0.034, 0.028, 0.028, 0.024, 0.024]
    for k, i in enumerate(order):
        m = M["str_bronze"] if k < 4 else M["str_steel"]
        tube(f"string{k}", [(xs_b[i] * 0.8, t1 - 0.8, 7.3), (xs_b[i], sy - rad[k], v_s),
                            (xs_n[i], ny - fb_t - 0.3 - rad[k], v_nut + 0.2), tuple(ends[k])], rad[k], m)
    return body


# -------------------------------------------------------------- double bass
def build_double_bass():
    global SMOOTH
    SMOOTH = 6
    Lb, hl, hw, hu = 111.0, 33.0, 18.5, 25.0
    out = violin_outline(Lb, hl, hw, hu)
    depth = lambda v: 20.0 - 2.5 * max(0.0, (v - 70) / 41)
    body = build_body("body", out, depth, {"side": "bass_sides"},
                      [(0.0, "bass_top"), (0.7, "purfl"), (0.85, "bass_top"), (1.0, "purfl"), (1.15, "bass_top")],
                      [(0.0, "bass_sides")], None, arch=2.8, back_arch=0.0, K=12)
    bpy.context.view_layer.update()
    S = 106.0
    v_nut = Lb + 0.4 * S; v_b = v_nut - S
    # f-holes (decals laid on the arched top)
    for sg in (-1, 1):
        n = 28
        cl = []
        for k in range(n + 1):
            t = k / n
            x = sg * (14.8 - 4.6 * t + 1.1 * math.sin(t * math.pi * 2))
            v = v_b - 13.5 + 28.0 * t
            cl.append((x, v))
        wd = [0.6 + 1.0 * math.sin(math.pi * t / 1.0) ** 0.7 for t in [k / n for k in range(n + 1)]]
        wrap(ribbon(f"fhole{sg}", cl, wd, M["hole"], -12), body, 0.012)
        for (x, v), r in ((cl[0], 1.5), (cl[-1], 1.25)):
            wrap(annulus(f"feye{sg}{v}", x, v, 0.0, r, M["hole"], -12, n=24, rows=2), body, 0.012)
        wrap(ribbon(f"fnotch{sg}", [(cl[n // 2][0] - 0.9, v_b), (cl[n // 2][0] + 0.9, v_b)], [0.25, 0.25], M["hole"],
                    -12), body, 0.012)
    # fingerboard: raised and tilted over the top
    v_fe = v_nut - 87.0
    y_ft = lambda v: -14.0 + (v - v_fe) * (12.5 / 87.0)
    fb_hw = lambda v: 2.3 + (5.2 - 2.3) * (v_nut - v) / 87.0
    board("fingerboard", v_fe, v_nut, fb_hw(v_fe), 2.3, y_ft(v_fe), y_ft(v_nut), y_ft(v_fe) + 1.3, y_ft(v_nut) + 1.2,
          M["ebony"], bev=0.12)
    board("neck", Lb - 7.0, v_nut + 0.6, 3.4, 2.4, y_ft(Lb - 7) + 1.25, y_ft(v_nut) + 1.15, 4.0, 3.6,
          M["bass_sides"], bev=1.1, segs=4)
    board("neckfoot", Lb - 10.0, Lb - 1.0, 3.6, 3.4, y_ft(Lb - 10) + 1.3, y_ft(Lb - 1) + 1.3, 17.5, 16.5,
          M["bass_sides"], bev=1.6, segs=4)
    board("nut", v_nut, v_nut + 0.6, 2.3, 2.3, y_ft(v_nut) - 0.4, y_ft(v_nut) - 0.4, y_ft(v_nut) + 0.5,
          y_ft(v_nut) + 0.5, M["ebony"], bev=0.08)
    # bridge (maple, two legs)
    yf = min(top_y(body, -6.0, v_b), top_y(body, 6.0, v_b))
    bt = -16.5 - 2.8
    P = [(-7.6, yf + 0.3, v_b - 1.2), (7.6, yf + 0.3, v_b - 1.2), (7.6, yf + 0.3, v_b + 1.2), (-7.6, yf + 0.3, v_b + 1.2),
         (-5.4, bt, v_b - 0.35), (5.4, bt, v_b - 0.35), (5.4, bt, v_b + 0.35), (-5.4, bt, v_b + 0.35)]
    bridge = hexa("bridge", P, M["maple_light"])
    cuts = [L.box("bcut_legs", -4.2, 4.2, yf - 5.0, yf + 1.0, v_b - 3, v_b + 3),
            L.box("bcut_heart", -1.6, 1.6, yf - 10.5, yf - 7.5, v_b - 3, v_b + 3)]
    for c in cuts:
        mod = bridge.modifiers.new("cut", "BOOLEAN"); mod.operation = "DIFFERENCE"; mod.object = c
        L.apply_mods(bridge); bpy.data.objects.remove(c)
    L.bevel(bridge, 0.15, 2, 35); L.smooth(bridge)
    # tailpiece + endpin
    tt0, tt1 = top_y(body, 0, 12), top_y(body, 0, 38)
    board("tailpiece", 12.0, 38.0, 2.6, 5.6, tt0 - 3.2, tt1 - 6.6, tt0 - 2.2, tt1 - 5.4, M["ebony"], bev=0.3)
    tube("tailgut", [(0, tt0 - 2.7, 12.2), (0, -1.6, 1.0), (0, 1.0, -1.2), (0, 6.0, -1.6)], 0.3, M["purfl"])
    cyl_ax("endcollar", 1.4, (0, 9.5, 0.4), (0, 9.5, -2.2), M["ebony"], 32, bev=0.2)
    cyl_ax("endpin", 0.5, (0, 9.5, -2.2), (0, 9.5, -24.0), M["chrome"], 20)
    # pegbox + scroll + machines
    Hm = Matrix.Translation((0, y_ft(v_nut) + 0.4, v_nut + 0.6)) @ Matrix.Rotation(math.radians(-18), 4, "X")
    pegs = [4.0, 8.5, 13.0, 17.5]
    with L.Frame(Hm):
        pb = board("pegbox", 0.0, 21.0, 2.5, 2.3, -0.6, -0.6, 5.0, 4.6, M["bass_sides"], bev=0.5)
        c = L.box("pbcut", -1.6, 1.6, -2.0, 3.6, 1.5, 19.5)
        mod = pb.modifiers.new("cut", "BOOLEAN"); mod.operation = "DIFFERENCE"; mod.object = c
        pb.modifiers.move(len(pb.modifiers) - 1, 0)
        L.apply_mods(pb); bpy.data.objects.remove(c)
        cyl_ax("scroll", 4.4, (-2.6, 2.4, 24.0), (2.6, 2.4, 24.0), M["bass_sides"], 48, bev=0.6)
        cyl_ax("scroll_eye", 2.6, (-2.9, 2.0, 24.6), (2.9, 2.0, 24.6), M["bass_sides"], 40, bev=0.4)
        cyl_ax("scroll_eye2", 1.2, (-3.1, 1.8, 25.0), (3.1, 1.8, 25.0), M["bass_sides"], 32, bev=0.2)
        for sg in (-1, 1):
            board(f"mplate{sg}", 2.0, 19.5, 0.08, 0.08, 0.0, 0.0, 3.6, 3.6, M["brass"], x=sg * 2.45)
            for k, w in enumerate(pegs):
                if (k % 2 == 0) != (sg > 0):
                    continue
                cyl_ax(f"mshaft{sg}{w}", 0.32, (sg * 2.5, 2.4, w), (sg * 5.2, 2.4, w), M["brass"], 16)
                cyl_ax(f"mgear{sg}{w}", 1.1, (sg * 2.5, 2.4, w + 1.6), (sg * 3.0, 2.4, w + 1.6), M["brass"], 24)
                bx0, bx1 = sorted((sg * 5.0, sg * 5.8))
                L.box(f"mkey{sg}{w}", bx0, bx1, 1.0, 3.8, w - 1.3, w + 1.3, mat=M["ebony"], bev=0.35, segs=3)
        ends = {i: Hm @ Vector(((1.5 - i) * 1.1 * 0.5, 2.6, pegs[i])) for i in range(4)}
    xs_b = [(1.5 - i) * 2.9 for i in range(4)]
    xs_n = [(1.5 - i) * 1.25 for i in range(4)]
    rad = [0.14, 0.12, 0.10, 0.085]
    for i in range(4):
        yb = bt + 0.25 * (abs(xs_b[i]) / 4.3) ** 2
        tube(f"string{i}", [(xs_b[i] * 0.85, tt1 - 6.7, 37.0), (xs_b[i], yb - rad[i], v_b),
                            (xs_n[i], y_ft(v_nut) - 0.4 - rad[i], v_nut + 0.3), tuple(ends[i])], rad[i],
             M["str_steel"])
    return body


BODIES = list(GUITARS) + ["mandolin", "double_bass"]


# -------------------------------------------------------------------- render
def render_views(pid, out_dir, samples):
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
    L.setup_render((1000, 1000), samples)
    s.render.threads = THREADS
    dirv = Vector((-0.55, -0.78, 0.30)).normalized()
    d = radius / math.tan(fov / 2) * 1.05
    s.camera = L.camera("cam_hero", tuple(tgt + dirv * d), tuple(tgt), lens=lens)
    L._render(os.path.join(out_dir, f"{pid}_hero.png"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, f"{pid}.blend"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out_root = os.path.abspath(argv[0] if argv else "out_aco")
    samples = int(argv[1]) if len(argv) > 1 else 32
    ids = argv[2].split(",") if len(argv) > 2 and argv[2] != "all" else BODIES
    lean = float(os.environ.get("ACO_LEAN", "10"))
    for pid in ids:
        L.reset(); L.common(); mats()
        with L.Frame(Matrix.Rotation(math.radians(-lean), 4, "X")):
            if pid == "mandolin":
                build_mandolin()
            elif pid == "double_bass":
                build_double_bass()
            else:
                build_guitar(GUITARS[pid])
        bpy.context.view_layer.update()
        render_views(pid, os.path.join(out_root, pid), samples)


main()
