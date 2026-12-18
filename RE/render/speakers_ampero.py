"""Hompero Studio: Celestion speaker pictures for the factory speaker IRs (category 7), in the same studio look as the
cabs (pedal_lib lighting / render from the Pocket Master pipeline PMR, imported, never modified). No logos or text.

    blender -b --factory-startup -t 3 -P speakers_ampero.py -- <out_root> [samples] [keys|all] [views]
    (views default: hero = rear 3/4, shows the magnet cover colour; "front" = cone side)

A 12-inch speaker: pressed-steel frame (flange ring + 4 basket struts + rear plate), paper cone with a roll surround,
dust cap, gasket ring, magnet (ceramic with a plastic cover cup, or an alnico "can"), a round back label, terminals.
Coordinates in cm; built along +z (front = +z) and turned so the front faces -y like the cabs.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Vector

PMR = os.environ.get("PMR") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..",
    "PocketMaster", "RE", "cfw", "design", "img", "pedal_render"))
sys.dont_write_bytecode = True
sys.path.insert(0, PMR)
import pedal_lib as L
from pedal_lib import M

THREADS = int(os.environ.get("CAB_THREADS", "3"))

# key: magnet kind, cover colour, label colour. Frame / cone the same on all (grey frame, dark paper cone).
SPEAKERS = {
    "alnico_blue":      dict(magnet="alnico", cover=(0.03, 0.16, 0.62), label=(0.80, 0.80, 0.78)),
    "g12h_creamback":   dict(magnet="ceramic_h", cover=(0.80, 0.72, 0.52), label=(0.85, 0.82, 0.70)),
    "g12m_creamback":   dict(magnet="ceramic_m", cover=(0.80, 0.72, 0.52), label=(0.85, 0.82, 0.70)),
    "g12h_anniversary": dict(magnet="ceramic_h", cover=(0.03, 0.03, 0.03), label=(0.80, 0.72, 0.50)),
    "greenback":        dict(magnet="ceramic_m", cover=(0.05, 0.30, 0.10), label=(0.85, 0.82, 0.70)),
    "vintage30":        dict(magnet="ceramic_h", cover=(0.03, 0.03, 0.03), label=(0.80, 0.72, 0.50)),
    "g12_65":           dict(magnet="ceramic_h", cover=(0.03, 0.03, 0.03), label=(0.70, 0.70, 0.70)),
}


def mats(sp):
    L.principled("frame", (0.30, 0.31, 0.32), rough=0.45, metal=0.7, bump_scale=6, bump_str=0.25)   # hammer grey
    L.principled("cone", (0.075, 0.068, 0.06), rough=0.9, bump_scale=40, bump_str=0.15)
    L.principled("dustcap", (0.025, 0.024, 0.023), rough=0.8)
    L.principled("gasket", (0.02, 0.02, 0.02), rough=0.8)
    L.principled("plate", (0.12, 0.12, 0.13), rough=0.35, metal=0.9)
    L.principled("cover", sp["cover"], rough=0.3, coat=0.4, metal=0.3 if sp["magnet"] == "alnico" else 0.0)
    L.principled("label", sp["label"], rough=0.5)
    L.principled("brass", (0.75, 0.55, 0.25), rough=0.3, metal=1.0)


def ring(name, r0, r1, z0, z1, mat, segs=96):
    """Flat annulus r0..r1 (thickness z0..z1)."""
    bm = bmesh.new()
    outer = bmesh.ops.create_circle(bm, cap_ends=False, segments=segs, radius=r1)["verts"]
    inner = bmesh.ops.create_circle(bm, cap_ends=False, segments=segs, radius=r0)["verts"]
    for i in range(segs):
        bm.faces.new((outer[i], outer[(i + 1) % segs], inner[(i + 1) % segs], inner[i]))
    for v in bm.verts:
        v.co.z = z1
    geom = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))["geom"]
    bmesh.ops.translate(bm, verts=[g for g in geom if isinstance(g, bmesh.types.BMVert)], vec=(0, 0, z0 - z1))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return L.smooth(L.mat_assign(L.mesh_obj(name, bm), mat))


def lathe(name, prof, mat, segs=96):
    """Surface of revolution of a (r, z) polyline (open, no caps)."""
    bm = bmesh.new()
    rows = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        rows.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in prof])
    for i in range(segs):
        a, b = rows[i], rows[(i + 1) % segs]
        for j in range(len(prof) - 1):
            bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return L.smooth(L.mat_assign(L.mesh_obj(name, bm), mat))


def strut(name, p0, p1, w, mat):
    """A flat basket strut from p0 to p1 (width w, 0.35 thick)."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0; ln = d.length
    o = L.box(name, -w / 2, w / 2, -0.18, 0.18, 0, ln, mat=mat, bev=0.12)
    z = d.normalized()
    x = Vector((p0.x, p0.y, 0)).normalized().cross(Vector((0, 0, 1))) if (p0.x or p0.y) else Vector((1, 0, 0))
    y = z.cross(x).normalized(); x = y.cross(z).normalized()
    m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = p0
    o.matrix_world = m
    return o


