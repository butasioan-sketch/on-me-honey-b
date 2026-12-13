"""Grobe SKU-Modelle veredeln: Form, Maße, Knoten und UVs bleiben, die Kanten werden echt.

blender -b --python blender/lib/veredeln.py -- <ein.glb> <aus.glb>

Messung 13.12.2026: 68 von 121 Modellen < 5000 Dreiecke, messerscharfe Kanten und facettierte
Flächen – das Auge liest „Spielzeug“ statt „Produktfoto“. Echte Rohlinge haben gerundete,
glänzende Kanten. Je Mesh:
  1. Doppelte Ecken zusammenführen (sonst fasen offene Kanten nicht)
  2. Fase über Winkelgrenze, Breite aus der Dicke des Teils, 4 Segmente, Überlappung begrenzt
  3. Weiche Schattierung nach Winkel + gewichtete Normalen (flache Flächen bleiben plan,
     Rundungen glatt)
Ausgabe ohne Draco (Shop lädt beides), Modifikatoren angewendet.
"""
import math
import sys

import bpy
import bmesh
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
ein, aus = argv[0], argv[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ein)

meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
alle = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
gesamt = max((max(p[i] for p in alle) - min(p[i] for p in alle)) for i in range(3))

for o in meshes:
    me = o.data
    # Mehrfach benutzte Meshdaten nicht doppelt bearbeiten
    if me.users > 1:
        o.data = me = me.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    vorher = len(bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=gesamt * 1e-5)
    bm.to_mesh(me)
    bm.free()

    # Dicke des Teils in Weltmaßen (kleinste Ausdehnung)
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    ausd = sorted(max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3))
    dicke, groesse = ausd[0], ausd[2]
    if groesse <= 0:
        continue
    # Fase: ein Viertel der Dicke, höchstens 1,5 % der Teilgröße; in Objektmaß umrechnen
    skala = max(o.matrix_world.to_scale())
    breite = min(dicke * 0.25, groesse * 0.015) / max(skala, 1e-9)

    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)

    if breite > 0:
        b = o.modifiers.new("Fase", "BEVEL")
        b.width = breite
        b.segments = 4
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(35)
        b.use_clamp_overlap = True
        b.profile = 0.5
        b.miter_outer = "MITER_ARC"
    # weiche Schattierung nach Winkel (Blender 4.1+: Operator; älter: auto_smooth am Mesh)
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    except Exception:
        bpy.ops.object.shade_smooth()
        if hasattr(me, "use_auto_smooth"):
            me.use_auto_smooth = True
            me.auto_smooth_angle = math.radians(35)
    w = o.modifiers.new("Normalen", "WEIGHTED_NORMAL")
    w.keep_sharp = True
    w.weight = 50
    # Modifikatoren anwenden (Reihenfolge: Fase, dann Normalen)
    for name in [m.name for m in o.modifiers]:
        try:
            bpy.ops.object.modifier_apply(modifier=name)
        except Exception as e:
            print("Modifikator nicht angewendet:", o.name, name, e)
    print(f"{o.name}: Flächen {vorher} -> {len(o.data.polygons)}, Fase {breite * skala * 1000:.2f} mm")

kw = dict(
    filepath=aus,
    export_format="GLB",
    export_apply=True,
    export_normals=True,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
    export_yup=True,
)
props = bpy.ops.export_scene.gltf.get_rna_type().properties
if "export_draco_mesh_compression_enable" in props:
    kw["export_draco_mesh_compression_enable"] = False
bpy.ops.export_scene.gltf(**kw)
print("OK", aus)
