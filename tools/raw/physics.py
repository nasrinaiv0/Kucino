"""Drops loose pieces of food and lets them come to rest, with Blender's rigid bodies.

Our Y points up and Blender's Z does, so places are turned on the way in and out.
"""

import bpy
import numpy as np
from mathutils import Matrix
from studio import TAU

TURN = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float)
FRAMES = 260
# The inner wall of the vessels in kitchen.py, as (radius, height) from rim to middle.
BOWL = [(1.3, 1.6), (1.04, 0.7), (0.95, 0.49), (0.91, 0.39), (0.865, 0.323), (0.781, 0.243)]
BOWL += [(0.65, 0.166), (0.467, 0.116), (0.29, 0.104), (0.0, 0.102)]


def _solid(scene, name, points, faces, shape, *, active):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], faces)
    mesh.update()
    body = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(body)
    scene.rigidbody_world.collection.objects.link(body)
    rigid = body.rigid_body
    rigid.type = "ACTIVE" if active else "PASSIVE"
    rigid.collision_shape = shape
    rigid.use_margin = True
    rigid.collision_margin = 0.003
    rigid.friction = 0.62
    rigid.restitution = 0.0
    if active:
        # Food is heavy for its size and never skids or rings like a hard toy.
        rigid.mass = max(1e-3, float(np.prod(np.ptp(points, axis=0))) * 100)
        rigid.linear_damping, rigid.angular_damping = 0.35, 0.55
    return body


def _wall(rows, sides=48):
    """An open surface of revolution, as points and quads."""
    angle = np.arange(sides) * TAU / sides
    rows = np.asarray(rows, dtype=float)
    points = [(r * np.cos(a), r * np.sin(a), z) for r, z in rows for a in angle]
    faces = [
        (i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j)
        for i in range(len(rows) - 1)
        for j in range(sides)
    ]
    return np.array(points), faces


def settle(bodies, *, bowl=None, pen=None, gap=0.02):
    """Moves each body, a list of surfaces that stay together, to where it lands.

    `bowl` catches them in a vessel. It is the height of a false floor, so a deep bowl of
    beans needs no more than the layers that show. `pen` keeps a heap together with an upright ring
    of that radius, which lifts away before they come to rest.
    """
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, FRAMES
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.collection = bpy.data.collections.new("bodies")
    world.substeps_per_frame, world.solver_iterations = 10, 20
    world.point_cache.frame_start, world.point_cache.frame_end = 1, FRAMES
    if bowl is not None:
        wall = [(r, max(z, bowl)) for r, z in BOWL]
        _solid(scene, "bowl", *_wall(wall), "MESH", active=False)
    else:
        slab = np.array([(x, y, z) for x in (-6, 6) for y in (-6, 6) for z in (-2, 0)], dtype=float)
        sides = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        _solid(scene, "table", slab, sides, "CONVEX_HULL", active=False)
    if pen:
        ring = _solid(scene, "pen", *_wall([(pen, 9), (pen, 0.004)]), "MESH", active=False)
        ring.rigid_body.kinematic = True
        for frame, height in ((1, 0), (FRAMES // 3, 0), (FRAMES // 2, 9)):
            ring.location.z = height
            ring.keyframe_insert("location", frame=frame)

    # Start in the authored layout, each piece clear of every one below it.
    clouds = [np.concatenate([part.points for part in body]) @ TURN.T for body in bodies]
    order = sorted(range(len(bodies)), key=lambda i: clouds[i][:, 2].min())
    placed, live = [], []
    for i in order:
        cloud = clouds[i]
        low, high = cloud.min(0), cloud.max(0)
        home = middle = (low + high) / 2
        reach = np.linalg.norm((high - low)[:2]) / 2
        edge = 0.9 if bowl is not None else pen
        away = np.linalg.norm(middle[:2])
        if edge and away + reach > edge:
            inward = middle * [1, 1, 0] * (1 - max(0.02, edge - reach) / away)
            cloud = clouds[i] = cloud - inward
            low, high, middle = low - inward, high - inward, middle - inward
        under = [top for xy, r, top in placed if np.linalg.norm(xy - middle[:2]) < r + reach]
        lift = max([*under, 0.62 if bowl is not None else 0.0]) + gap - low[2]
        placed.append((middle[:2], reach, high[2] + lift))
        starts = np.cumsum([0, *[len(part.points) for part in bodies[i][:-1]]])
        faces = [f for part, first in zip(bodies[i], starts, strict=True) for f in (part.faces + first).tolist()]
        body = _solid(scene, f"piece{i}", cloud - middle, faces, "CONVEX_HULL", active=True)
        body.matrix_world = Matrix.Translation(middle + [0, 0, lift])
        live.append((i, body, home))
    for frame in range(1, FRAMES + 1):
        scene.frame_set(frame)
    for i, body, home in live:
        pose = np.array(body.matrix_world)
        if pose[2, 3] < 0:
            raise ValueError("A piece fell through the table")
        for part in bodies[i]:
            part.rest = part.points.copy()
            moved = (part.points @ TURN.T - home) @ pose[:3, :3].T + pose[:3, 3]
            part.points = moved @ TURN