def build(sp):
    R = 15.4                                                     # 12-inch frame outer radius (~30.8 cm)
    objs = []
    objs.append(ring("flange", 13.4, R, -0.5, 0.0, M["frame"]))
    objs.append(ring("gasket", 13.6, 15.0, 0.0, 0.35, M["gasket"]))
    for i in range(4):                                           # mounting holes as dark dots on the flange
        a = math.radians(45 + 90 * i)
        objs.append(L.cyl(f"hole{i}", 0.45, 0.06, 0.0, 24, mat=M["inner"], loc=(14.45 * math.cos(a), 14.45 * math.sin(a))))
    # surround roll + cone + dust cap
    roll = [(12.8 + 0.7 * math.cos(t), -0.2 + 0.6 * math.sin(t))
                              for t in [math.pi * k / 10 for k in range(0, 11)]]
    objs.append(lathe("roll", sorted(roll, key=lambda p: -p[0]), M["cone"]))
    objs.append(lathe("cone", [(12.0, -0.25), (9.0, -2.2), (6.0, -4.6), (4.2, -6.2), (2.6, -7.6)], M["cone"]))
    cap = [(4.25 * math.cos(t), -6.15 + 1.3 * math.sin(t)) for t in [math.pi / 2 * k / 8 for k in range(0, 9)]]
    objs.append(lathe("dustcap", cap, M["dustcap"]))
    # basket: 4 struts from the flange back to the rear plate
    zb = -10.0
    for i in range(4):
        a = math.radians(45 + 90 * i)
        c, s = math.cos(a), math.sin(a)
        objs.append(strut(f"strut{i}", (13.6 * c, 13.6 * s, -0.4), (6.0 * c, 6.0 * s, zb), 2.6, M["frame"]))
    objs.append(ring("basket_ring", 12.6, 13.6, -1.6, -0.4, M["frame"]))
    objs.append(L.cyl("rear_plate", 6.4, 0.6, zb - 0.6, 64, mat=M["plate"], bev=0.15))
    # magnet
    kind = sp["magnet"]
    if kind == "alnico":                                         # tall painted can
        objs.append(L.cyl("magnet", 4.6, 6.2, zb - 6.8, 64, mat=M["cover"], bev=0.9))
        zl = zb - 6.8
        lr = 2.8
    else:                                                        # ceramic ring under a plastic cover cup
        r = 7.2 if kind == "ceramic_h" else 6.4
        h = 4.6 if kind == "ceramic_h" else 3.8
        objs.append(L.cyl("magnet", r, h, zb - 0.6 - h, 64, r_top=r, mat=M["cover"], bev=1.2))
        zl = zb - 0.6 - h
        lr = r * 0.62
    objs.append(L.cyl("label", lr, 0.05, zl - 0.05, 64, mat=M["label"]))
    # terminals on a strut
    a = math.radians(45)
    for k, dx in enumerate((-0.8, 0.8)):
        objs.append(L.box(f"term{k}", 10.0 * math.cos(a) + dx - 0.3, 10.0 * math.cos(a) + dx + 0.3,
                          10.0 * math.sin(a) - 0.25, 10.0 * math.sin(a) + 0.25, -4.2, -3.2, mat=M["brass"]))
    # turn: front (+z) towards -y, standing on the frame edge
    rot = Matrix.Rotation(math.radians(90), 4, "X")
    lift = Matrix.Translation((0, 0, R))
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            o.matrix_world = lift @ rot @ o.matrix_world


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
    tgt = Vector((ctr.x, ctr.y, ctr.z))
    dirs = {"front": (-0.25, -1.0, 0.15), "hero": (-0.85, 0.48, 0.30)}
    for v in views:
        L.setup_render((1000, 1000), samples)
        s.render.threads = THREADS
        dirv = Vector(dirs[v]).normalized()
        d = radius / math.tan(fov / 2) * 0.95
        s.camera = L.camera(f"cam_{v}", tuple(tgt + dirv * d), tuple(tgt), lens=lens)
        L._render(os.path.join(out_dir, f"{pid}_{v}.png"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, f"{pid}.blend"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out_root = os.path.abspath(argv[0] if argv else "out_speaker")
    samples = int(argv[1]) if len(argv) > 1 else 32
    ids = argv[2].split(",") if len(argv) > 2 and argv[2] != "all" else list(SPEAKERS)
    views = tuple(argv[3].split(",")) if len(argv) > 3 else ("hero",)
    os.makedirs(out_root, exist_ok=True)
    with open(os.path.join(out_root, "list.json"), "w", encoding="utf-8") as f:
        json.dump(list(SPEAKERS), f)
    for pid in ids:
        L.reset(); L.common(); mats(SPEAKERS[pid])
        build(SPEAKERS[pid])
        bpy.context.view_layer.update()
        render_views(pid, os.path.join(out_root, pid), samples, views)


main()
