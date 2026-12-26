"""A short way to write Blender geometry node fields as ordinary sums."""

import bpy


class Field:
    """One value per point, a number or a vector, computed by Blender's nodes."""

    def __init__(self, tree, socket):
        self.tree, self.socket = tree, socket

    def node(self, kind, *inputs, out=0, **settings):
        node = self.tree.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        for key, value in inputs:
            if value is None:
                continue
            if isinstance(value, Field):
                self.tree.links.new(value.socket, node.inputs[key])
            else:
                node.inputs[key].default_value = value
        return Field(self.tree, node.outputs[out])

    def _math(self, operation, *values, clamp=False):
        return self.node("ShaderNodeMath", *enumerate((self, *values)), operation=operation, use_clamp=clamp)

    def __add__(self, other):
        return self._math("ADD", other)

    def __sub__(self, other):
        return self._math("SUBTRACT", other)

    def __mul__(self, other):
        return self._math("MULTIPLY", other)

    def __pow__(self, other):
        return self._math("POWER", other)

    __radd__, __rmul__ = __add__, __mul__

    def __rsub__(self, other):
        return self * -1 + other

    def abs(self):
        return self._math("ABSOLUTE")

    def sin(self):
        return self._math("SINE")

    def most(self, other):
        return self._math("MAXIMUM", other)

    def least(self, other):
        return self._math("MINIMUM", other)

    def step(self, low, high):
        """0 below `low`, 1 above `high`, with a smooth ramp between."""
        return self.node(
            "ShaderNodeMapRange",
            ("Value", self),
            ("From Min", low),
            ("From Max", high),
            interpolation_type="SMOOTHSTEP",
        )

    def mix(self, low, high):
        """Blends two linear colours, or fields of them, by this share."""
        # The colour sockets come after the ones for numbers and vectors.
        return self.node(
            "ShaderNodeMix", (0, self), (6, low), (7, high), out=2, data_type="RGBA", clamp_factor=True
        )

    # Vectors only.
    def scale(self, x, y, z):
        return self.node("ShaderNodeVectorMath", (0, self), (1, (x, y, z)), operation="MULTIPLY")

    def shift(self, other):
        return self.node("ShaderNodeVectorMath", (0, self), (1, other), operation="ADD")

    def times(self, share):
        return self.node("ShaderNodeVectorMath", (0, self), ("Scale", share), operation="SCALE")

    def tint(self, other):
        """Multiplies two colours."""
        return self.node("ShaderNodeVectorMath", (0, self), (1, other), operation="MULTIPLY")

    def split(self):
        node = self.node("ShaderNodeSeparateXYZ", (0, self)).socket.node
        return tuple(Field(self.tree, output) for output in node.outputs)

    def noise(self, scale, detail=3, rough=0.5, warp=0.0, kind="FBM", seed=0.0):
        """Blender's noise, centred on zero, about -.5 to .5."""
        field = self.node(
            "ShaderNodeTexNoise",
            ("Vector", self),
            ("W", seed),
            ("Scale", scale),
            ("Detail", detail),
            ("Roughness", rough),
            ("Distortion", warp),
            noise_dimensions="4D",
            noise_type=kind,
            normalize=True,
        )
        return field - 0.5

    def cells(self, scale, spread=1.0, feature="F1", seed=0.0):
        """Distance to the middle of the nearest cell, or to its edge."""
        return self.node(
            "ShaderNodeTexVoronoi",
            ("Vector", self.shift((seed * 7.3, seed * 3.1, seed * 5.7))),
            ("Scale", scale),
            ("Randomness", spread),
            feature=feature,
        )


class Sculpt:
    """The fields a sculpting recipe can use for one group of pieces."""

    def __init__(self, name):
        self.tree = bpy.data.node_groups.new(name, "GeometryNodeTree")
        for flow in ("INPUT", "OUTPUT"):
            self.tree.interface.new_socket("Geometry", in_out=flow, socket_type="NodeSocketGeometry")
        self.root = Field(self.tree, None)
        self.flow = self.tree.nodes.new("NodeGroupInput").outputs[0]
        #: Place on the piece before it fell or turned, moved apart for each piece.
        self.place = self.named("rest", "FLOAT_VECTOR")
        self.color = self.named("tint", "FLOAT_COLOR")
        #: Texture place: round the piece, then along it. Then the piece's own number.
        self.round, self.along, number = self.named("wrap", "FLOAT_VECTOR").split()
        self.lot = self.join(number * 5.1, number * 8.7, number * 12.9)
        self.normal = self.root.node("GeometryNodeInputNormal")
        #: Where the point is now, with Z up.
        self.at = self.root.node("GeometryNodeInputPosition")

    def named(self, name, kind):
        return self.root.node("GeometryNodeInputNamedAttribute", ("Name", name), data_type=kind)

    def join(self, x, y, z):
        return self.root.node("ShaderNodeCombineXYZ", (0, x), (1, y), (2, z))

    def raise_by(self, height):
        """Moves the surface out along its normal."""
        node = self.tree.nodes.new("GeometryNodeSetPosition")
        self.tree.links.new(self.flow, node.inputs["Geometry"])
        self.tree.links.new(self.normal.times(height).socket, node.inputs["Offset"])
        self.flow = node.outputs[0]

    def store(self, name, field, kind="FLOAT_COLOR"):
        node = self.tree.nodes.new("GeometryNodeStoreNamedAttribute")
        node.data_type, node.domain = kind, "POINT"
        node.inputs["Name"].default_value = name
        self.tree.links.new(self.flow, node.inputs["Geometry"])
        self.tree.links.new(field.socket, node.inputs["Value"])
        self.flow = node.outputs[0]

    def finish(self):
        self.tree.links.new(self.flow, self.tree.nodes.new("NodeGroupOutput").inputs[0])
        return self.tree
